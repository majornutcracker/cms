/**
 * Publish: the button names what it publishes («Publicar Inicio»), the dialog lets the header, the
 * footer or the shared info be checked too if they have changes, and the «Cambios sin publicar» list
 * shows everything with a draft in this browser.
 */
import { useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  Popover,
} from "@majornutcracker/design-system-react";
import { IconAlertTriangle, IconCircleCheck } from "@tabler/icons-react";
import { config } from "../config.ts";
import { isGlobal, documentName } from "../documents.ts";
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
  const [marked, setMarked] = useState<string[]>([]);
  // On opening all are checked (adjusted during the render: ids changes identity on each render)
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMarked(ids);
  }
  const seo = config().modules.seo?.docId;
  const withSeo = !!seo && marked.includes(seo);
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Publicar"
      bodyTone="primary"
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="accent"
            disabled={!marked.length}
            onClick={() => {
              close();
              void publish(ids.filter((x) => marked.includes(x)));
            }}
          >
            Publicar
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="text-sm">
          Se publica como versión nueva y queda en el historial.
        </legend>
        <ul className="mt-3 flex flex-col gap-3">
          {ids.map((id, i) => (
            <li key={id}>
              <Checkbox
                label={
                  <>
                    <span className="font-medium">{documentName(id)}</span>
                    {i === 0 && !isGlobal(id) && id !== seo && (
                      <span className="text-panel-gray"> · esta página</span>
                    )}
                  </>
                }
                help={isGlobal(id) ? "Se ve en todas las páginas" : undefined}
                checked={marked.includes(id)}
                onChange={(ev) =>
                  setMarked((m) =>
                    ev.target.checked ? [...m, id] : m.filter((x) => x !== id),
                  )
                }
              />
            </li>
          ))}
        </ul>
      </fieldset>
      <p className="mt-4 text-sm">
        {withSeo
          ? "El SEO actualiza el sitio completo: tarda 1 o 2 minutos."
          : "Se verá en el sitio en unos segundos."}
      </p>
    </Dialog>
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
  const [discarding, setDiscarding] = useState<string | null>(null);

  if (e.unsaved)
    return (
      <span
        role="status"
        title="No se pudo guardar en este navegador"
        className="flex items-center gap-1 truncate text-sm text-panel-error"
      >
        <IconAlertTriangle aria-hidden className="size-4 shrink-0" />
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
        <IconCircleCheck aria-hidden className="size-4 shrink-0 xl:hidden" />
        <span className="sr-only xl:not-sr-only">Sin cambios</span>
      </span>
    );
  return (
    <Popover
      label="Cambios sin publicar"
      align="end"
      onOpenChange={() => setDiscarding(null)}
      trigger={
        <Button variant="ghost" className="px-2">
          <span className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-2 rounded-full bg-panel-highlight"
            />
            <span className="hidden xl:inline">
              {ids.length === 1
                ? "1 cambio sin publicar"
                : `${ids.length} cambios sin publicar`}
            </span>
            <span className="xl:hidden">{ids.length}</span>
          </span>
        </Button>
      }
    >
      {({ close }) => (
        <>
          <ul className="flex flex-col gap-3">
            {ids.map((id) => {
              const errors = errorCount([id]);
              return (
                <li key={id}>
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
                  <div className="mt-1 -ml-3 flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        close();
                        go(id);
                      }}
                    >
                      Ir
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        close();
                        if (errors) {
                          go(id);
                          goToError([id]);
                        } else publishOnly(id);
                      }}
                    >
                      Publicar
                    </Button>
                    {discarding === id ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          discard(id);
                          setDiscarding(null);
                        }}
                      >
                        Sí, descartar
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDiscarding(id)}
                      >
                        Descartar
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 border-t border-panel-line pt-3 text-xs text-panel-gray">
            Los cambios se guardan solo en este navegador hasta publicarlos.
          </p>
        </>
      )}
    </Popover>
  );
}
