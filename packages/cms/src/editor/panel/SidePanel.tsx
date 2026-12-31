/**
 * Container of the settings of what is selected: the design system's side panel (a column on a computer; on
 * phones and tablets, a sheet below that pushes the canvas up without covering it). Closing it clears
 * the selection.
 *
 * On phones and tablets, while the keyboard is open to type on the page (not in the sheet), the sheet
 * hides and leaves all the room to the text; when the keyboard closes, it comes back.
 */
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { SidePanel as Panel } from "@majornutcracker/design-system-react";

/**
 * Must the sheet hide? On screens under 1024 px, with the keyboard open (the visible area is more than
 * 150 px shorter than the window) and the focus outside the sheet (in the canvas).
 */
function useHiddenByKeyboard(sheet: RefObject<HTMLElement | null>) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const narrowScreen = matchMedia("(max-width: 63.999rem)");
    const review = () => {
      // With zoom, the visible area shrinks too: compared at scale 1
      const keyboard = innerHeight - vv.height * vv.scale > 150;
      const outside = !sheet.current?.contains(document.activeElement);
      setHidden(narrowScreen.matches && keyboard && outside);
    };
    // Moving the focus from the sheet to the canvas (with the keyboard open) fires no focusin on this
    // page: it is also checked on losing it, when the browser has already moved the focus
    const after = () => setTimeout(review);
    vv.addEventListener("resize", review);
    addEventListener("focusin", review);
    addEventListener("focusout", after);
    return () => {
      vv.removeEventListener("resize", review);
      removeEventListener("focusin", review);
      removeEventListener("focusout", after);
    };
  }, [sheet]);
  return hidden;
}

export function SidePanel({
  label,
  hideLabel,
  children,
  closable = true,
  footer,
  width,
  sheetHeight,
}: {
  /** Title of the panel */
  label: string;
  /** Keeps the title for screen readers only */
  hideLabel?: boolean;
  children: ReactNode;
  /** With the X that clears the selection (the Avisos tab has nothing to close) */
  closable?: boolean;
  /** Stays in view while the content scrolls */
  footer?: ReactNode;
  /** In pixels, on a computer */
  width?: number;
  /** Maximum height of the sheet on phones and tablets, as a CSS length */
  sheetHeight?: string;
}) {
  const sheet = useRef<HTMLElement>(null);
  const hidden = useHiddenByKeyboard(sheet);
  return (
    <Panel
      ref={sheet}
      {...{ label, hideLabel, footer, width, sheetHeight }}
      onClose={closable ? () => window.editor!.select(null) : undefined}
      closeLabel="Cerrar los ajustes"
      className={hidden ? "hidden" : undefined}
    >
      {children}
    </Panel>
  );
}
