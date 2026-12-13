/** The canvas's own state (dragging and gallery), apart from the panel's state. */
import { createContext, useState } from "react";

type SectionType = string;

type Position = { docId: string; index: number };
type Destination = Position & { side: "before" | "after" };

/** State of the canvas: which section is dragged, where it would land and the open gallery. */
export const CanvasContext = createContext<{
  dragging: Position | null;
  setDragging: (a: Position | null) => void;
  destination: Destination | null;
  setDestination: (d: Destination | null) => void;
  openGallery: (docId: string, index: number) => void;
}>(null!);

/** Provider of the canvas state and the gallery. */
export function useCanvasState() {
  const [dragging, setDragging] = useState<{
    docId: string;
    index: number;
  } | null>(null);
  const [destination, setDestination] = useState<{
    docId: string;
    index: number;
    side: "before" | "after";
  } | null>(null);
  const [gallery, setGallery] = useState<{
    docId: string;
    index: number;
  } | null>(null);
  return {
    value: {
      dragging,
      setDragging,
      destination,
      setDestination,
      openGallery: (docId: string, index: number) => {
        // On phones and tablets the side panel is a sheet that covers the gallery: it closes
        if (!window.parent.matchMedia("(min-width: 64rem)").matches)
          window.parent.editor!.select(null);
        setGallery({ docId, index });
      },
    },
    gallery,
    closeGallery: () => setGallery(null),
    add: (type: SectionType, variant?: string) => {
      if (gallery)
        window.parent.editor!.add(gallery.docId, gallery.index, type, variant);
      setGallery(null);
    },
  };
}
