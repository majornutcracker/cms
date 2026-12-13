/**
 * A button of a navigation list (menu, ribbon, footer links): its text and what it does. Menu buttons
 * can also be a dropdown with 1 to 4 options; each option has a text, a description, an icon and where
 * it leads (a page or an external link: dropdowns are not nested).
 */
import { useState } from "react";
import { Plus } from "lucide-react";
import type { Page as Pagina } from "../model.ts";
import { actionSummary, type ActionKind } from "../actions.ts";
import { useEditor } from "../store.ts";
import { getAt } from "../paths.ts";
import { TextField } from "./TextField.tsx";
import { ActionControl } from "./ActionControl.tsx";
import { IconPicker } from "./IconPicker.tsx";
import { CollapsibleCard } from "./Card.tsx";

const editor = () => window.editor!;

type Item = { texto: string; ruta?: string; opciones?: Opcion[] };
type Opcion = {
  texto: string;
  descripcion?: string;
  icono: string;
  ruta: string;
};

const MAX_OPCIONES = 4;
const opcionNueva = (): Opcion => ({
  texto: "Nueva opción",
  icono: "check",
  ruta: "/",
});

/** The options of a dropdown: collapsible cards (one open at a time), with order, remove and add (up to 4). */
function Opciones({ docId, ruta }: { docId: string; ruta: string }) {
  const e = useEditor();
  const lista = (getAt(e.docs[docId], ruta) as Opcion[]) ?? [];
  const p = editor();
  const [abierta, setAbierta] = useState<number | null>(null);
  const mover = (de: number, a: number) => {
    p.moverItem(docId, ruta, de, a);
    if (abierta === de) setAbierta(a);
    else if (abierta === a) setAbierta(de);
  };
  const errores = e.errores[docId] ?? [];
  return (
    <section
      aria-label="Opciones del desplegable"
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium">
          Opciones ({lista.length} de {MAX_OPCIONES})
        </h4>
        <button
          type="button"
          disabled={lista.length >= MAX_OPCIONES}
          onClick={() => {
            p.fijar(docId, ruta, [...lista, opcionNueva()]);
            setAbierta(lista.length);
          }}
          className="flex items-center gap-1 rounded px-2 py-1 text-sm hover:bg-panel-sheet disabled:opacity-40"
        >
          <Plus aria-hidden className="size-4" /> Agregar
        </button>
      </div>
      <ol className="flex flex-col gap-2">
        {lista.map((o, i) => (
          <CollapsibleCard
            key={i}
            titulo={o.texto}
            resumen={actionSummary(o.ruta, e.docs)}
            abierta={abierta === i}
            alternar={() => setAbierta(abierta === i ? null : i)}
            conError={errores.some((x) => x.ruta.startsWith(`${ruta}.${i}.`))}
            nombre={`opción ${i + 1}`}
            subir={i > 0 ? () => mover(i, i - 1) : undefined}
            bajar={i < lista.length - 1 ? () => mover(i, i + 1) : undefined}
            quitar={
              lista.length > 1
                ? () => {
                    p.borrarItem(docId, ruta, i);
                    setAbierta(null);
                  }
                : null
            }
          >
            <TextField
              docId={docId}
              ruta={`${ruta}.${i}.texto`}
              etiqueta="Texto"
            />
            <TextField
              docId={docId}
              ruta={`${ruta}.${i}.descripcion`}
              etiqueta="Descripción breve (opcional)"
              opcional
            />
            <IconPicker
              etiqueta="Ícono"
              valor={o.icono}
              cambiar={(v) => p.fijar(docId, `${ruta}.${i}.icono`, v)}
            />
            <ActionControl
              etiqueta="Adónde lleva"
              valor={o.ruta}
              cambiar={(v) => p.fijar(docId, `${ruta}.${i}.ruta`, v)}
              tipos={["pagina", "externo"]}
            />
          </CollapsibleCard>
        ))}
      </ol>
    </section>
  );
}

export function ButtonEditor({
  docId,
  ruta,
  tipos,
  conDesplegable,
  paginaActual,
}: {
  docId: string;
  /** Path of the button in the document (`menu.2`) */
  ruta: string;
  tipos: ActionKind[];
  /** Menu buttons: they can also be a dropdown */
  conDesplegable?: boolean;
  paginaActual?: Pagina;
}) {
  const e = useEditor();
  const item = (getAt(e.docs[docId], ruta) as Item | undefined) ?? {
    texto: "",
  };
  const p = editor();
  const esDesplegable = Array.isArray(item.opciones);
  return (
    <div className="flex flex-col gap-3">
      <TextField docId={docId} ruta={`${ruta}.texto`} etiqueta="Texto" />
      <ActionControl
        valor={item.ruta ?? ""}
        // Switching from a dropdown to another action replaces the whole button (its options go away)
        cambiar={(v) => p.fijar(docId, ruta, { texto: item.texto, ruta: v })}
        tipos={tipos}
        paginaActual={paginaActual}
        desplegable={
          conDesplegable
            ? {
                activo: esDesplegable,
                elegir: () =>
                  p.fijar(docId, ruta, {
                    texto: item.texto,
                    opciones: [opcionNueva()],
                  }),
                editor: <Opciones docId={docId} ruta={`${ruta}.opciones`} />,
              }
            : undefined
        }
      />
    </div>
  );
}
