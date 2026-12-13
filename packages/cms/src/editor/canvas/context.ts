/** The canvas's own state (dragging and gallery), apart from the panel's state. */
import { createContext, useState } from "react";

type TipoSeccion = string;

type Posicion = { docId: string; indice: number };
type Destino = Posicion & { lado: "antes" | "despues" };

/** State of the canvas: which section is dragged, where it would land and the open gallery. */
export const CanvasContext = createContext<{
  arrastrando: Posicion | null;
  setArrastrando: (a: Posicion | null) => void;
  destino: Destino | null;
  setDestino: (d: Destino | null) => void;
  abrirGaleria: (docId: string, indice: number) => void;
}>(null!);

/** Provider of the canvas state and the gallery. */
export function useCanvasState() {
  const [arrastrando, setArrastrando] = useState<{
    docId: string;
    indice: number;
  } | null>(null);
  const [destino, setDestino] = useState<{
    docId: string;
    indice: number;
    lado: "antes" | "despues";
  } | null>(null);
  const [galeria, setGaleria] = useState<{
    docId: string;
    indice: number;
  } | null>(null);
  return {
    valor: {
      arrastrando,
      setArrastrando,
      destino,
      setDestino,
      abrirGaleria: (docId: string, indice: number) => {
        // On phones and tablets the side panel is a sheet that covers the gallery: it closes
        if (!window.parent.matchMedia("(min-width: 64rem)").matches)
          window.parent.editor!.seleccionar(null);
        setGaleria({ docId, indice });
      },
    },
    galeria,
    cerrarGaleria: () => setGaleria(null),
    agregar: (tipo: TipoSeccion, variante?: string) => {
      if (galeria)
        window.parent.editor!.agregar(
          galeria.docId,
          galeria.indice,
          tipo,
          variante,
        );
      setGaleria(null);
    },
  };
}
