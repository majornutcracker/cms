/**
 * Publish: the button names what it publishes («Publicar Inicio»), the dialog lets the header, the
 * footer or the shared info be checked too if they have changes, and the «Cambios sin publicar» list
 * shows everything with a draft in this browser.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { config } from "../config.ts";
import { isGlobal, documentName } from "../documents.ts";
import { cn } from "../cn.ts";
import { relativeTime } from "../api.ts";
import {
  discard,
  goToError,
  publish,
  errorCount,
  useEditor,
} from "../store.ts";

/** The publish dialog: the current page and, checked, the global documents with changes. */
export function PublishDialog({
  open,
  ids,
  close,
}: {
  open: boolean;
  /** What is offered to publish, in order: first the current document */
  ids: string[];
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [marked, setMarked] = useState<string[]>([]);
  // On opening all are checked (adjusted during the render: ids changes identity on each render)
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMarked(ids);
  }
  useEffect(() => {
    const d = ref.current;
    if (open) {
      if (!d?.open) d?.showModal();
    } else if (d?.open) d.close();
  }, [open]);
  const seo = config().modules.seo?.docId;
  const withSeo = !!seo && marked.includes(seo);
  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-labelledby="publicar-titulo"
      className="m-auto w-[min(30rem,calc(100%-2rem))] rounded-lg bg-white p-6 text-panel-ink backdrop:bg-panel-ink/40"
    >
      <h2 id="publicar-titulo" className="text-lg font-semibold">
        Publicar
      </h2>
      <fieldset className="mt-3">
        <legend className="text-sm text-panel-gray">
          Se publica como versión nueva y queda en el historial.
        </legend>
        <ul className="mt-3 flex flex-col gap-2">
          {ids.map((id, i) => (
            <li key={id}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4"
                  checked={marked.includes(id)}
                  onChange={(ev) =>
                    setMarked((m) =>
                      ev.target.checked
                        ? [...m, id]
                        : m.filter((x) => x !== id),
                    )
                  }
                />
                <span>
                  <span className="font-medium">{documentName(id)}</span>
                  {i === 0 && !isGlobal(id) && id !== seo && (
                    <span className="text-panel-gray"> · esta página</span>
                  )}
                  {isGlobal(id) && (
                    <span className="block text-panel-gray">
                      Se ve en todas las páginas
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <p className="mt-4 text-sm">
        {withSeo
          ? "El SEO actualiza el sitio completo: tarda 1 o 2 minutos."
          : "Se verá en el sitio en unos segundos."}
      </p>
      <form method="dialog" className="mt-6 flex justify-end gap-2">
        <button
          type="submit"
          className="h-9 rounded-md px-4 text-sm hover:bg-panel-sheet"
        >
          Cancelar
        </button>
        <button
          type="submit"
          autoFocus
          disabled={!marked.length}
          onClick={() => void publish(ids.filter((x) => marked.includes(x)))}
          className="h-9 rounded-md bg-panel-ink px-4 text-sm font-medium text-white disabled:opacity-40"
        >
          Publicar
        </button>
      </form>
    </dialog>
  );
}

/** «● N cambios sin publicar»: opens the list of everything with a draft in this browser. */
export function UnpublishedChanges({
  go,
  publishOnly,
}: {
  /** Goes to the document: its page, or the SEO tab */
  go: (id: string) => void;
  publishOnly: (id: string) => void;
}) {
  const e = useEditor();
  const [open, setOpen] = useState(false);
  const [discarding, setDiscarding] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /** Where the list starts on a phone: right below the button */
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (!open) return;
    setTop((box.current?.getBoundingClientRect().bottom ?? 0) + 8);
    const outside = (ev: MouseEvent) => {
      if (!box.current?.contains(ev.target as Node)) setOpen(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && setOpen(false);
    addEventListener("mousedown", outside);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("mousedown", outside);
      removeEventListener("keydown", esc);
    };
  }, [open]);

  if (e.unsaved)
    return (
      <span
        role="status"
        title="No se pudo guardar en este navegador"
        className="flex items-center gap-1 truncate text-sm text-panel-error"
      >
        <TriangleAlert aria-hidden className="size-4 shrink-0" />
        <span className="sr-only xl:not-sr-only">No se pudo guardar</span>
      </span>
    );
  const ids = config()
    .documents.map((d) => d.id)
    .filter((id) => e.pending.has(id));
  if (!ids.length)
    return (
      <span
        role="status"
        title="Sin cambios"
        className="flex items-center gap-1 text-sm text-panel-gray"
      >
        <CircleCheck aria-hidden className="size-4 shrink-0 xl:hidden" />
        <span className="sr-only xl:not-sr-only">Sin cambios</span>
      </span>
    );
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((a) => !a)}
        className="flex h-9 items-center gap-2 rounded-md px-2 text-sm hover:bg-panel-sheet"
      >
        <span
          aria-hidden
          className="size-2 rounded-full bg-panel-highlight ring-1 ring-panel-ink/30"
        />
        <span className="hidden xl:inline">
          {ids.length === 1
            ? "1 cambio sin publicar"
            : `${ids.length} cambios sin publicar`}
        </span>
        <span className="xl:hidden">{ids.length}</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Cambios sin publicar"
          // On a phone, edge to edge below the bar (the button sits in the middle of the screen and a 320 px
          // box attached to it overflowed); on wider screens, hanging from the button
          style={{ "--top": `${top}px` } as CSSProperties}
          className="fixed inset-x-3 top-(--top) z-50 flex max-h-[min(70dvh,32rem)] flex-col rounded-lg border border-panel-line bg-white p-2 shadow-[0_8px_24px_rgb(28_36_48/0.16)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80"
        >
          <ul className="flex min-h-0 flex-col overflow-y-auto">
            {ids.map((id) => {
              const errors = errorCount([id]);
              return (
                <li
                  key={id}
                  className="rounded-md px-2 py-2 hover:bg-panel-sheet/60"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">
                      {documentName(id)}
                    </span>
                    <span className="shrink-0 text-xs text-panel-gray">
                      {e.drafts[id] && relativeTime(e.drafts[id].editedAt)}
                    </span>
                  </div>
                  {errors > 0 && (
                    <p className="text-xs text-panel-error">
                      {errors === 1
                        ? "1 campo por corregir"
                        : `${errors} campos por corregir`}
                    </p>
                  )}
                  <div className="mt-1 flex gap-1 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        go(id);
                      }}
                      className="rounded px-2 py-1 hover:bg-white"
                    >
                      Ir
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        if (errors) {
                          go(id);
                          goToError([id]);
                        } else publishOnly(id);
                      }}
                      className="rounded px-2 py-1 hover:bg-white"
                    >
                      Publicar
                    </button>
                    {discarding === id ? (
                      <button
                        type="button"
                        onClick={() => {
                          discard(id);
                          setDiscarding(null);
                        }}
                        className="rounded px-2 py-1 font-medium text-panel-error hover:bg-white"
                      >
                        Sí, descartar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDiscarding(id)}
                        className={cn("rounded px-2 py-1 hover:bg-white")}
                      >
                        Descartar
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-panel-line px-2 pt-2 text-xs text-panel-gray">
            Los cambios se guardan solo en este navegador hasta publicarlos.
          </p>
        </div>
      )}
    </div>
  );
}
