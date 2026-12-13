/**
 * Help next to a title or an option: an icon that shows its text on hover, on keyboard focus or on
 * touch. Unlike Tip (which only repeats a button's name), its text is information: screen readers
 * read it, it spans several lines and it works on touch screens.
 * It is fixed on the screen (the panel's scroll does not cut it), below the icon or above if it does not fit.
 * It closes with Esc, on touching outside or on scrolling.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";

/** Minimum margin with the screen's edge */
const MARGIN = 8;

export function Help({ over, text }: { over: string; text: string }) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const b = box.current?.getBoundingClientRect();
    const g = bubble.current;
    if (!open || !b || !g) return;
    const { offsetWidth: width, offsetHeight: height } = g;
    const { clientWidth, clientHeight } = document.documentElement;
    setPlace({
      left: Math.max(
        MARGIN,
        Math.min(
          b.left + b.width / 2 - width / 2,
          clientWidth - width - MARGIN,
        ),
      ),
      top:
        b.bottom + height + MARGIN > clientHeight ? b.top - height : b.bottom,
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (ev: PointerEvent) =>
      !box.current?.contains(ev.target as Node) && close();
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && close();
    addEventListener("pointerdown", outside);
    addEventListener("keydown", key);
    addEventListener("scroll", close, true);
    addEventListener("resize", close);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("keydown", key);
      removeEventListener("scroll", close, true);
      removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <span
      ref={box}
      className="inline-flex shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Ayuda: ${over}`}
        aria-describedby={id}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        className="grid size-6 place-items-center rounded-full text-panel-gray hover:text-panel-ink"
      >
        <CircleAlert aria-hidden className="size-4" />
      </button>
      {/* Always on the page (it describes the icon); the padding joins the icon and the bubble, so it
          can be read with the mouse over it */}
      <span
        ref={bubble}
        id={id}
        role="tooltip"
        style={place}
        className={
          open
            ? // text-wrap: dentro de un título heredaría líneas parejas (balance), y sobraría ancho
              "fixed z-50 block w-max max-w-65 py-1.5 text-wrap"
            : "hidden"
        }
      >
        <span className="block rounded-sm bg-panel-ink px-2.5 py-1.5 text-xs leading-normal font-normal text-white shadow-[0_4px_12px_rgb(28_36_48/0.2)]">
          {text}
        </span>
      </span>
    </span>
  );
}
