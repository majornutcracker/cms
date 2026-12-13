/**
 * What sets a version apart from the previous one, in words: «Cambió Portada de Inicio; se agregó
 * Preguntas frecuentes». Pages are compared section by section; other documents, part by part (ribbon,
 * menu, footer…). `changesBetween` gives the list with the detail of each one (which parts of the
 * section changed), for the «Qué cambió» dialog of History.
 */
import { config } from "./config.ts";
import { fieldLabel } from "./labels.ts";
import type { Page as Pagina } from "./model.ts";

const NOMBRE_SECCION = (tipo: string) => config().sections.names[tipo];

const igual = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** A change: the sentence («cambió Portada») and, if known, which parts («Título, Descripción»). */
export type Change = { texto: string; partes?: string[] };

/** Names of the keys that are not texts of the section. */
const nombre = (k: string) => config().labels.changes[k] ?? fieldLabel(k);

/** The top-level keys that differ between two objects (without the id or the schema). */
function partesDistintas(a: unknown, d: unknown) {
  if (!a || !d || typeof a !== "object" || typeof d !== "object") return [];
  const x = a as Record<string, unknown>;
  const y = d as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])]
    .filter((k) => !["id", "esquema", "visible"].includes(k))
    .filter((k) => !igual(x[k], y[k]))
    .map(nombre);
}

export function changesBetween(antes: unknown, despues: unknown): Change[] {
  if (igual(antes, despues)) return [];
  const out: Change[] = [];
  const a = antes as Pagina;
  const d = despues as Pagina;
  if (Array.isArray(a?.secciones) && Array.isArray(d?.secciones)) {
    const previas = new Map(a.secciones.map((s) => [s.id, s]));
    const nuevas = new Map(d.secciones.map((s) => [s.id, s]));
    for (const s of d.secciones) {
      const p = previas.get(s.id);
      const n = NOMBRE_SECCION(s.tipo);
      if (!p) out.push({ texto: `se agregó ${n}` });
      else if (p.visible !== s.visible)
        out.push({ texto: `se ${s.visible ? "mostró" : "ocultó"} ${n}` });
      else if (!igual(p, s))
        out.push({ texto: `cambió ${n}`, partes: partesDistintas(p, s) });
    }
    for (const s of a.secciones)
      if (!nuevas.has(s.id))
        out.push({ texto: `se quitó ${NOMBRE_SECCION(s.tipo)}` });
    const orden = (l: { id: string }[]) =>
      l.filter((s) => previas.has(s.id) && nuevas.has(s.id)).map((s) => s.id);
    if (!igual(orden(a.secciones), orden(d.secciones)))
      out.push({ texto: "cambió el orden de las secciones" });
  } else if (a && d && typeof a === "object" && typeof d === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(d)]))
      if (k !== "esquema" && !igual((a as never)[k], (d as never)[k])) {
        const partes = partesDistintas((a as never)[k], (d as never)[k]);
        out.push({
          texto: `cambió ${fieldLabel(k).toLowerCase()}`,
          partes: partes.length ? partes : undefined,
        });
      }
  }
  return out.length ? out : [{ texto: "cambios menores" }];
}

export const capitalize = (t: string) =>
  `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

export function changeSummary(antes: unknown, despues: unknown): string {
  const l = changesBetween(antes, despues);
  if (!l.length) return "Sin cambios respecto de la anterior.";
  return `${capitalize(l.map((c) => c.texto).join("; "))}.`;
}
