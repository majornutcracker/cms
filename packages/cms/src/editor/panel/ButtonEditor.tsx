/**
 * A button of a navigation list (menu, ribbon, footer links): its text and what it does. Menu buttons
 * can also be a dropdown with 1 to 4 options; each option has a text, a description, an icon and where
 * it leads (a page or an external link: dropdowns are not nested).
 */
import { useState } from "react";
import { Plus } from "lucide-react";
import type { Page } from "../model.ts";
import { actionSummary, type ActionKind } from "../actions.ts";
import { useEditor } from "../store.ts";
import { getAt } from "../paths.ts";
import { TextField } from "./TextField.tsx";
import { ActionControl } from "./ActionControl.tsx";
import { IconPicker } from "./IconPicker.tsx";
import { CollapsibleCard } from "./Card.tsx";

const editor = () => window.editor!;

// Stored data: a menu button and the options of a dropdown keep the data contract's Spanish keys
type Item = { texto: string; ruta?: string; opciones?: Option[] };
type Option = {
  texto: string;
  descripcion?: string;
  icono: string;
  ruta: string;
};

const MAX_OPTIONS = 4;
const newOption = (): Option => ({
  texto: "Nueva opción",
  icono: "check",
  ruta: "/",
});

/** The options of a dropdown: collapsible cards (one open at a time), with order, remove and add (up to 4). */
function Options({ docId, path }: { docId: string; path: string }) {
  const e = useEditor();
  const list = (getAt(e.docs[docId], path) as Option[]) ?? [];
  const p = editor();
  const [open, setOpen] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    p.moveItem(docId, path, from, to);
    if (open === from) setOpen(to);
    else if (open === to) setOpen(from);
  };
  const errors = e.errors[docId] ?? [];
  return (
    <section
      aria-label="Opciones del desplegable"
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium">
          Opciones ({list.length} de {MAX_OPTIONS})
        </h4>
        <button
          type="button"
          disabled={list.length >= MAX_OPTIONS}
          onClick={() => {
            p.setValue(docId, path, [...list, newOption()]);
            setOpen(list.length);
          }}
          className="flex items-center gap-1 rounded px-2 py-1 text-sm hover:bg-panel-sheet disabled:opacity-40"
        >
          <Plus aria-hidden className="size-4" /> Agregar
        </button>
      </div>
      <ol className="flex flex-col gap-2">
        {list.map((o, i) => (
          <CollapsibleCard
            key={i}
            title={o.texto}
            summary={actionSummary(o.ruta, e.docs)}
            open={open === i}
            toggle={() => setOpen(open === i ? null : i)}
            withError={errors.some((x) => x.ruta.startsWith(`${path}.${i}.`))}
            name={`opción ${i + 1}`}
            moveUp={i > 0 ? () => move(i, i - 1) : undefined}
            moveDown={i < list.length - 1 ? () => move(i, i + 1) : undefined}
            remove={
              list.length > 1
                ? () => {
                    p.removeItem(docId, path, i);
                    setOpen(null);
                  }
                : null
            }
          >
            <TextField
              docId={docId}
              path={`${path}.${i}.texto`}
              label="Texto"
            />
            <TextField
              docId={docId}
              path={`${path}.${i}.descripcion`}
              label="Descripción breve (opcional)"
              optional
            />
            <IconPicker
              label="Ícono"
              value={o.icono}
              change={(v) => p.setValue(docId, `${path}.${i}.icono`, v)}
            />
            <ActionControl
              label="Adónde lleva"
              value={o.ruta}
              change={(v) => p.setValue(docId, `${path}.${i}.ruta`, v)}
              types={["pagina", "externo"]}
            />
          </CollapsibleCard>
        ))}
      </ol>
    </section>
  );
}

export function ButtonEditor({
  docId,
  path,
  types,
  withDropdown,
  currentPage,
}: {
  docId: string;
  /** Path of the button in the document (`menu.2`) */
  path: string;
  types: ActionKind[];
  /** Menu buttons: they can also be a dropdown */
  withDropdown?: boolean;
  currentPage?: Page;
}) {
  const e = useEditor();
  const item = (getAt(e.docs[docId], path) as Item | undefined) ?? {
    texto: "",
  };
  const p = editor();
  const isDropdown = Array.isArray(item.opciones);
  return (
    <div className="flex flex-col gap-3">
      <TextField docId={docId} path={`${path}.texto`} label="Texto" />
      <ActionControl
        value={item.ruta ?? ""}
        // Switching from a dropdown to another action replaces the whole button (its options go away)
        change={(v) => p.setValue(docId, path, { texto: item.texto, ruta: v })}
        types={types}
        currentPage={currentPage}
        dropdown={
          withDropdown
            ? {
                active: isDropdown,
                choose: () =>
                  p.setValue(docId, path, {
                    texto: item.texto,
                    opciones: [newOption()],
                  }),
                editor: <Options docId={docId} path={`${path}.opciones`} />,
              }
            : undefined
        }
      />
    </div>
  );
}
