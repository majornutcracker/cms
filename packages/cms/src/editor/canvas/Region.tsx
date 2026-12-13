/**
 * The header or the footer in the canvas: they are selected like a section (a click or the keyboard
 * focus) and their buttons are edited in the side panel. The wrapper uses display: contents so the
 * design does not change (the header is still sticky).
 */
import type { ReactNode } from "react";
import { widgetRegion } from "../widgets.ts";

const bridge = () => window.parent.editor!;

export function Region({
  docId,
  region,
  children,
}: {
  docId: string;
  region: "header" | "footer";
  children: ReactNode;
}) {
  const p = bridge();
  const sel = p.selection();
  // Chosen itself or one of its elements (a button, the ribbon), like a section
  const widgetSelection =
    sel && "widget" in sel ? widgetRegion(sel.docId, sel.type) : null;
  const active =
    !!sel &&
    (("region" in sel && sel.docId === docId && sel.region === region) ||
      (widgetSelection?.docId === docId && widgetSelection.region === region));
  // A click on a widget (a menu button, the ribbon) selects it, not the whole region
  const select = (e: { target: EventTarget }) => {
    if ((e.target as Element).closest("[data-ed-widget]")) return;
    if (!active) p.select({ docId, region });
  };
  return (
    <div
      className={active ? "ed-region ed-region-active" : "ed-region"}
      data-ed-region={region}
      onMouseDown={select}
      onFocus={select}
    >
      {children}
    </div>
  );
}
