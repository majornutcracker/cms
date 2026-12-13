/**
 * The header or the footer in the canvas: they are selected like a section (a click or the keyboard
 * focus) and their buttons are edited in the side panel. The wrapper uses display: contents so the
 * design does not change (the header is still sticky).
 */
import type { ReactNode } from "react";
import { widgetRegion } from "../widgets.ts";

const puente = () => window.parent.editor!;

export function Region({
  docId,
  region,
  children,
}: {
  docId: string;
  region: "header" | "footer";
  children: ReactNode;
}) {
  const p = puente();
  const sel = p.seleccion();
  // Chosen itself or one of its elements (a button, the ribbon), like a section
  const deWidget =
    sel && "widget" in sel ? widgetRegion(sel.docId, sel.tipo) : null;
  const activa =
    !!sel &&
    (("region" in sel && sel.docId === docId && sel.region === region) ||
      (deWidget?.docId === docId && deWidget.region === region));
  // A click on a widget (a menu button, the ribbon) selects it, not the whole region
  const seleccionar = (e: { target: EventTarget }) => {
    if ((e.target as Element).closest("[data-ed-widget]")) return;
    if (!activa) p.seleccionar({ docId, region });
  };
  return (
    <div
      className={activa ? "ed-region ed-region-activa" : "ed-region"}
      data-ed-region={region}
      onMouseDown={seleccionar}
      onFocus={seleccionar}
    >
      {children}
    </div>
  );
}
