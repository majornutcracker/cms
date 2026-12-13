/**
 * Tooltip of an icon-only button: it shows on hover or on keyboard focus. The button already has its
 * accessible name (aria-label); the tooltip is only visual.
 * Hidden, it takes no room (`hidden`: otherwise a long text near the edge made the page longer and
 * gave horizontal scroll) and, when shown, it shifts as needed to stay inside the screen.
 */
import { useRef, useState, type ReactNode } from "react";
import { cn } from "../cn.ts";

/** Minimum margin with the screen's edge */
const MARGEN = 8;

export function Tip({
  texto,
  children,
  derecha,
}: {
  texto: string;
  children: ReactNode;
  /** Stuck to the right edge (the buttons at the end of the bar) */
  derecha?: boolean;
}) {
  const tip = useRef<HTMLSpanElement>(null);
  const [corrimiento, setCorrimiento] = useState(0);
  // Already visible (but transparent, until the delay ends), it is measured and shifted inwards
  const ajustar = () =>
    requestAnimationFrame(() => {
      const t = tip.current;
      if (!t) return;
      const r = t.getBoundingClientRect();
      if (!r.width) return;
      const ancho = document.documentElement.clientWidth;
      const sobra = r.right - (ancho - MARGEN);
      const falta = MARGEN - r.left;
      if (sobra > 0) setCorrimiento((c) => c - sobra);
      else if (falta > 0) setCorrimiento((c) => c + falta);
    });
  return (
    <span
      className="group/tip relative inline-flex"
      onMouseEnter={ajustar}
      onFocus={ajustar}
      onMouseLeave={() => setCorrimiento(0)}
      onBlur={() => setCorrimiento(0)}
    >
      {children}
      <span
        ref={tip}
        aria-hidden
        style={{ marginLeft: corrimiento }}
        className={cn(
          "pointer-events-none absolute top-full z-50 mt-1.5 hidden whitespace-nowrap rounded-sm bg-panel-ink px-2 py-1 text-xs text-white opacity-0 shadow-[0_4px_12px_rgb(28_36_48/0.2)]",
          "group-hover/tip:block group-hover/tip:opacity-100 group-hover/tip:delay-300 group-has-[:focus-visible]/tip:block group-has-[:focus-visible]/tip:opacity-100",
          derecha ? "right-0" : "left-1/2 -translate-x-1/2",
        )}
      >
        {texto}
      </span>
    </span>
  );
}
