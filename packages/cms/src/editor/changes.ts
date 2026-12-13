/**
 * What sets a version apart from the previous one, in words: «Cambió Portada de Inicio; se agregó
 * Preguntas frecuentes». Pages are compared section by section; other documents, part by part (ribbon,
 * menu, footer…). `changesBetween` gives the list with the detail of each one (which parts of the
 * section changed), for the «Qué cambió» dialog of History.
 */
import { config } from "./config.ts";
import { fieldLabel } from "./labels.ts";
import type { Page } from "./model.ts";

const SECTION_NAME = (type: string) => config().sections.names[type];

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** A change: the sentence («cambió Portada») and, if known, which parts («Título, Descripción»). */
export type Change = { text: string; parts?: string[] };

/** Names of the keys that are not texts of the section. */
const name = (k: string) => config().labels.changes[k] ?? fieldLabel(k);

/** The top-level keys that differ between two objects (without the id or the schema). */
function differentParts(a: unknown, d: unknown) {
  if (!a || !d || typeof a !== "object" || typeof d !== "object") return [];
  const x = a as Record<string, unknown>;
  const y = d as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])]
    .filter((k) => !["id", "esquema", "visible"].includes(k))
    .filter((k) => !same(x[k], y[k]))
    .map(name);
}

export function changesBetween(before: unknown, after: unknown): Change[] {
  if (same(before, after)) return [];
  const out: Change[] = [];
  const a = before as Page;
  const d = after as Page;
  if (Array.isArray(a?.secciones) && Array.isArray(d?.secciones)) {
    const previews = new Map(a.secciones.map((s) => [s.id, s]));
    const added = new Map(d.secciones.map((s) => [s.id, s]));
    for (const s of d.secciones) {
      const p = previews.get(s.id);
      const n = SECTION_NAME(s.tipo);
      if (!p) out.push({ text: `se agregó ${n}` });
      else if (p.visible !== s.visible)
        out.push({ text: `se ${s.visible ? "mostró" : "ocultó"} ${n}` });
      else if (!same(p, s))
        out.push({ text: `cambió ${n}`, parts: differentParts(p, s) });
    }
    for (const s of a.secciones)
      if (!added.has(s.id))
        out.push({ text: `se quitó ${SECTION_NAME(s.tipo)}` });
    const order = (l: { id: string }[]) =>
      l.filter((s) => previews.has(s.id) && added.has(s.id)).map((s) => s.id);
    if (!same(order(a.secciones), order(d.secciones)))
      out.push({ text: "cambió el orden de las secciones" });
  } else if (a && d && typeof a === "object" && typeof d === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(d)]))
      if (k !== "esquema" && !same((a as never)[k], (d as never)[k])) {
        const parts = differentParts((a as never)[k], (d as never)[k]);
        out.push({
          text: `cambió ${fieldLabel(k).toLowerCase()}`,
          parts: parts.length ? parts : undefined,
        });
      }
  }
  return out.length ? out : [{ text: "cambios menores" }];
}

export const capitalize = (t: string) =>
  `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

export function changeSummary(before: unknown, after: unknown): string {
  const l = changesBetween(before, after);
  if (!l.length) return "Sin cambios respecto de la anterior.";
  return `${capitalize(l.map((c) => c.text).join("; "))}.`;
}
