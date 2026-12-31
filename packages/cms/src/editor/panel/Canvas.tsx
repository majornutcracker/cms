/**
 * The page as it looks on the site, inside a same-origin iframe (lienzo.html) with the width of each
 * screen. In «Tablet» and «Celular» it also simulates the device's window (its height, with its own
 * scroll, inside a frame); in «Computadora» it uses all the available height. If it does not fit, it
 * shrinks without changing its design. On a phone (the screen, not the room the side panel leaves),
 * the canvas takes the whole width and the page looks as on that phone.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import { HEIGHT, WIDTH, type DeviceSize } from "./sizes.ts";

/**
 * Is the panel used on a phone? A screen under 768 px (md, where the size buttons hide). It depends on
 * the screen and not on the canvas box: narrowing the window with the side panel open, the box went
 * under 768 and the canvas jumped to «celular» while on «Computadora».
 */
const PHONE = "(max-width: 47.999rem)";
function useOnPhone() {
  const [matches, setMatches] = useState(() => matchMedia(PHONE).matches);
  useEffect(() => {
    const m = matchMedia(PHONE);
    const f = () => setMatches(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return matches;
}

export function Canvas({ size }: { size: DeviceSize }) {
  const box = useRef<HTMLDivElement>(null);
  const [box$, setBox] = useState({ width: 1280, height: 800 });

  // The room for the page (without the box's padding). Measured on mount, when the box changes and
  // when the window changes: the observer does not always deliver the initial size, and the canvas
  // stayed computed for 1280 px in a narrower box
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      setBox({
        width:
          el.clientWidth -
          parseFloat(cs.paddingLeft) -
          parseFloat(cs.paddingRight),
        height:
          el.clientHeight -
          parseFloat(cs.paddingTop) -
          parseFloat(cs.paddingBottom),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      removeEventListener("resize", measure);
    };
  }, []);

  // On a phone, at the real width
  const mobile = useOnPhone();
  // The box's padding is already out: only the frame of a device needs more room
  const margin = HEIGHT[size] === null || mobile ? 0 : 48;
  const available = {
    width: box$.width - margin,
    height: box$.height - margin,
  };
  const width = WIDTH[size];
  const device = HEIGHT[size] ?? undefined;
  // The whole device (width and height) fits in the room; the computer, only the width
  const scale = Math.min(
    1,
    available.width / width,
    device ? available.height / device : 1,
  );
  const height = device ?? available.height / scale;
  return (
    <div
      ref={box}
      // A click on the grid, outside the page, clears the selection
      onClick={(ev) =>
        ev.target === ev.currentTarget && window.editor?.select(null)
      }
      className={
        mobile
          ? "h-full overflow-hidden"
          : cn(
              "panel-paper h-full overflow-hidden p-6",
              !!device && "flex items-center justify-center",
            )
      }
    >
      {/* On a phone, the whole width and height by CSS: it does not depend on measuring the box (when
          opening the panel on a phone, a measure that came late left the canvas at 1280 px and the page
          with horizontal scroll). The same elements in every case: the iframe does not load again.
          Tablet and phone have a light frame, like the edge of the device's screen */}
      <div
        className={cn(
          "mx-auto shrink-0 overflow-hidden bg-white shadow-(--mn-shadow-md)",
          mobile
            ? "rounded-md"
            : device
              ? cn(
                  "box-content border-[6px] border-panel-bg ring-1 ring-panel-line",
                  size === "phone" ? "rounded-[2rem]" : "rounded-[1.5rem]",
                )
              : "rounded-md",
        )}
        style={
          mobile
            ? { width: "100%", height: "100%" }
            : { width: width * scale, height: height * scale }
        }
      >
        <iframe
          title="Página que se está editando"
          src={config().canvasUrl}
          style={{
            width: mobile ? "100%" : width,
            height: mobile ? "100%" : height,
            transform: mobile ? undefined : `scale(${scale})`,
            transformOrigin: "0 0",
            border: 0,
            display: "block",
          }}
        />
      </div>
    </div>
  );
}
