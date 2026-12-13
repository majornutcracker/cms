/**
 * «Información compartida»: the data of the shared info that texts use as variables («{telefono}»,
 * «{correo}»…). Each one is edited here only once and shows where it is used, with «Ir» to reach the
 * text. It opens from the panel's bar, from the footer and from the help of the fields. At the
 * bottom, pinned, «Historial» (the published versions of the shared info, in the same dialog) and
 * «Listo».
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, History, X } from "lucide-react";
import { cn } from "../cn.ts";
import { api, relativeTime, type HistoryVersion } from "../api.ts";
import { changeSummary } from "../changes.ts";
import { config } from "../config.ts";
import type { Page as Pagina } from "../model.ts";
import { documentName } from "../documents.ts";
import { fieldLabel } from "../labels.ts";

/** The document of the shared info, its variables and their values */
const GENERAL = () => config().sharedInfo.docId;
const VARIABLES = () => config().sharedInfo.variables;
const valoresDe = (doc: unknown) => config().sharedInfo.values(doc);
const migrar = (id: string, doc: unknown) => config().migrate(id, doc);
import { showSharedInfo, goTo, reload, useEditor } from "../store.ts";
import { TextField } from "./TextField.tsx";

/** Where a variable is used: every text of any document that names it. */
function usos(docs: Record<string, unknown>, clave: string) {
  const out: { docId: string; ruta: string }[] = [];
  const recorrer = (v: unknown, docId: string, ruta: string) => {
    if (typeof v === "string") {
      if (v.includes(`{${clave}}`)) out.push({ docId, ruta });
    } else if (Array.isArray(v))
      v.forEach((x, i) => recorrer(x, docId, ruta ? `${ruta}.${i}` : `${i}`));
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v))
        recorrer(x, docId, ruta ? `${ruta}.${k}` : k);
  };
  for (const [docId, doc] of Object.entries(docs))
    if (docId !== GENERAL()) recorrer(doc, docId, "");
  return out;
}

/** Name of an element of a list, in singular. */
const UNO: Record<string, string> = {
  items: "Elemento",
  apartados: "Apartado",
  preguntas: "Pregunta",
  columnas: "Columna",
  parrafos: "Párrafo",
};

/** «Contacto › Lista de íconos › Elemento 2 · Texto» */
function lugar(docs: Record<string, unknown>, docId: string, ruta: string) {
  const m = /^secciones\.(\d+)\.?(.*)$/.exec(ruta);
  const partes = [documentName(docId)];
  if (m) {
    const s = (docs[docId] as Pagina).secciones[Number(m[1])];
    partes.push(config().sections.names[s.tipo]);
    ruta = m[2];
  }
  const campo = ruta
    .split(".")
    .map((k, i, l) =>
      /^\d+$/.test(k)
        ? null
        : /^\d+$/.test(l[i + 1] ?? "")
          ? `${UNO[k] ?? fieldLabel(k)} ${Number(l[i + 1]) + 1}`
          : fieldLabel(k),
    )
    .filter(Boolean)
    .join(" · ");
  return [...partes, campo].filter(Boolean).join(" › ");
}

/** «ana@…» → «ana» */
const usuario = (correo: string) => correo.split("@")[0];

/**
 * History of the shared info: each published version; opening one shows what changed from the
 * previous one and how the data were. «Restaurar» publishes it as a new version.
 */
function HistorialGeneral() {
  const e = useEditor();
  const [versiones, setVersiones] = useState<HistoryVersion[] | null>(null);
  const [abierta, setAbierta] = useState<{
    version: number;
    contenido: unknown;
    nota: string;
  } | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const leer = useCallback(() => {
    api
      .historial(GENERAL())
      .then(setVersiones)
      .catch(() => setVersiones([]));
  }, []);
  useEffect(leer, [leer]);

  const abrir = async (v: HistoryVersion) => {
    setConfirmando(false);
    setAviso(null);
    if (abierta?.version === v.version) return setAbierta(null);
    const contenido = migrar(
      GENERAL(),
      (await api.version(GENERAL(), v.version)).contenido,
    );
    // The previous published one or, if it is the first, the site's original content
    const previa = versiones?.find((x) => x.version < v.version);
    const antes = previa
      ? migrar(
          GENERAL(),
          (await api.version(GENERAL(), previa.version)).contenido,
        )
      : e.detalles[GENERAL()]?.base;
    setAbierta({
      version: v.version,
      contenido,
      nota: previa
        ? changeSummary(antes, contenido)
        : `Primera versión publicada. ${changeSummary(antes, contenido)}`,
    });
  };

  const restaurar = async () => {
    if (!abierta) return;
    setOcupado(true);
    try {
      const r = await api.restaurar(GENERAL(), abierta.version);
      await reload(GENERAL());
      setAviso(
        `Se publicó la versión ${abierta.version} como versión ${r.version}.`,
      );
      setAbierta(null);
      leer();
    } catch {
      setAviso("No se pudo restaurar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
      setConfirmando(false);
    }
  };

  const conBorrador = e.pendientes.has(GENERAL());
  return (
    <div className="mt-5">
      {aviso && (
        <p
          role="status"
          className="mb-3 rounded-md bg-panel-highlight/40 px-3 py-2 text-sm"
        >
          {aviso}
        </p>
      )}
      {versiones === null && (
        <p className="text-sm text-panel-gray">Cargando…</p>
      )}
      {versiones?.length === 0 && (
        <p className="text-sm text-panel-gray">
          Todavía no se publicó ninguna versión: el sitio usa la información
          original.
        </p>
      )}
      <ol className="flex flex-col gap-1">
        {versiones?.map((v, i) => {
          const esta = abierta?.version === v.version;
          const valores = esta ? valoresDe(abierta.contenido) : null;
          return (
            <li
              key={v.version}
              className={cn("rounded-md", esta && "border border-panel-line")}
            >
              <button
                type="button"
                aria-expanded={esta}
                onClick={() => void abrir(v)}
                className={cn(
                  "w-full rounded-md px-3 py-2 text-left text-sm",
                  esta ? "bg-panel-highlight/60" : "hover:bg-panel-sheet",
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
              {esta && valores && (
                <div className="px-3 pt-2 pb-3 text-sm">
                  <p>{abierta.nota}</p>
                  <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                    {VARIABLES().map((x) => (
                      <div key={x.clave} className="contents">
                        <dt className="text-panel-gray">{x.nombre}</dt>
                        <dd className="break-words">
                          {/* The legal data start with «, » (they go after a name) */}
                          {valores[x.clave].replace(/^, /, "") || "(vacío)"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {i > 0 && !confirmando && (
                    <button
                      type="button"
                      onClick={() => setConfirmando(true)}
                      className="mt-3 rounded-md bg-panel-ink px-3 py-1.5 font-medium text-white"
                    >
                      Restaurar esta versión
                    </button>
                  )}
                  {confirmando && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span>
                        Se publica como versión nueva
                        {conBorrador &&
                          " y se descartan tus cambios sin publicar"}
                        .
                      </span>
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
                        className="rounded-md px-3 py-1.5 hover:bg-panel-sheet"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function SharedInfo() {
  const e = useEditor();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (e.infoCompartida && !d?.open) d?.showModal();
    else if (!e.infoCompartida && d?.open) d.close();
  }, [e.infoCompartida]);
  const valores = valoresDe(e.docs[GENERAL()]);
  // The information (to edit it) or its history, in the same dialog
  const [historial, setHistorial] = useState(false);
  useEffect(() => {
    if (!e.infoCompartida) setHistorial(false);
  }, [e.infoCompartida]);
  return (
    <dialog
      ref={ref}
      onClose={() => showSharedInfo(false)}
      // A click outside the content (on the dark backdrop) closes it
      onClick={(ev) => ev.target === ev.currentTarget && ref.current?.close()}
      aria-labelledby="info-titulo"
      className={[
        "m-auto w-[min(40rem,calc(100%-2rem))] rounded-lg bg-white p-0 text-panel-ink backdrop:bg-panel-ink/40",
        // Phone: full screen
        "max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none",
      ].join(" ")}
    >
      <div className="relative flex max-h-[85dvh] flex-col max-sm:h-full max-sm:max-h-none">
        {/* What scrolls: the title and the data (or the history). At the bottom, pinned, the buttons */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 max-sm:p-4">
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => ref.current?.close()}
            className="absolute top-4 right-4 grid size-8 place-items-center rounded-sm text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
          <h2 id="info-titulo" className="pr-10 text-lg font-semibold">
            {historial
              ? "Historial de la información compartida"
              : "Información compartida"}
          </h2>
          {historial ? (
            <>
              <p className="mt-1 text-sm text-panel-gray">
                Las versiones publicadas. Abre una para ver qué cambió y cómo
                quedaban los datos.
              </p>
              <HistorialGeneral />
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-panel-gray">
                Datos que se escriben una sola vez y se usan en varios textos.
                En un texto, escribe la variable entre llaves, por ejemplo{" "}
                <code className="rounded bg-panel-sheet px-1">
                  {"{telefono}"}
                </code>
                : el sitio muestra el dato y se actualiza solo cuando lo cambias
                aquí.
              </p>
              <ul className="mt-5 flex flex-col gap-5">
                {VARIABLES().map((v) => {
                  const lista = usos(e.docs, v.clave);
                  return (
                    <li
                      key={v.clave}
                      className="rounded-md border border-panel-line p-4"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold">{v.nombre}</h3>
                        <code className="rounded bg-panel-sheet px-1.5 text-xs">{`{${v.clave}}`}</code>
                      </div>
                      <div className="mt-2">
                        {v.campo ? (
                          <TextField
                            docId={GENERAL()}
                            ruta={v.campo}
                            etiqueta={v.ayuda}
                          />
                        ) : (
                          <>
                            <p className="text-xs text-panel-gray">{v.ayuda}</p>
                            <div className="mt-2 flex flex-col gap-2">
                              {(
                                ["razonSocial", "ruc", "domicilio"] as const
                              ).map((k) => (
                                <TextField
                                  key={k}
                                  docId={GENERAL()}
                                  ruta={`legal.${k}`}
                                  etiqueta={fieldLabel(k)}
                                />
                              ))}
                            </div>
                            <p className="mt-2 text-xs">
                              Se ve así: «{valores[v.clave] || "(vacío)"}»
                            </p>
                          </>
                        )}
                      </div>
                      <p className="mt-3 text-xs font-medium text-panel-gray">
                        {lista.length
                          ? `Se usa en ${lista.length === 1 ? "1 texto" : `${lista.length} textos`}`
                          : "Todavía no se usa en ningún texto"}
                      </p>
                      {lista.length > 0 && (
                        <ul className="mt-1 flex flex-col">
                          {lista.map((u) => (
                            <li
                              key={u.docId + u.ruta}
                              className="flex items-center justify-between gap-2 text-sm"
                            >
                              <span className="min-w-0 truncate">
                                {lugar(e.docs, u.docId, u.ruta)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  showSharedInfo(false);
                                  goTo(u.docId, u.ruta);
                                }}
                                className="shrink-0 rounded px-2 py-0.5 hover:bg-panel-sheet"
                              >
                                Ir
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-panel-line bg-white px-6 py-3 max-sm:px-4">
          <button
            type="button"
            onClick={() => setHistorial((h) => !h)}
            className="flex h-9 items-center gap-1.5 rounded-md px-3 text-sm hover:bg-panel-sheet"
          >
            {historial ? (
              <>
                <ChevronLeft aria-hidden className="size-4" />
                Volver a la información
              </>
            ) : (
              <>
                <History aria-hidden className="size-4" />
                Historial
              </>
            )}
          </button>
          <form method="dialog">
            <button
              type="submit"
              className="h-9 rounded-md bg-panel-ink px-4 text-sm font-medium text-white"
            >
              Listo
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}
