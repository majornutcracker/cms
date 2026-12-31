/**
 * «Información compartida»: the data of the shared info that texts use as variables («{telefono}»,
 * «{correo}»…). Each one is edited here only once and shows where it is used, with «Ir» to reach the
 * text. It opens from the panel's bar, from the footer and from the help of the fields. At the
 * bottom, pinned, «Historial» (the published versions of the shared info, in the same dialog) and
 * «Listo».
 */
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Dialog,
  SelectableItem,
  SelectableList,
} from "@majornutcracker/design-system-react";
import { IconChevronLeft, IconHistory } from "@tabler/icons-react";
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
      {notice && <Alert className="mb-3">{notice}</Alert>}
      {versions === null && (
        <p className="text-sm text-panel-gray">Cargando…</p>
      )}
      {versions?.length === 0 && (
        <p className="text-sm text-panel-gray">
          Todavía no se publicó ninguna versión: el sitio usa la información
          original.
        </p>
      )}
      <SelectableList>
        {versions?.map((v, i) => {
          const isOpen = open?.version === v.version;
          const values = isOpen ? valuesOf(open.content) : null;
          return (
            <SelectableItem
              key={v.version}
              title={relativeTime(v.publicadoEn)}
              description={
                <span title={v.publicadoPor}>
                  {user(v.publicadoPor)} · versión {v.version}
                </span>
              }
              end={i === 0 && <Badge tone="success">En el sitio</Badge>}
              expanded={isOpen}
              onClick={() => void toggleVersion(v)}
            >
              {isOpen && values && (
                <div>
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
                    <Button
                      size="sm"
                      className="mt-3"
                      onClick={() => setConfirming(true)}
                    >
                      Restaurar esta versión
                    </Button>
                  )}
                  {confirming && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span>
                        Se publica como versión nueva
                        {withDraft &&
                          " y se descartan tus cambios sin publicar"}
                        .
                      </span>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => void restore()}
                      >
                        {busy ? "Restaurando…" : "Sí, restaurar"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirming(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </SelectableItem>
          );
        })}
      </SelectableList>
    </div>
  );
}

export function SharedInfo() {
  const e = useEditor();
  const values = valuesOf(e.docs[GENERAL()]);
  // The information (to edit it) or its history, in the same dialog
  const [showHistory, setShowHistory] = useState(false);
  // Closing the dialog also closes its history (adjusted during the render, not in an effect)
  if (!e.sharedInfo && showHistory) setShowHistory(false);
  return (
    <Dialog
      open={e.sharedInfo}
      onClose={() => showSharedInfo(false)}
      size="lg"
      fullScreenOnMobile
      bodyTone="primary"
      title={
        showHistory
          ? "Historial de la información compartida"
          : "Información compartida"
      }
      actions={
        <>
          <Button
            variant="ghost"
            className="mr-auto"
            startIcon={showHistory ? <IconChevronLeft /> : <IconHistory />}
            onClick={() => setShowHistory((h) => !h)}
          >
            {showHistory ? "Volver a la información" : "Historial"}
          </Button>
          <Button onClick={() => showSharedInfo(false)}>Listo</Button>
        </>
      }
    >
      {showHistory ? (
        <>
          <p className="text-sm text-panel-gray">
            Las versiones publicadas. Abre una para ver qué cambió y cómo
            quedaban los datos.
          </p>
          <GeneralHistory />
        </>
      ) : (
        <>
          <p className="text-sm text-panel-gray">
            Datos que se escriben una sola vez y se usan en varios textos. En un
            texto, escribe la variable entre llaves, por ejemplo{" "}
            <code className="rounded bg-panel-sheet px-1">{"{telefono}"}</code>:
            el sitio muestra el dato y se actualiza solo cuando lo cambias aquí.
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
                          <Button
                            variant="ghost"
                            size="sm"
                            flush="end"
                            onClick={() => {
                              showSharedInfo(false);
                              goTo(u.docId, u.path);
                            }}
                          >
                            Ir
                          </Button>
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
    </Dialog>
  );
}
