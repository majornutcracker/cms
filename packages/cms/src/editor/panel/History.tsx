/**
 * The Historial tab: the timeline of what was published and, when a version is chosen, the canvas shows
 * it as it was (read only) with a note of what changed. «Restaurar esta versión» publishes it as a new
 * version, without deleting the others.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "../cn.ts";
import { api, relativeTime, type HistoryVersion } from "../api.ts";
import { config } from "../config.ts";
import { documentName as nombreDe } from "../documents.ts";
import { changesBetween, capitalize, type Change } from "../changes.ts";
import { reload, useEditor, viewVersion } from "../store.ts";
import { Canvas } from "./Canvas.tsx";
import type { DeviceSize } from "./sizes.ts";

/** «ana@…» → «ana»: in the timeline the user name is enough (the email, on hover) */
const usuario = (correo: string) => correo.split("@")[0];
/** «de hoy, 4:52 p. m.», «de ayer, …» or «del 26 de noviembre, …» */
const deLaFecha = (iso: string) => {
  const c = relativeTime(iso);
  return /^(Hoy|Ayer)/.test(c) ? `de ${c.toLowerCase()}` : `del ${c}`;
};

/**
 * «Qué cambió»: the version's information (when, who, whether it is the site's, what it is compared
 * with) and the full list of its changes, with the parts of each section that changed.
 */
function QueCambio({
  abierto,
  cerrar,
  documento,
  version,
  enElSitio,
  previa,
  lista,
}: {
  abierto: boolean;
  cerrar: () => void;
  documento: string;
  version: { version: number; publicadoEn: string; publicadoPor: string };
  enElSitio: boolean;
  previa: HistoryVersion | null;
  lista: Change[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (abierto && !d?.open) d?.showModal();
    else if (!abierto && d?.open) d.close();
  }, [abierto]);
  return (
    <dialog
      ref={ref}
      onClose={cerrar}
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
            <dd>{documento}</dd>
            <dt className="text-panel-gray">Versión</dt>
            <dd>
              {version.version}
              {enElSitio ? " · la que ve el sitio" : ""}
            </dd>
            <dt className="text-panel-gray">Publicada</dt>
            <dd>{relativeTime(version.publicadoEn)}</dd>
            <dt className="text-panel-gray">Por</dt>
            <dd className="break-words">{version.publicadoPor}</dd>
            <dt className="text-panel-gray">Comparada con</dt>
            <dd>
              {previa
                ? `la versión ${previa.version} ${deLaFecha(previa.publicadoEn)}`
                : "el contenido original del sitio (es la primera versión publicada)"}
            </dd>
          </dl>
          <h3 className="mt-5 text-sm font-semibold">
            {lista.length === 0
              ? "Sin cambios"
              : lista.length === 1
                ? "1 cambio"
                : `${lista.length} cambios`}
          </h3>
          <ul className="mt-2 flex flex-col divide-y divide-panel-line rounded-md border border-panel-line text-sm">
            {lista.length === 0 && (
              <li className="px-3 py-2 text-panel-gray">
                Es igual a la anterior.
              </li>
            )}
            {lista.map((c, i) => (
              <li key={i} className="px-3 py-2">
                <p>{capitalize(c.texto)}</p>
                {c.partes && c.partes.length > 0 && (
                  <p className="mt-0.5 text-xs text-panel-gray">
                    {c.partes.join(" · ")}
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
export function HistoryPanel({
  id,
  tamano,
}: {
  id: string;
  tamano: DeviceSize;
}) {
  const e = useEditor();
  const docId = id;

  const [versiones, setVersiones] = useState<HistoryVersion[] | null>(null);
  /** Notice after restoring (or if it failed) */
  const [nota, setNota] = useState<string | null>(null);
  /** What the chosen version changed from the previous one (or from the original content) */
  const [detalle, setDetalle] = useState<{
    lista: Change[];
    previa: HistoryVersion | null;
  } | null>(null);
  const [verCambios, setVerCambios] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const vista = e.vista?.docId === docId ? e.vista : null;

  const leer = useCallback(() => {
    setVersiones(null);
    api
      .historial(docId)
      .then(setVersiones)
      .catch(() => setVersiones([]));
  }, [docId]);
  useEffect(() => {
    leer();
    viewVersion(null);
  }, [leer]);
  // If something is published (here, in another tab or by someone else), the timeline updates
  const publicada = e.detalles[docId]?.publicado?.version;
  useEffect(() => {
    if (publicada === undefined) return;
    api
      .historial(docId)
      .then(setVersiones)
      .catch(() => {});
  }, [docId, publicada]);
  // On leaving the tab, the canvas goes back to what is being edited
  useEffect(() => () => viewVersion(null), []);

  const elegir = async (v: HistoryVersion | null) => {
    setConfirmando(false);
    setNota(null);
    setDetalle(null);
    if (!v) return viewVersion(null);
    const leida = await api.version(docId, v.version);
    const elegida = {
      ...leida,
      contenido: config().migrate(docId, leida.contenido),
    };
    viewVersion({ docId, ...elegida });
    // The previous published one or, if it is the first, the site's original content
    const previa = versiones?.find((x) => x.version < v.version);
    const antes = previa
      ? config().migrate(
          docId,
          (await api.version(docId, previa.version)).contenido,
        )
      : e.detalles[docId]?.base;
    setDetalle({
      lista: changesBetween(antes, elegida.contenido),
      previa: previa ?? null,
    });
  };

  const restaurar = async () => {
    if (!vista) return;
    setOcupado(true);
    try {
      const r = await api.restaurar(docId, vista.version);
      await reload(docId);
      viewVersion(null);
      setNota(
        `Se publicó la versión ${deLaFecha(vista.publicadoEn)} como versión ${r.version}.`,
      );
      leer();
    } catch {
      setNota("No se pudo restaurar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
      setConfirmando(false);
    }
  };

  const conBorrador = e.pendientes.has(docId);

  return (
    // On a phone, the list of versions goes below, full width (on the side it squeezed the page)
    <div className="flex h-full max-md:flex-col">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Chosen version: two lines (which version and its changes; the actions) and, on wide
            screens, a single one. The detail of the changes, in a dialog */}
        {vista && (
          <div
            role="status"
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-panel-line bg-panel-highlight/40 px-4 py-2 text-sm xl:flex"
          >
            <p className="min-w-0 truncate xl:flex-1" title={nombreDe(docId)}>
              {confirmando ? (
                <>
                  Se publica como versión nueva
                  {conBorrador && " y se descartan tus cambios sin publicar"}.
                </>
              ) : (
                <>
                  <span className="font-medium">
                    {`Versión ${deLaFecha(vista.publicadoEn)}`}
                  </span>
                  {vista.version === versiones?.[0]?.version && (
                    <span className="text-panel-gray"> · en el sitio</span>
                  )}
                </>
              )}
            </p>
            {!confirmando && detalle && (
              <button
                type="button"
                onClick={() => setVerCambios(true)}
                className="shrink-0 font-medium underline underline-offset-2"
              >
                {detalle.lista.length > 1
                  ? `Ver ${detalle.lista.length} cambios`
                  : "Ver qué cambió"}
              </button>
            )}
            <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2 xl:shrink-0">
              {!confirmando && vista.version !== versiones?.[0]?.version && (
                <button
                  type="button"
                  onClick={() => setConfirmando(true)}
                  className="rounded-md bg-panel-ink px-3 py-1.5 font-medium text-white"
                >
                  Restaurar esta versión
                </button>
              )}
              {confirmando && (
                <>
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => void restaurar()}
                    className="rounded-md bg-panel-ink px-3 py-1.5 font-medium text-white disabled:opacity-40"
                  >
                    {ocupado ? "Restaurando…" : "Sí, restaurar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    className="rounded-md px-3 py-1.5 hover:bg-white/60"
                  >
                    Cancelar
                  </button>
                </>
              )}
              {!confirmando && (
                <button
                  type="button"
                  onClick={() => void elegir(null)}
                  className="underline underline-offset-2"
                >
                  Volver a lo que estoy editando
                </button>
              )}
            </div>
          </div>
        )}
        {!vista && nota && (
          <div
            role="status"
            className="flex items-center justify-between gap-4 border-b border-panel-line bg-panel-highlight/40 px-4 py-2 text-sm"
          >
            <p className="min-w-0">{nota}</p>
            <button
              type="button"
              onClick={() => setNota(null)}
              className="shrink-0 underline underline-offset-2"
            >
              Cerrar
            </button>
          </div>
        )}
        {vista && detalle && (
          <QueCambio
            abierto={verCambios}
            cerrar={() => setVerCambios(false)}
            documento={nombreDe(docId)}
            version={vista}
            enElSitio={vista.version === versiones?.[0]?.version}
            previa={detalle.previa}
            lista={detalle.lista}
          />
        )}
        <div className="min-h-0 flex-1">
          <Canvas tamano={tamano} />
        </div>
      </div>

      <aside
        aria-label="Historial"
        className="w-72 shrink-0 overflow-y-auto border-l border-panel-line bg-white p-4 max-md:max-h-[40dvh] max-md:w-full max-md:border-t max-md:border-l-0"
      >
        <h2 className="text-base font-semibold">Historial</h2>
        <p className="mt-1 text-sm text-panel-gray">{nombreDe(docId)}</p>

        <ol className="mt-4 flex flex-col gap-1">
          <li>
            <button
              type="button"
              aria-current={!vista ? "true" : undefined}
              onClick={() => void elegir(null)}
              className={cn(
                "w-full rounded-md px-3 py-2 text-left text-sm",
                !vista ? "bg-panel-highlight/60" : "hover:bg-panel-sheet",
              )}
            >
              <span className="block font-medium">Lo que estás editando</span>
              <span className="text-panel-gray">
                {conBorrador
                  ? "Con cambios sin publicar"
                  : "Igual a lo publicado"}
              </span>
            </button>
          </li>
          {versiones === null && (
            <li className="px-3 py-2 text-sm text-panel-gray">Cargando…</li>
          )}
          {versiones?.length === 0 && (
            <li className="px-3 py-2 text-sm text-panel-gray">
              Todavía no se publicó ninguna versión: el sitio muestra el
              contenido original.
            </li>
          )}
          {versiones?.map((v, i) => (
            <li key={v.version}>
              <button
                type="button"
                aria-current={vista?.version === v.version ? "true" : undefined}
                onClick={() => void elegir(v)}
                className={cn(
                  "w-full rounded-md px-3 py-2 text-left text-sm",
                  vista?.version === v.version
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
                  {usuario(v.publicadoPor)} · versión {v.version}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
