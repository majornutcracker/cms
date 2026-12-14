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
import type { Page } from "../model.ts";
import { documentName } from "../documents.ts";
import { fieldLabel } from "../labels.ts";

/** The document of the shared info, its variables and their values */
const GENERAL = () => config().sharedInfo.docId;
const VARIABLES = () => config().sharedInfo.variables;
const valuesOf = (doc: unknown) => config().sharedInfo.values(doc);
const migrate = (id: string, doc: unknown) => config().migrate(id, doc);
import { showSharedInfo, goTo, reload, useEditor } from "../store.ts";
import { TextField } from "./TextField.tsx";

/** Where a variable is used: every text of any document that names it. */
function uses(docs: Record<string, unknown>, key: string) {
  const out: { docId: string; path: string }[] = [];
  const walk = (v: unknown, docId: string, path: string) => {
    if (typeof v === "string") {
      if (v.includes(`{${key}}`)) out.push({ docId, path });
    } else if (Array.isArray(v))
      v.forEach((x, i) => walk(x, docId, path ? `${path}.${i}` : `${i}`));
    else if (v && typeof v === "object")
      for (const [k, x] of Object.entries(v))
        walk(x, docId, path ? `${path}.${k}` : k);
  };
  for (const [docId, doc] of Object.entries(docs))
    if (docId !== GENERAL()) walk(doc, docId, "");
  return out;
}

/** Name of an element of a list, in singular. */
const ONE: Record<string, string> = {
  items: "Elemento",
  apartados: "Apartado",
  preguntas: "Pregunta",
  columnas: "Columna",
  parrafos: "Párrafo",
};

/** «Contacto › Lista de íconos › Elemento 2 · Texto» */
function place(docs: Record<string, unknown>, docId: string, path: string) {
  const m = /^secciones\.(\d+)\.?(.*)$/.exec(path);
  const parts = [documentName(docId)];
  if (m) {
    const s = (docs[docId] as Page).secciones[Number(m[1])];
    parts.push(config().sections.names[s.tipo]);
    path = m[2];
  }
  const field = path
    .split(".")
    .map((k, i, l) =>
      /^\d+$/.test(k)
        ? null
        : /^\d+$/.test(l[i + 1] ?? "")
          ? `${ONE[k] ?? fieldLabel(k)} ${Number(l[i + 1]) + 1}`
          : fieldLabel(k),
    )
    .filter(Boolean)
    .join(" · ");
  return [...parts, field].filter(Boolean).join(" › ");
}

/** «ana@…» → «ana» */
const user = (email: string) => email.split("@")[0];

/**
 * History of the shared info: each published version; opening one shows what changed from the
 * previous one and how the data were. «Restaurar» publishes it as a new version.
 */
function GeneralHistory() {
  const e = useEditor();
  const [versions, setVersions] = useState<HistoryVersion[] | null>(null);
  const [open, setOpen] = useState<{
    version: number;
    content: unknown;
    note: string;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const read = useCallback(() => {
    api
      .history(GENERAL())
      .then(setVersions)
      .catch(() => setVersions([]));
  }, []);
  useEffect(read, [read]);

  const toggleVersion = async (v: HistoryVersion) => {
    setConfirming(false);
    setNotice(null);
    if (open?.version === v.version) return setOpen(null);
    const content = migrate(
      GENERAL(),
      (await api.version(GENERAL(), v.version)).contenido,
    );
    // The previous published one or, if it is the first, the site's original content
    const preview = versions?.find((x) => x.version < v.version);
    const before = preview
      ? migrate(
          GENERAL(),
          (await api.version(GENERAL(), preview.version)).contenido,
        )
      : e.details[GENERAL()]?.base;
    setOpen({
      version: v.version,
      content,
      note: preview
        ? changeSummary(before, content)
        : `Primera versión publicada. ${changeSummary(before, content)}`,
    });
  };

  const restore = async () => {
    if (!open) return;
    setBusy(true);
    try {
      const r = await api.restore(GENERAL(), open.version);
      await reload(GENERAL());
      setNotice(
        `Se publicó la versión ${open.version} como versión ${r.version}.`,
      );
      setOpen(null);
      read();
    } catch {
      setNotice("No se pudo restaurar. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const withDraft = e.pending.has(GENERAL());
  return (
    <div className="mt-5">
      {notice && (
        <p
          role="status"
          className="mb-3 rounded-md bg-panel-highlight/40 px-3 py-2 text-sm"
        >
          {notice}
        </p>
      )}
      {versions === null && (
        <p className="text-sm text-panel-gray">Cargando…</p>
      )}
      {versions?.length === 0 && (
        <p className="text-sm text-panel-gray">
          Todavía no se publicó ninguna versión: el sitio usa la información
          original.
        </p>
      )}
      <ol className="flex flex-col gap-1">
        {versions?.map((v, i) => {
          const isOpen = open?.version === v.version;
          const values = isOpen ? valuesOf(open.content) : null;
          return (
            <li
              key={v.version}
              className={cn("rounded-md", isOpen && "border border-panel-line")}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => void toggleVersion(v)}
                className={cn(
                  "w-full rounded-md px-3 py-2 text-left text-sm",
                  isOpen ? "bg-panel-highlight/60" : "hover:bg-panel-sheet",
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
              {isOpen && values && (
                <div className="px-3 pt-2 pb-3 text-sm">
                  <p>{open.note}</p>
                  <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                    {VARIABLES().map((x) => (
                      <div key={x.key} className="contents">
                        <dt className="text-panel-gray">{x.name}</dt>
                        <dd className="break-words">
                          {/* The legal data start with «, » (they go after a name) */}
                          {values[x.key].replace(/^, /, "") || "(vacío)"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {i > 0 && !confirming && (
                    <button
                      type="button"
                      onClick={() => setConfirming(true)}
                      className="mt-3 rounded-md bg-panel-ink px-3 py-1.5 font-medium text-white"
                    >
                      Restaurar esta versión
                    </button>
                  )}
                  {confirming && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span>
                        Se publica como versión nueva
                        {withDraft &&
                          " y se descartan tus cambios sin publicar"}
                        .
                      </span>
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
    if (e.sharedInfo && !d?.open) d?.showModal();
    else if (!e.sharedInfo && d?.open) d.close();
  }, [e.sharedInfo]);
  const values = valuesOf(e.docs[GENERAL()]);
  // The information (to edit it) or its history, in the same dialog
  const [showHistory, setShowHistory] = useState(false);
  // Closing the dialog also closes its history (adjusted during the render, not in an effect)
  if (!e.sharedInfo && showHistory) setShowHistory(false);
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
            {showHistory
              ? "Historial de la información compartida"
              : "Información compartida"}
          </h2>
          {showHistory ? (
            <>
              <p className="mt-1 text-sm text-panel-gray">
                Las versiones publicadas. Abre una para ver qué cambió y cómo
                quedaban los datos.
              </p>
              <GeneralHistory />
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
                  const list = uses(e.docs, v.key);
                  return (
                    <li
                      key={v.key}
                      className="rounded-md border border-panel-line p-4"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-sm font-semibold">{v.name}</h3>
                        <code className="rounded bg-panel-sheet px-1.5 text-xs">{`{${v.key}}`}</code>
                      </div>
                      <div className="mt-2">
                        {v.field ? (
                          <TextField
                            docId={GENERAL()}
                            path={v.field}
                            label={v.help}
                          />
                        ) : (
                          <>
                            <p className="text-xs text-panel-gray">{v.help}</p>
                            <div className="mt-2 flex flex-col gap-2">
                              {(v.fields ?? []).map((path) => (
                                <TextField
                                  key={path}
                                  docId={GENERAL()}
                                  path={path}
                                  label={fieldLabel(path.split(".").pop()!)}
                                />
                              ))}
                            </div>
                            <p className="mt-2 text-xs">
                              Se ve así: «{values[v.key] || "(vacío)"}»
                            </p>
                          </>
                        )}
                      </div>
                      <p className="mt-3 text-xs font-medium text-panel-gray">
                        {list.length
                          ? `Se usa en ${list.length === 1 ? "1 texto" : `${list.length} textos`}`
                          : "Todavía no se usa en ningún texto"}
                      </p>
                      {list.length > 0 && (
                        <ul className="mt-1 flex flex-col">
                          {list.map((u) => (
                            <li
                              key={u.docId + u.path}
                              className="flex items-center justify-between gap-2 text-sm"
                            >
                              <span className="min-w-0 truncate">
                                {place(e.docs, u.docId, u.path)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  showSharedInfo(false);
                                  goTo(u.docId, u.path);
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
            onClick={() => setShowHistory((h) => !h)}
            className="flex h-9 items-center gap-1.5 rounded-md px-3 text-sm hover:bg-panel-sheet"
          >
            {showHistory ? (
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
