/**
 * The Historial tab: the timeline of what was published and, when a version is chosen, the canvas shows
 * it as it was (read only) with a note of what changed. «Restaurar esta versión» publishes it as a new
 * version, without deleting the others.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../cn.ts";
import { api, relativeTime, type HistoryVersion } from "../api.ts";
import { config } from "../config.ts";
import { documentName } from "../documents.ts";
import { changesBetween, capitalize, type Change } from "../changes.ts";
import { reload, useEditor, viewVersion } from "../store.ts";
import { Canvas } from "./Canvas.tsx";
import type { DeviceSize } from "./sizes.ts";

/** «ana@…» → «ana»: in the timeline the user name is enough (the email, on hover) */
const user = (email: string) => email.split("@")[0];
/** «de hoy, 4:52 p. m.», «de ayer, …» or «del 26 de noviembre, …» */
const ofDate = (iso: string) => {
  const c = relativeTime(iso);
  return /^(Hoy|Ayer)/.test(c) ? `de ${c.toLowerCase()}` : `del ${c}`;
};

/**
 * «Qué cambió»: the version's information (when, who, whether it is the site's, what it is compared
 * with) and the full list of its changes, with the parts of each section that changed.
 */
function WhatChanged({
  open,
  close,
  docName,
  version,
  onSite,
  preview,
  list,
}: {
  open: boolean;
  close: () => void;
  docName: string;
  version: { version: number; publicadoEn: string; publicadoPor: string };
  onSite: boolean;
  preview: HistoryVersion | null;
  list: Change[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    else if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={close}
      // A click on the dark backdrop closes it
      onClick={(ev) => ev.target === ev.currentTarget && ref.current?.close()}
      aria-labelledby="que-cambio-titulo"
      className="m-auto w-[min(34rem,calc(100%-2rem))] rounded-lg bg-white p-0 text-panel-ink backdrop:bg-panel-ink/40"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-6 max-sm:p-4">
          <h2 id="que-cambio-titulo" className="text-lg font-semibold">
            Qué cambió en esta versión
          </h2>
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt className="text-panel-gray">Página</dt>
            <dd>{docName}</dd>
            <dt className="text-panel-gray">Versión</dt>
            <dd>
              {version.version}
              {onSite ? " · la que ve el sitio" : ""}
            </dd>
            <dt className="text-panel-gray">Publicada</dt>
            <dd>{relativeTime(version.publicadoEn)}</dd>
            <dt className="text-panel-gray">Por</dt>
            <dd className="break-words">{version.publicadoPor}</dd>
            <dt className="text-panel-gray">Comparada con</dt>
            <dd>
              {preview
                ? `la versión ${preview.version} ${ofDate(preview.publicadoEn)}`
                : "el contenido original del sitio (es la primera versión publicada)"}
            </dd>
          </dl>
          <h3 className="mt-5 text-sm font-semibold">
            {list.length === 0
              ? "Sin cambios"
              : list.length === 1
                ? "1 cambio"
                : `${list.length} cambios`}
          </h3>
          <ul className="mt-2 flex flex-col divide-y divide-panel-line rounded-md border border-panel-line text-sm">
            {list.length === 0 && (
              <li className="px-3 py-2 text-panel-gray">
                Es igual a la anterior.
              </li>
            )}
            {list.map((c, i) => (
              <li key={i} className="px-3 py-2">
                <p>{capitalize(c.text)}</p>
                {c.parts && c.parts.length > 0 && (
                  <p className="mt-0.5 text-xs text-panel-gray">
                    {c.parts.join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
        <form
          method="dialog"
          className="flex justify-end border-t border-panel-line px-6 py-3 max-sm:px-4"
        >
          <button
            type="submit"
            className="h-9 rounded-md bg-panel-ink px-4 text-sm font-medium text-white"
          >
            Cerrar
          </button>
        </form>
      </div>
    </dialog>
  );
}

/**
 * `id`: the document of the page chosen in the bar (a page, or the header and footer of a brand: each
 * one has its page). The shared info has its history in its dialog.
 */
export function HistoryPanel({ id, size }: { id: string; size: DeviceSize }) {
  const e = useEditor();
  const docId = id;

  const [versions, setVersions] = useState<HistoryVersion[] | null>(null);
  /** Notice after restoring (or if it failed) */
  const [note, setNote] = useState<string | null>(null);
  /** What the chosen version changed from the previous one (or from the original content) */
  const [detail, setDetail] = useState<{
    list: Change[];
    preview: HistoryVersion | null;
  } | null>(null);
  const [showChanges, setShowChanges] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const view = e.view?.docId === docId ? e.view : null;

  const fetchVersions = useCallback(
    () =>
      api
        .history(docId)
        .then(setVersions)
        .catch(() => setVersions([])),
    [docId],
  );
  /** Reloads the timeline (after restoring) */
  const read = () => {
    setVersions(null);
    fetchVersions();
  };
  // Another document: its timeline starts empty (adjusted during the render, not in an effect)
  const [shownDoc, setShownDoc] = useState(docId);
  if (shownDoc !== docId) {
    setShownDoc(docId);
    setVersions(null);
  }
  useEffect(() => {
    fetchVersions();
    viewVersion(null);
  }, [fetchVersions]);
  // If something is published (here, in another tab or by someone else), the timeline updates
  const published = e.details[docId]?.publicado?.version;
  useEffect(() => {
    if (published === undefined) return;
    api
      .history(docId)
      .then(setVersions)
      .catch(() => {});
  }, [docId, published]);
  // On leaving the tab, the canvas goes back to what is being edited
  useEffect(() => () => viewVersion(null), []);

  const choose = async (v: HistoryVersion | null) => {
    setConfirming(false);
    setNote(null);
    setDetail(null);
    if (!v) return viewVersion(null);
    const fetched = await api.version(docId, v.version);
    const chosen = {
      ...fetched,
      contenido: config().migrate(docId, fetched.contenido),
    };
    viewVersion({ docId, ...chosen });
    // The previous published one or, if it is the first, the site's original content
    const preview = versions?.find((x) => x.version < v.version);
    const before = preview
      ? config().migrate(
          docId,
          (await api.version(docId, preview.version)).contenido,
        )
      : e.details[docId]?.base;
    setDetail({
      list: changesBetween(before, chosen.contenido),
      preview: preview ?? null,
    });
  };

  const restore = async () => {
    if (!view) return;
    setBusy(true);
    try {
      const r = await api.restore(docId, view.version);
      await reload(docId);
      viewVersion(null);
      setNote(
        `Se publicó la versión ${ofDate(view.publicadoEn)} como versión ${r.version}.`,
      );
      read();
    } catch {
      setNote("No se pudo restaurar. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const withDraft = e.pending.has(docId);

  return (
    // On a phone, the list of versions goes below, full width (on the side it squeezed the page)
    <div className="flex h-full max-md:flex-col">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Chosen version: two lines (which version and its changes; the actions) and, on wide
            screens, a single one. The detail of the changes, in a dialog */}
        {view && (
          <div
            role="status"
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-panel-line bg-panel-highlight/40 px-4 py-2 text-sm xl:flex"
          >
            <p
              className="min-w-0 truncate xl:flex-1"
              title={documentName(docId)}
            >
              {confirming ? (
                <>
                  Se publica como versión nueva
                  {withDraft && " y se descartan tus cambios sin publicar"}.
                </>
              ) : (
                <>
                  <span className="font-medium">
                    {`Versión ${ofDate(view.publicadoEn)}`}
                  </span>
                  {view.version === versions?.[0]?.version && (
                    <span className="text-panel-gray"> · en el sitio</span>
                  )}
                </>
              )}
            </p>
            {!confirming && detail && (
              <button
                type="button"
                onClick={() => setShowChanges(true)}
                className="shrink-0 font-medium underline underline-offset-2"
              >
                {detail.list.length > 1
                  ? `Ver ${detail.list.length} cambios`
                  : "Ver qué cambió"}
              </button>
            )}
            <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2 xl:shrink-0">
              {!confirming && view.version !== versions?.[0]?.version && (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="rounded-md bg-panel-ink px-3 py-1.5 font-medium text-white"
                >
                  Restaurar esta versión
                </button>
              )}
              {confirming && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void restore()}
                    className="rounded-md bg-panel-ink px-3 py-1.5 font-medium text-white disabled:opacity-40"
                  >
                    {busy ? "Restaurando…" : "Sí, restaurar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="rounded-md px-3 py-1.5 hover:bg-white/60"
                  >
                    Cancelar
                  </button>
                </>
              )}
              {!confirming && (
                <button
                  type="button"
                  onClick={() => void choose(null)}
                  className="underline underline-offset-2"
                >
                  Volver a lo que estoy editando
                </button>
              )}
            </div>
          </div>
        )}
        {!view && note && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 border-b border-panel-line bg-panel-highlight/40 px-4 py-2 text-sm"
          >
            <p className="min-w-0">{note}</p>
            <button
              type="button"
              onClick={() => setNote(null)}
              className="shrink-0 underline underline-offset-2"
            >
              Cerrar
            </button>
          </div>
        )}
        {view && detail && (
          <WhatChanged
            open={showChanges}
            close={() => setShowChanges(false)}
            docName={documentName(docId)}
            version={view}
            onSite={view.version === versions?.[0]?.version}
            preview={detail.preview}
            list={detail.list}
          />
        )}
        <div className="min-h-0 flex-1">
          <Canvas size={size} />
        </div>
      </div>

      <aside
        aria-label="Historial"
        className="w-72 shrink-0 overflow-y-auto border-l border-panel-line bg-white p-4 max-md:max-h-[40dvh] max-md:w-full max-md:border-t max-md:border-l-0"
      >
        <h2 className="text-base font-semibold">Historial</h2>
        <p className="mt-1 text-sm text-panel-gray">{documentName(docId)}</p>

        <ol className="mt-4 flex flex-col gap-1">
          <li>
            <button
              type="button"
              aria-current={!view ? "true" : undefined}
              onClick={() => void choose(null)}
              className={cn(
                "w-full rounded-md px-3 py-2 text-left text-sm",
                !view ? "bg-panel-highlight/60" : "hover:bg-panel-sheet",
              )}
            >
              <span className="block font-medium">Lo que estás editando</span>
              <span className="text-panel-gray">
                {withDraft
                  ? "Con cambios sin publicar"
                  : "Igual a lo publicado"}
              </span>
            </button>
          </li>
          {versions === null && (
            <li className="px-3 py-2 text-sm text-panel-gray">Cargando…</li>
          )}
          {versions?.length === 0 && (
            <li className="px-3 py-2 text-sm text-panel-gray">
              Todavía no se publicó ninguna versión: el sitio muestra el
              contenido original.
            </li>
          )}
          {versions?.map((v, i) => (
            <li key={v.version}>
              <button
                type="button"
                aria-current={view?.version === v.version ? "true" : undefined}
                onClick={() => void choose(v)}
                className={cn(
                  "w-full rounded-md px-3 py-2 text-left text-sm",
                  view?.version === v.version
                    ? "bg-panel-highlight/60"
                    : "hover:bg-panel-sheet",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {relativeTime(v.publicadoEn)}
                  </span>
                  {i === 0 && (
                    <span className="rounded bg-panel-sheet px-1.5 py-0.5 text-xs">
                      En el sitio
                    </span>
                  )}
                </span>
                <span className="text-panel-gray" title={v.publicadoPor}>
                  {user(v.publicadoPor)} · versión {v.version}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
