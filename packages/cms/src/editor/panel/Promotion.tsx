/**
 * The «Avisos» tab: the site's popup. Like Editar and Historial: the canvas shows the home page as a
 * visitor will see it, with the popup on top (a real preview, at the chosen screen size), and the
 * options go in the side panel, with a single scroll.
 *
 * Two environments, each one with its preview:
 * - **Edición**: prepared without touching the site. «Guardar» keeps it on the server; «Publicar»
 *   replaces what is published (and asks to confirm it, since there is no history). «Traer lo
 *   publicado» copies here what is on the site, to change it calmly.
 * - **Publicado**: what is on the site. It is fixed and published directly («Publicar cambios»), or
 *   removed («Quitar del sitio», which can leave it in Edición).
 *
 * One element or a carousel of up to 4: images (flyers) or written notices (like the text of the legal
 * pages), each one with an optional button and last day. Elements fold: one is edited at a time, and
 * the preview stays on it. The carousel has its indicator (below or floating, with a tone per image)
 * and can move on by itself. It is apart from the pages and has no history.
 *
 * Images are prepared in the browser (images.ts) and travel as base64 when saving. What is edited
 * without saving is kept when switching tab or environment (in memory).
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarX,
  ChevronDown,
  Copy,
  Eye,
  ImagePlus,
  TextQuote,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  isCurrent,
  MAX_ELEMENTS,
  RECOMMENDED_IMAGE_BYTES,
  SECONDS_PER_ELEMENT,
  todayIn,
  type Promotion,
  type PromotionAction,
  type PromotionButton,
} from "../../schema/promotion.ts";
import { promotionStamp } from "../../server/protocol.ts";
import { cn } from "../cn.ts";
import { config, type PreviewElement } from "../config.ts";
import {
  api,
  relativeTime,
  ApiError,
  type Conflict,
  type PromotionState,
} from "../api.ts";
import {
  toRequest,
  fromServer,
  fingerprint,
  sameContent,
  type EditablePromotion,
  type EditableElement,
  type EditableImage,
  type EditableNotice,
} from "../promotion.ts";
import { openPromotionPreview, setPromotionPreview } from "../store.ts";
import { formatBytes, prepareImage } from "../images.ts";
import { Help } from "./Help.tsx";
import { ActionControl } from "./ActionControl.tsx";
import { SidePanel } from "./SidePanel.tsx";
import { Segments } from "./Segments.tsx";

type Side = "edicion" | "publicada";
const SIDES: { id: Side; name: string }[] = [
  { id: "edicion", name: "Edición" },
  { id: "publicada", name: "Publicado" },
];

/**
 * What is edited without saving in each environment and which one was open, while the panel is open.
 * `server` is the last thing that arrived and `base`, the date of what started being edited in each
 * environment: if it is another one when sending, someone else changed it (promotionStamp).
 */
const inProgress: Record<Side, EditablePromotion | null> & {
  side: Side;
  server: PromotionState | null;
  base: Record<Side, string | null>;
} = {
  edicion: null,
  publicada: null,
  side: "edicion",
  server: null,
  base: { edicion: null, publicada: null },
};

/** Remembers what the server sent: the latest state and, for the given environments, their base. */
function rememberServer(r: PromotionState, sides: readonly Side[]) {
  for (const e of sides) inProgress.base[e] = r[e]?.en ?? null;
  inProgress.server = r;
}

/** What is being sent to the server */
type Operation = PromotionAction | "quitar";

/** Today in the site's time zone (YYYY-MM-DD) */
const todayOnSite = () => todayIn(config().timeZone);
/** Does it show today? Published and with at least one current element. */
const current = (p: Promotion) => isCurrent(p, config().timeZone);
/** What the panel sends, with the site's destinations */
const promotionSubmission = () =>
  config().modules.promotion!.schemas.submission;

const src = (i: EditableImage) => `data:${i.formato};base64,${i.datos}`;

/** What the preview paints: with example texts while a notice is empty. */
const toPreview = (e: EditableElement): PreviewElement =>
  e.tipo === "imagen"
    ? {
        tipo: "imagen",
        src: src(e),
        alt: e.alt,
        ancho: e.ancho,
        alto: e.alto,
        tono: e.tono,
        boton: e.boton,
        hasta: e.hasta,
      }
    : {
        tipo: "texto",
        antetitulo: e.antetitulo || undefined,
        titulo: e.titulo || "Título del aviso",
        cuerpo: e.cuerpo || "Escribe aquí el aviso.",
        boton: e.boton,
        hasta: e.hasta,
      };

/** How many elements are past their last day. */
const expiredOf = (l: { hasta?: string }[]) =>
  l.filter((e) => !!e.hasta && e.hasta < todayOnSite()).length;

const nameOf = (e: EditableElement, n: number) =>
  e.tipo === "imagen" ? `Imagen ${n + 1}` : `Aviso ${n + 1}`;

const entry =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";
const link =
  "flex items-center gap-1 rounded text-xs text-panel-gray underline-offset-2 hover:text-panel-ink hover:underline disabled:opacity-40";

const buttons = "mt-2 grid grid-cols-2 gap-2 lg:grid-cols-1";
const primary =
  "h-9 truncate rounded-sm bg-panel-ink px-3 text-sm font-medium text-white disabled:opacity-40";
const secondary =
  "h-9 truncate rounded-sm border border-panel-line px-3 text-sm font-medium hover:bg-panel-sheet disabled:opacity-40";

/** A question before something that cannot be undone. */
type Question = {
  title: string;
  text: ReactNode;
  actions: { name: string; danger?: boolean; run: () => void }[];
};

function Confirm({
  question,
  close,
}: {
  question: Question | null;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (question && !d?.open) d?.showModal();
    else if (!question && d?.open) d.close();
  }, [question]);
  return (
    <dialog
      ref={ref}
      // Esc. Without onClose: its event comes late, and would close a question opened right after
      onCancel={(ev) => {
        ev.preventDefault();
        close();
      }}
      aria-labelledby={id}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg bg-white p-6 text-panel-ink backdrop:bg-panel-ink/40"
    >
      {question && (
        <>
          <h2 id={id} className="text-lg font-semibold">
            {question.title}
          </h2>
          <div className="mt-2 flex flex-col gap-2 text-sm text-panel-gray">
            {question.text}
          </div>
          <div
            className={cn(
              "mt-6 flex justify-end gap-2",
              // Three buttons do not fit in a phone's row
              question.actions.length > 1 ? "max-sm:flex-col" : "flex-wrap",
            )}
          >
            <button
              type="button"
              autoFocus
              onClick={close}
              className="h-9 rounded-md px-4 text-sm hover:bg-panel-sheet"
            >
              Cancelar
            </button>
            {question.actions.map((a) => (
              <button
                key={a.name}
                type="button"
                onClick={() => {
                  close();
                  a.run();
                }}
                className={cn(
                  "h-9 rounded-md px-4 text-sm font-medium",
                  a.danger
                    ? "border border-panel-error text-panel-error hover:bg-panel-sheet"
                    : "bg-panel-ink text-white",
                )}
              >
                {a.name}
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}

export function PromotionPanel() {
  const [server, setServer] = useState<PromotionState | null>(null);
  const [side, setSide] = useState<Side>(inProgress.side);
  const [sides, setSides] = useState<Record<Side, EditablePromotion | null>>({
    edicion: inProgress.edicion,
    publicada: inProgress.publicada,
  });
  const [failed, setFailed] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [sending, setSending] = useState<Operation | null>(null);
  /** The last attempt, to show its errors */
  const [attempt, setAttempt] = useState<PromotionAction | null>(null);
  /** The open element (one at a time), by its key */
  const [open, setOpen] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .promotion()
      .then((r) => {
        // On coming back to the tab: what was being edited stays; the rest is brought up to date
        const before = inProgress.server;
        const resolveSide = (e: Side) => {
          const l = inProgress[e];
          if (
            l &&
            before &&
            fingerprint(l) !== fingerprint(fromServer(before, e))
          )
            return l;
          inProgress.base[e] = r[e]?.en ?? null;
          return fromServer(r, e);
        };
        setSides({
          edicion: resolveSide("edicion"),
          publicada: resolveSide("publicada"),
        });
        setServer(r);
        inProgress.server = r;
      })
      .catch(() => setFailed("No se pudieron cargar los avisos."));
  }, []);
  useEffect(() => {
    inProgress.edicion = sides.edicion;
    inProgress.publicada = sides.publicada;
    inProgress.side = side;
  }, [sides, side]);

  const p = sides[side];
  // The preview in the canvas: the home page with the popup of the chosen environment
  useEffect(() => {
    setPromotionPreview({
      elements: (p?.elementos ?? []).map(toPreview),
      indicator: p?.indicador ?? "debajo",
      automatic: p?.automatico ?? true,
    });
  }, [p]);
  // On leaving the tab, the canvas goes back to the page being edited
  useEffect(() => () => setPromotionPreview(null), []);

  const withChanges = (e: Side) =>
    !!server &&
    !!sides[e] &&
    fingerprint(sides[e]) !== fingerprint(fromServer(server, e));
  const changes = withChanges(side);
  const anyChange = withChanges("edicion") || withChanges("publicada");
  // When closing the browser tab with changes, the browser asks
  useEffect(() => {
    if (!anyChange) return;
    const f = (ev: BeforeUnloadEvent) => ev.preventDefault();
    addEventListener("beforeunload", f);
    return () => removeEventListener("beforeunload", f);
  }, [anyChange]);

  const panel = (content: ReactNode) => (
    <SidePanel
      label="Avisos"
      closable={false}
      // On a phone, taller for the canvas: the preview needs the screen
      sheetHeight="max-h-[42dvh]"
      // In a column: the buttons go to the bottom even with little content
      className="flex flex-col lg:w-96 [&>*]:shrink-0"
    >
      {content}
    </SidePanel>
  );

  if (failed || !p || !server)
    return panel(
      <p
        className={cn(
          "text-sm",
          failed ? "text-panel-error" : "text-panel-gray",
        )}
      >
        {failed ?? "Cargando…"}
      </p>,
    );

  const inDraft = side === "edicion";
  const published = server.publicada;
  const onSite = !!published && current(published.promocion);
  /** Edición is already the same as what is published */
  const same =
    !!published && sameContent(sides.edicion!, fromServer(server, "publicada"));
  // Images the server still has go by their id; the others, with their data
  const known = new Set(Object.keys(server.imagenes));
  const submissionOf = (action: PromotionAction) =>
    toRequest(p, action !== "guardar", known);
  // Publishing asks for at least one element; saving does not
  const validate = (action: PromotionAction) =>
    promotionSubmission().safeParse(submissionOf(action));
  const last = attempt === null ? null : validate(attempt);
  const errors =
    !last || last.success
      ? []
      : last.error.issues.map((x) => ({
          ruta: x.path.join("."),
          mensaje: x.message,
        }));
  const errorOf = (path: string) =>
    errors.find((x) => x.ruta === path)?.mensaje;
  const withErrors = (n: number) =>
    errors.some((x) => x.ruta.startsWith(`elementos.${n}.`));

  const setSideContent = (e: Side, value: EditablePromotion) =>
    setSides((l) => ({ ...l, [e]: value }));
  /** What the server answered: replaces the given environments and those without unsaved changes */
  const receive = (r: PromotionState, replaced: Side[]) => {
    const taken = SIDES.map((s) => s.id).filter(
      (id) => replaced.includes(id) || !withChanges(id),
    );
    for (const id of taken) setSideContent(id, fromServer(r, id));
    setServer(r);
    rememberServer(r, taken);
  };
  /** Someone else changed what was going to be replaced (409): it is not overwritten without asking. */
  const askConflict = (c: Partial<Conflict>) => {
    const fetchLatest = async (keep: boolean) => {
      try {
        const r = await api.promotion();
        const changed = SIDES.map((x) => x.id).filter(
          (e) => (r[e]?.en ?? null) !== inProgress.base[e],
        );
        receive(r, keep ? [] : changed);
        // The following changes start from the new one: sending them replaces it
        if (keep)
          for (const e of changed) inProgress.base[e] = r[e]?.en ?? null;
        setOpen(null);
        setAttempt(null);
        setNotice(
          keep
            ? "Tus cambios siguen aquí. Si los mandas, reemplazan los de la otra persona."
            : "Se cargó lo que está en el servidor.",
        );
      } catch {
        setNotice("No se pudieron cargar los avisos. Inténtalo de nuevo.");
      }
    };
    setQuestion({
      title: "Los avisos cambiaron mientras los editabas",
      text: (
        <>
          <p>
            {c.por
              ? `Los cambió ${c.por}${c.en ? ` (${relativeTime(c.en)})` : ""}`
              : "Se cambiaron desde otra sesión"}
            . No se guardó nada de lo tuyo.
          </p>
          <p>
            Cargar lo nuevo descarta tus cambios. Si sigues con los tuyos, al
            mandarlos reemplazan los de la otra persona.
          </p>
        </>
      ),
      actions: [
        {
          name: "Cargar lo nuevo",
          danger: true,
          run: () => void fetchLatest(false),
        },
        {
          name: "Seguir con mis cambios",
          run: () => void fetchLatest(true),
        },
      ],
    });
  };
  const isConflict = (err: unknown): err is ApiError =>
    err instanceof ApiError && err.status === 409;
  const change = (f: (p: EditablePromotion) => EditablePromotion) => {
    setNotice(null);
    setSides((l) => ({ ...l, [side]: l[side] && f(l[side]) }));
  };
  const changeElement = (
    n: number,
    f: (e: EditableElement) => EditableElement,
  ) =>
    change((x) => ({
      ...x,
      elementos: x.elementos.map((e, j) => (j === n ? f(e) : e)),
    }));
  const move = (n: number, a: number) => {
    change((x) => {
      const l = [...x.elementos];
      const [e] = l.splice(n, 1);
      l.splice(a, 0, e);
      return { ...x, elementos: l };
    });
    setTimeout(() => openPromotionPreview(a));
  };
  /** Opens an element in the panel (closes the one that was open) and shows it in the preview */
  const toggleOpen = (key: string, n: number) => {
    setOpen((a) => (a === key ? null : key));
    openPromotionPreview(n);
  };
  /** Switches to an environment: its content, its preview and its buttons */
  const goTo = (e: Side, message: string | null = null) => {
    setSide(e);
    setOpen(null);
    setAttempt(null);
    setNotice(message);
    setTimeout(() => openPromotionPreview(0));
  };
  const free = MAX_ELEMENTS - p.elementos.length;

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return;
    const chosen = [...files].slice(0, free);
    const before = p.elementos.length;
    setProcessing(true);
    setNotice(
      files.length > free
        ? `Solo entran ${MAX_ELEMENTS} elementos: se agregaron las primeras ${free} imágenes.`
        : null,
    );
    const added: EditableImage[] = [];
    for (const a of chosen) {
      try {
        const list = await prepareImage(a);
        added.push({
          tipo: "imagen",
          key: crypto.randomUUID(),
          datos: list.data,
          formato: list.type,
          ancho: list.width,
          alto: list.height,
          bytes: list.bytes,
          alt: "",
        });
      } catch (err) {
        setNotice(`«${a.name}»: ${(err as Error).message}`);
      }
    }
    setProcessing(false);
    if (file.current) file.current.value = "";
    if (!added.length) return;
    change((x) => ({ ...x, elementos: [...x.elementos, ...added] }));
    setOpen(added[0].key);
    // The preview shows the first one added
    setTimeout(() => openPromotionPreview(before));
  };
  const addText = () => {
    const newNotice: EditableNotice = {
      tipo: "texto",
      key: crypto.randomUUID(),
      titulo: "",
      cuerpo: "",
    };
    const n = p.elementos.length;
    change((x) => ({ ...x, elementos: [...x.elementos, newNotice] }));
    setOpen(newNotice.key);
    setTimeout(() => openPromotionPreview(n));
  };

  /** There are fields to fix: says so and opens the first element with errors. */
  const review = (action: PromotionAction) => {
    setAttempt(action);
    const v = validate(action);
    if (v.success) return true;
    setNotice(
      `Hay campos por corregir antes de ${action === "guardar" ? "guardar" : "publicar"}.`,
    );
    const n = v.error.issues
      .map((x) => /^elementos\.(\d+)\./.exec(x.path.join("."))?.[1])
      .find((x) => x !== undefined);
    if (n !== undefined) setOpen(p.elementos[Number(n)].key);
    return false;
  };

  const send = async (action: PromotionAction) => {
    if (!review(action)) return;
    setSending(action);
    setNotice(null);
    try {
      const r = await api.sendPromotion(
        action,
        submissionOf(action),
        promotionStamp(inProgress.base),
      );
      // What was sent stays as it is on the server; the other side keeps what it has unsaved,
      // except the published one when it is replaced whole
      receive(
        r,
        action === "publicar"
          ? ["edicion", "publicada"]
          : [action === "guardar" ? "edicion" : "publicada"],
      );
      setOpen(null);
      setAttempt(null);
      const expired = r.publicada
        ? expiredOf(r.publicada.promocion.elementos)
        : 0;
      const message =
        action === "guardar"
          ? "Guardado. El sitio no cambió."
          : r.publicada && current(r.publicada.promocion)
            ? `Publicado: el sitio lo muestra en unos segundos.${expired ? ` Los vencidos (${expired}) no salen.` : ""}`
            : "Publicado, pero todos los elementos vencieron: no se muestran.";
      if (action === "publicar") goTo("publicada", message);
      else setNotice(message);
    } catch (err) {
      if (isConflict(err)) return askConflict(err.body);
      const verb = action === "guardar" ? "guardó" : "publicó";
      setNotice(
        err instanceof ApiError && err.body.errores?.length
          ? `No se ${verb}: ${err.body.errores.map((x) => x.mensaje).join(" · ")}`
          : `No se pudo ${action === "guardar" ? "guardar" : "publicar"}. Inténtalo de nuevo.`,
      );
    } finally {
      setSending(null);
    }
  };

  /** Publishing from Edición: if something is published, it is replaced (and there is no history): confirm. */
  const publish = () => {
    if (!review("publicar")) return;
    if (!published) return void send("publicar");
    const n = published.promocion.elementos.length;
    setQuestion({
      title: "¿Reemplazar lo publicado?",
      text: (
        <>
          <p>
            En el sitio hay {n === 1 ? "1 elemento" : `${n} elementos`}. Se
            reemplaza por lo de Edición y no se puede recuperar: los avisos no
            tienen historial.
          </p>
          {withChanges("publicada") && (
            <p>
              También se pierden los cambios sin publicar que hiciste en la
              pestaña Publicado.
            </p>
          )}
        </>
      ),
      actions: [{ name: "Reemplazar", run: () => void send("publicar") }],
    });
  };

  const remove = async (toDraft: boolean) => {
    setSending("quitar");
    setNotice(null);
    try {
      const r = await api.removePromotion(
        toDraft,
        promotionStamp(inProgress.base),
      );
      receive(r, toDraft ? ["publicada", "edicion"] : ["publicada"]);
      goTo(
        toDraft ? "edicion" : "publicada",
        toDraft
          ? "Quitado del sitio. Quedó aquí, en Edición."
          : "Quitado del sitio.",
      );
    } catch (err) {
      if (isConflict(err)) return askConflict(err.body);
      setNotice("No se pudo quitar del sitio. Inténtalo de nuevo.");
    } finally {
      setSending(null);
    }
  };
  /** Removing from the site: with nothing else in Edición, it stays there; if there is, ask what to do. */
  const askRemove = () => {
    const discarded = withChanges("publicada") && (
      <p>Los cambios sin publicar de esta pestaña se descartan.</p>
    );
    // Edición already has the same saved: there is nothing to move
    if (
      sameContent(
        fromServer(server, "edicion"),
        fromServer(server, "publicada"),
      )
    )
      return setQuestion({
        title: "¿Quitar del sitio?",
        text: (
          <>
            <p>Deja de mostrarse. En Edición queda una copia.</p>
            {discarded}
          </>
        ),
        actions: [
          {
            name: "Quitar del sitio",
            danger: true,
            run: () => void remove(false),
          },
        ],
      });
    if (
      !sides.edicion!.elementos.length &&
      !server.edicion?.promocion.elementos.length
    )
      return setQuestion({
        title: "¿Quitar del sitio?",
        text: (
          <>
            <p>
              Deja de mostrarse y pasa a Edición, por si lo quieres usar otra
              vez.
            </p>
            {discarded}
          </>
        ),
        actions: [
          {
            name: "Quitar del sitio",
            danger: true,
            run: () => void remove(true),
          },
        ],
      });
    setQuestion({
      title: "¿Quitar del sitio?",
      text: (
        <>
          <p>
            Deja de mostrarse. En Edición ya hay otros avisos, así que elige: si
            lo pasas a Edición, reemplaza los que tienes ahí; si no, se borra.
            Ninguna de las dos se puede deshacer.
          </p>
          {discarded}
        </>
      ),
      actions: [
        {
          name: "Pasar a Edición",
          danger: true,
          run: () => void remove(true),
        },
        {
          name: "Quitar y borrar",
          danger: true,
          run: () => void remove(false),
        },
      ],
    });
  };

  /** Copies the published one into Edición, unsaved: «Descartar cambios» goes back to what there was. */
  const bringPublished = () => {
    const copy = () => {
      setSideContent("edicion", fromServer(server, "publicada"));
      goTo(
        "edicion",
        "Copiado de lo publicado. El sitio no cambia hasta que publiques.",
      );
    };
    if (!withChanges("edicion")) return copy();
    setQuestion({
      title: "¿Traer lo publicado?",
      text: <p>Reemplaza los cambios sin guardar que tienes en Edición.</p>,
      actions: [{ name: "Traer lo publicado", run: copy }],
    });
  };

  const discard = () =>
    setQuestion({
      title: "¿Descartar cambios?",
      text: (
        <p>
          {inDraft
            ? "Edición vuelve a lo último que guardaste."
            : "Vuelve a lo que está en el sitio."}
        </p>
      ),
      actions: [
        {
          name: "Descartar cambios",
          danger: true,
          run: () => {
            inProgress.base[side] = server[side]?.en ?? null;
            setSideContent(side, fromServer(server, side));
            goTo(side, "Cambios descartados.");
          },
        },
      ],
    });

  const today = todayOnSite();
  const several = p.elementos.length > 1;
  const busy = !!sending || processing;
  const serverSide = server[side];
  const publishedEmpty = !inDraft && !published;

  return panel(
    <>
      {/* Pinned at the top of the panel, like the buttons below: the title and which environment I am in
          (what I prepare or what is on the site). On a phone they go in a row, to leave room for the content */}
      <div className="sticky -top-6 z-10 -mx-4 -mt-6 flex items-center gap-3 border-b border-panel-line bg-white px-4 pt-6 pb-3 lg:-top-4 lg:-mt-4 lg:block lg:pt-4">
        {/* The handle of the sheet (SidePanel), also when scrolling */}
        <span
          aria-hidden
          className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-panel-line lg:hidden"
        />
        <div className="flex items-center gap-1">
          <h2 className="text-base font-semibold">Avisos</h2>
          <Help
            over="Avisos"
            text="Se muestra una sola vez, hasta que el usuario lo cierre, y no sale en las páginas legales."
          />
        </div>
        <div
          role="group"
          aria-label="Entorno"
          className="flex flex-1 gap-1 rounded-sm bg-panel-sheet p-0.5 lg:mt-3 lg:flex-none"
        >
          {SIDES.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={side === id}
              // With something in progress it does not switch: the result belongs to the environment where it started
              disabled={busy}
              onClick={() => side !== id && goTo(id)}
              className={cn(
                "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[6px] text-sm",
                side === id
                  ? "bg-white font-medium shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                  : "text-panel-gray hover:text-panel-ink",
              )}
            >
              {name}
              {withChanges(id) && (
                <>
                  <span
                    aria-hidden
                    className="size-2 rounded-full bg-panel-highlight ring-1 ring-panel-ink/30"
                  />
                  <span className="sr-only">, con cambios</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-panel-gray">
        {inDraft
          ? "Prepara aquí tus avisos: el sitio no cambia hasta que publiques."
          : "Lo que está en el sitio. Aquí no se guarda: los cambios salen al publicarlos."}
      </p>

      {publishedEmpty ? (
        <div className="mt-5 rounded-md border border-dashed border-panel-line p-4 text-center">
          <p className="text-sm">No hay avisos publicados.</p>
          <button
            type="button"
            onClick={() => goTo("edicion")}
            className="mt-3 h-9 rounded-sm border border-panel-line px-4 text-sm font-medium hover:bg-panel-sheet"
          >
            Ir a Edición
          </button>
        </div>
      ) : (
        <>
          {!!p.elementos.length && (
            <button
              type="button"
              onClick={() => openPromotionPreview(0, true)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-panel-line px-3 py-1.5 text-sm font-medium hover:bg-panel-sheet"
            >
              <Eye aria-hidden className="size-4" />
              Ver como un visitante
            </button>
          )}

          {/* Carousel: only with more than one element */}
          {several && (
            <section aria-labelledby="avisos-carrusel" className="mt-5">
              <h3 id="avisos-carrusel" className="text-sm font-medium">
                Carrusel
              </h3>
              <div className="mt-2">
                <Segments
                  label="Flechas y puntos"
                  help="Con «Sobre el aviso», en cada imagen puedes elegir si van oscuros o claros, para que se vean sobre ella."
                  value={p.indicador}
                  change={(indicator) =>
                    change((x) => ({ ...x, indicador: indicator }))
                  }
                  options={[
                    { value: "debajo", name: "Debajo del aviso" },
                    { value: "flotante", name: "Sobre el aviso" },
                  ]}
                />
              </div>
              <div className="mt-3 flex items-center gap-1">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={p.automatico}
                    onChange={(ev) =>
                      change((x) => ({ ...x, automatico: ev.target.checked }))
                    }
                  />
                  Pasar solo, cada {SECONDS_PER_ELEMENT} segundos
                </label>
                <Help
                  over="Pasar solo"
                  text="Tiene botón de pausa y se detiene al pasar el mouse o al moverlo a mano. Con «reducir movimiento» activado en el dispositivo, no pasa solo."
                />
              </div>
            </section>
          )}

          {/* Elements */}
          <section aria-labelledby="avisos-elementos" className="mt-5">
            <h3 id="avisos-elementos" className="text-sm font-medium">
              Elementos ({p.elementos.length} de {MAX_ELEMENTS})
            </h3>
            {errorOf("elementos") && (
              <p role="alert" className="mt-1 text-xs text-panel-error">
                {errorOf("elementos")}
              </p>
            )}
            <ol className="mt-2 flex flex-col gap-2">
              {p.elementos.map((el, n) => (
                <Element
                  key={el.key}
                  element={el}
                  n={n}
                  total={p.elementos.length}
                  open={open === el.key}
                  withErrors={withErrors(n)}
                  // The tone only matters with the indicator over the image (and there is one only with more than one element)
                  withTone={several && p.indicador === "flotante"}
                  today={today}
                  error={(field) => errorOf(`elementos.${n}.${field}`)}
                  toggle={() => toggleOpen(el.key, n)}
                  change={(f) => changeElement(n, f)}
                  move={(a) => move(n, a)}
                  remove={() => {
                    change((x) => ({
                      ...x,
                      elementos: x.elementos.filter((_, j) => j !== n),
                    }));
                    if (open === el.key) setOpen(null);
                  }}
                />
              ))}
            </ol>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-panel-line px-2 py-2.5 text-sm font-medium hover:bg-panel-sheet",
                  (!free || processing) && "pointer-events-none opacity-50",
                )}
              >
                <ImagePlus aria-hidden className="size-4 shrink-0" />
                {processing ? "Preparando…" : "Agregar imagen"}
                <input
                  ref={file}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  disabled={!free || processing}
                  onChange={(ev) => void addImages(ev.target.files)}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={addText}
                disabled={!free || processing}
                className="flex items-center justify-center gap-2 rounded-md border border-dashed border-panel-line px-2 py-2.5 text-sm font-medium hover:bg-panel-sheet disabled:opacity-50"
              >
                <TextQuote aria-hidden className="size-4 shrink-0" />
                Agregar aviso escrito
              </button>
            </div>
            <p className="mt-1 text-xs text-panel-gray">
              {free
                ? `Imágenes: se reducen y se pasan a WebP al subirlas (recomendado: menos de ${formatBytes(RECOMMENDED_IMAGE_BYTES)}).`
                : `Ya hay ${MAX_ELEMENTS} elementos: quita uno para agregar otro.`}
            </p>
          </section>
        </>
      )}

      {/* Buttons: pinned to the bottom of the panel (the only scroll is the panel's); the space above
          separates them from the content when there is no room to spare */}
      <div aria-hidden className="h-5" />
      <div className="sticky -bottom-4 -mx-4 mt-auto -mb-4 border-t border-panel-line bg-white px-4 py-3">
        <div role="status" className="text-sm">
          <p className="font-medium">
            {inDraft
              ? changes
                ? "Cambios sin guardar"
                : !serverSide
                  ? "Edición vacía"
                  : same
                    ? "Igual a lo publicado"
                    : "Guardado, sin publicar"
              : !published
                ? "Sin avisos en el sitio"
                : changes
                  ? "Cambios sin publicar"
                  : onSite
                    ? "En el sitio"
                    : "Publicado, pero todos los elementos vencieron"}
          </p>
          {serverSide && (
            <p className="text-xs text-panel-gray">
              {`${inDraft ? "Guardado" : "Publicado"}: ${relativeTime(serverSide.en)}, por ${serverSide.por}`}
            </p>
          )}
          {notice && <p className="mt-1 text-xs">{notice}</p>}
        </div>
        {(changes || inDraft) && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {inDraft && (
              <button
                type="button"
                onClick={bringPublished}
                // Always in view; with nothing published, or if it is already the same, there is nothing to bring
                disabled={!published || same || busy}
                className={link}
              >
                <Copy aria-hidden className="size-3.5" />
                Traer lo publicado
              </button>
            )}
            {changes && (
              <button
                type="button"
                onClick={discard}
                disabled={busy}
                className={link}
              >
                <Undo2 aria-hidden className="size-3.5" />
                Descartar cambios
              </button>
            )}
          </div>
        )}
        {/* In a column; on a phone, in a row: the sheet is low and they would cover the options */}
        {inDraft ? (
          <div className={buttons}>
            <button
              type="button"
              onClick={publish}
              disabled={same || busy}
              className={primary}
            >
              {sending === "publicar" ? "Publicando…" : "Publicar"}
            </button>
            <button
              type="button"
              onClick={() => void send("guardar")}
              disabled={!changes || busy}
              className={secondary}
            >
              {sending === "guardar" ? "Guardando…" : "Guardar"}
            </button>
          </div>
        ) : (
          published && (
            <div className={buttons}>
              <button
                type="button"
                onClick={() => void send("corregir")}
                disabled={!changes || busy}
                className={primary}
              >
                {sending === "corregir" ? "Publicando…" : "Publicar cambios"}
              </button>
              <button
                type="button"
                onClick={askRemove}
                disabled={busy}
                className={cn(secondary, "text-panel-error")}
              >
                {sending === "quitar" ? "Quitando…" : "Quitar del sitio"}
              </button>
            </div>
          )
        )}
      </div>
      <Confirm question={question} close={() => setQuestion(null)} />
    </>,
  );
}

/** An element of the list: folded (its header) or open (its fields). */
function Element({
  element: el,
  n,
  total,
  open,
  withErrors,
  withTone,
  today,
  error,
  toggle,
  change,
  move,
  remove,
}: {
  element: EditableElement;
  n: number;
  total: number;
  open: boolean;
  withErrors: boolean;
  withTone: boolean;
  /** Today in the site's time zone (YYYY-MM-DD), to know whether its last day has passed */
  today: string;
  error: (field: string) => string | undefined;
  toggle: () => void;
  change: (f: (e: EditableElement) => EditableElement) => void;
  move: (a: number) => void;
  remove: () => void;
}) {
  const id = useId();
  const action =
    "grid size-8 place-items-center rounded-sm hover:bg-panel-sheet disabled:opacity-30";
  const name = nameOf(el, n);
  const summary =
    el.tipo === "imagen"
      ? `${el.ancho} × ${el.alto} · ${formatBytes(el.bytes)}`
      : el.titulo || "Sin título";
  const expired = !!el.hasta && el.hasta < today;
  return (
    <li
      className={cn(
        "rounded-md border",
        open ? "border-panel-ink/40" : "border-panel-line",
        withErrors && "border-panel-error",
      )}
    >
      {/* Its last day has passed: it does not show on the site, although it stays in the list */}
      {expired && (
        <p className="flex items-center gap-1.5 rounded-t-md bg-panel-highlight/15 px-3 py-1.5 text-xs font-medium">
          <CalendarX aria-hidden className="size-3.5 shrink-0" />
          Venció el {shortDay(el.hasta!)}: ya no se muestra
        </p>
      )}
      <div className="flex items-center gap-2 p-2">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-sm p-1 text-left hover:bg-panel-sheet"
        >
          {el.tipo === "imagen" ? (
            <img
              src={src(el)}
              alt=""
              className="h-12 w-9 shrink-0 rounded-sm bg-panel-sheet object-contain"
            />
          ) : (
            <span className="grid h-12 w-9 shrink-0 place-items-center rounded-sm bg-panel-sheet text-panel-gray">
              <TextQuote aria-hidden className="size-4" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{name}</span>
            <span className="block truncate text-xs text-panel-gray">
              {withErrors ? (
                <span className="text-panel-error">
                  Hay campos por corregir
                </span>
              ) : el.hasta && !expired ? (
                `Hasta el ${shortDay(el.hasta)} · ${summary}`
              ) : (
                summary
              )}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-panel-gray transition-transform",
              open && "rotate-180",
            )}
          />
        </button>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            aria-label={`Subir ${name}`}
            disabled={n === 0}
            onClick={() => move(n - 1)}
            className={action}
          >
            <ArrowUp aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-label={`Bajar ${name}`}
            disabled={n === total - 1}
            onClick={() => move(n + 1)}
            className={action}
          >
            <ArrowDown aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-label={`Quitar ${name}`}
            onClick={remove}
            className={cn(action, "text-panel-gray hover:text-panel-error")}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      {open && (
        <div id={id} className="border-t border-panel-line px-3 pt-3 pb-3">
          {el.tipo === "imagen" ? (
            <ImageFields
              image={el}
              withTone={withTone}
              error={error}
              change={(f) => change((x) => f(x as EditableImage))}
            />
          ) : (
            <TextFields
              text={el}
              error={error}
              change={(f) => change((x) => f(x as EditableNotice))}
            />
          )}
          <DateField
            until={el.hasta}
            today={today}
            error={error("hasta")}
            change={(until) => change((x) => ({ ...x, hasta: until }))}
          />
          <ButtonField
            button={el.boton}
            error={error}
            change={(button) => change((x) => ({ ...x, boton: button }))}
          />
        </div>
      )}
    </li>
  );
}

function FieldErrorMessage({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 text-xs text-panel-error">
      {message}
    </p>
  );
}

function ImageFields({
  image: i,
  withTone,
  error,
  change,
}: {
  image: EditableImage;
  withTone: boolean;
  error: (field: string) => string | undefined;
  change: (f: (i: EditableImage) => EditableImage) => void;
}) {
  const altId = useId();
  return (
    <>
      {i.bytes > RECOMMENDED_IMAGE_BYTES && (
        <p className="mb-2 text-xs">
          Pesa más de lo recomendado ({formatBytes(RECOMMENDED_IMAGE_BYTES)}):
          se ve igual, pero tarda más en celulares.
        </p>
      )}
      <label htmlFor={altId} className="block text-sm">
        Qué muestra la imagen
      </label>
      <textarea
        id={altId}
        rows={2}
        value={i.alt}
        placeholder="Por ejemplo: Inscripciones abiertas para el ciclo de verano, desde el 5 de enero."
        onChange={(ev) => change((x) => ({ ...x, alt: ev.target.value }))}
        aria-invalid={error("alt") ? true : undefined}
        className={cn(entry, "mt-1")}
      />
      <p className="mt-0.5 text-xs text-panel-gray">
        Para quien usa lector de pantalla: lo importante del flyer.
      </p>
      <FieldErrorMessage message={error("alt")} />
      {withTone && (
        <div className="mt-3">
          <Segments
            label="Flechas y puntos sobre esta imagen"
            value={i.tono ?? "oscuro"}
            change={(tone) => change((x) => ({ ...x, tono: tone }))}
            help="Oscuros para una imagen clara; claros para una oscura."
            options={[
              { value: "oscuro", name: "Oscuros" },
              { value: "claro", name: "Claros" },
            ]}
          />
        </div>
      )}
    </>
  );
}

function TextFields({
  text: t,
  error,
  change,
}: {
  text: EditableNotice;
  error: (field: string) => string | undefined;
  change: (f: (t: EditableNotice) => EditableNotice) => void;
}) {
  const ids = { eyebrow: useId(), title: useId(), body: useId() };
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor={ids.eyebrow} className="block text-sm">
          Antetítulo (opcional)
        </label>
        <input
          id={ids.eyebrow}
          value={t.antetitulo ?? ""}
          placeholder="Por ejemplo: AVISO"
          onChange={(ev) =>
            change((x) => ({ ...x, antetitulo: ev.target.value }))
          }
          aria-invalid={error("antetitulo") ? true : undefined}
          className={cn(entry, "mt-1")}
        />
        <FieldErrorMessage message={error("antetitulo")} />
      </div>
      <div>
        <label htmlFor={ids.title} className="block text-sm">
          Título
        </label>
        <input
          id={ids.title}
          value={t.titulo}
          onChange={(ev) => change((x) => ({ ...x, titulo: ev.target.value }))}
          aria-invalid={error("titulo") ? true : undefined}
          className={cn(entry, "mt-1")}
        />
        <FieldErrorMessage message={error("titulo")} />
      </div>
      <div>
        <label htmlFor={ids.body} className="block text-sm">
          Texto
        </label>
        <textarea
          id={ids.body}
          rows={5}
          value={t.cuerpo}
          onChange={(ev) => change((x) => ({ ...x, cuerpo: ev.target.value }))}
          aria-invalid={error("cuerpo") ? true : undefined}
          aria-describedby={`${ids.body}-ayuda`}
          className={cn(entry, "mt-1")}
        />
        <p id={`${ids.body}-ayuda`} className="mt-0.5 text-xs text-panel-gray">
          Como en las páginas legales: una línea en blanco separa párrafos y
          listas, y cada punto de una lista empieza con «- ». **texto** resalta
          y [texto](dirección) es un enlace. {"{telefono}"}, {"{correo}"} y{" "}
          {"{facebook}"} ponen la información compartida.
        </p>
        <FieldErrorMessage message={error("cuerpo")} />
      </div>
    </div>
  );
}

/** «5 dic.» from a YYYY-MM-DD date. */
const shortDay = (f: string) =>
  new Date(`${f}T12:00:00Z`).toLocaleDateString(config().locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** Last day the element shows (optional). */
function DateField({
  until,
  today,
  error,
  change,
}: {
  until?: string;
  today: string;
  error?: string;
  change: (value: string | undefined) => void;
}) {
  const id = useId();
  const expired = !!until && until < today;
  return (
    <div className="mt-3">
      <label htmlFor={id} className="block text-sm">
        Último día en el sitio (opcional)
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="date"
          min={today}
          value={until ?? ""}
          onChange={(ev) => change(ev.target.value || undefined)}
          aria-invalid={error ? true : undefined}
          className={cn(entry, "w-auto")}
        />
        {until && (
          <button
            type="button"
            onClick={() => change(undefined)}
            className="rounded px-1.5 text-xs text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
          >
            Sin fecha de fin
          </button>
        )}
      </div>
      <p
        className={cn(
          "mt-1 text-xs",
          expired ? "font-medium text-panel-ink" : "text-panel-gray",
        )}
      >
        {until
          ? expired
            ? "Ese día ya pasó: no se muestra. Pon otra fecha, quítala o quita el elemento."
            : `Deja de mostrarse al terminar ese día (hora de ${config().copy.timeZoneName}).`
          : "Sin fecha, se muestra mientras el aviso esté publicado."}
      </p>
      <FieldErrorMessage message={error} />
    </div>
  );
}

function ButtonField({
  button,
  error,
  change,
}: {
  button?: PromotionButton;
  error: (field: string) => string | undefined;
  change: (value: PromotionButton | undefined) => void;
}) {
  const textId = useId();
  return (
    <>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={!!button}
          onChange={(ev) =>
            change(
              ev.target.checked
                ? {
                    texto: "Consulta por WhatsApp",
                    destino: "whatsapp:general",
                  }
                : undefined,
            )
          }
        />
        Con botón
      </label>
      {button && (
        <div className="mt-2 flex flex-col gap-3 border-l-2 border-panel-line pl-3">
          <div>
            <label htmlFor={textId} className="block text-sm">
              Texto del botón
            </label>
            <input
              id={textId}
              value={button.texto}
              onChange={(ev) => change({ ...button, texto: ev.target.value })}
              aria-invalid={error("boton.texto") ? true : undefined}
              className={cn(entry, "mt-1")}
            />
            <FieldErrorMessage message={error("boton.texto")} />
          </div>
          <ActionControl
            value={button.destino}
            change={(destination) =>
              change({ ...button, destino: destination })
            }
            // Without «scroll to a section»: the notice shows over any page
            types={["pagina", "externo", "whatsapp", "contacto"]}
          />
          <FieldErrorMessage message={error("boton.destino")} />
        </div>
      )}
    </>
  );
}
