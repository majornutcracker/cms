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
import { useEffect, useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  Checkbox,
  CollapsibleItem,
  CollapsibleList,
  Dialog,
  EmptyState,
  FieldError,
  FileButton,
  IconButton,
  InfoTip,
  Segment,
  SegmentedControl,
  TextArea,
  TextField,
} from "@majornutcracker/design-system-react";
import {
  IconArrowBackUp,
  IconArrowDown,
  IconArrowUp,
  IconBlockquote,
  IconCopy,
  IconEye,
  IconPhotoPlus,
  IconTrash,
} from "@tabler/icons-react";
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
import { ActionControl } from "./ActionControl.tsx";
import { SidePanel } from "./SidePanel.tsx";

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

const buttons = "mt-2 grid grid-cols-2 gap-2 lg:grid-cols-1";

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
  return (
    <Dialog
      open={!!question}
      onClose={close}
      title={question?.title}
      bodyTone="primary"
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          {question?.actions.map((a) => (
            <Button
              key={a.name}
              variant={a.danger ? "danger" : "primary"}
              onClick={() => {
                close();
                a.run();
              }}
            >
              {a.name}
            </Button>
          ))}
        </>
      }
    >
      <div className="flex flex-col gap-2 text-sm">{question?.text}</div>
    </Dialog>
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

  const panel = (content: ReactNode, footer?: ReactNode) => (
    <SidePanel
      label="Avisos"
      // The title goes with the environment, pinned while the content scrolls
      hideLabel
      closable={false}
      // On a phone, lower than the others: the preview needs the screen
      sheetHeight="42dvh"
      width={384}
      footer={footer}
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

  const addImages = async (files: File[]) => {
    const chosen = files.slice(0, free);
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
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 flex items-center gap-3 border-b border-panel-line bg-(--mn-surface-raised) p-4 pb-3 lg:flex-col lg:items-stretch">
        <div className="flex items-center gap-1">
          <h2 className="text-base font-semibold">Avisos</h2>
          <InfoTip about="Avisos">
            Se muestra una sola vez, hasta que el usuario lo cierre, y no sale
            en las páginas legales.
          </InfoTip>
        </div>
        <SegmentedControl
          label="Entorno"
          hideLabel
          size="sm"
          block
          className="flex-1 lg:flex-none"
          value={side}
          // With something in progress it does not switch: the result belongs to the environment where it started
          disabled={busy}
          onValueChange={(v) => goTo(v as Side)}
        >
          {SIDES.map(({ id, name }) => (
            <Segment
              key={id}
              value={id}
              label={name}
              mark={withChanges(id) ? "Con cambios" : undefined}
            />
          ))}
        </SegmentedControl>
      </div>
      <p className="mt-3 text-xs text-panel-gray">
        {inDraft
          ? "Prepara aquí tus avisos: el sitio no cambia hasta que publiques."
          : "Lo que está en el sitio. Aquí no se guarda: los cambios salen al publicarlos."}
      </p>

      {publishedEmpty ? (
        <EmptyState
          size="sm"
          className="mt-5"
          titleAs="h3"
          title="No hay avisos publicados"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => goTo("edicion")}
            >
              Ir a Edición
            </Button>
          }
        />
      ) : (
        <>
          {!!p.elementos.length && (
            <Button
              variant="secondary"
              size="sm"
              block
              startIcon={<IconEye />}
              onClick={() => openPromotionPreview(0, true)}
              className="mt-3"
            >
              Ver como un visitante
            </Button>
          )}

          {/* Carousel: only with more than one element */}
          {several && (
            <section aria-labelledby="avisos-carrusel" className="mt-5">
              <h3 id="avisos-carrusel" className="text-sm font-medium">
                Carrusel
              </h3>
              <div className="mt-2">
                <SegmentedControl
                  size="sm"
                  block
                  label="Flechas y puntos"
                  info="Con «Sobre el aviso», en cada imagen puedes elegir si van oscuros o claros, para que se vean sobre ella."
                  value={p.indicador}
                  onValueChange={(v) =>
                    change((x) => ({
                      ...x,
                      indicador: v as EditablePromotion["indicador"],
                    }))
                  }
                >
                  <Segment value="debajo" label="Debajo del aviso" />
                  <Segment value="flotante" label="Sobre el aviso" />
                </SegmentedControl>
              </div>
              <div className="mt-3 flex items-center gap-1">
                <Checkbox
                  size="sm"
                  checked={p.automatico}
                  onChange={(ev) =>
                    change((x) => ({ ...x, automatico: ev.target.checked }))
                  }
                  label={`Pasar solo, cada ${SECONDS_PER_ELEMENT} segundos`}
                />
                <InfoTip about="Pasar solo">
                  Tiene botón de pausa y se detiene al pasar el mouse o al
                  moverlo a mano. Con «reducir movimiento» activado en el
                  dispositivo, no pasa solo.
                </InfoTip>
              </div>
            </section>
          )}

          {/* Elements */}
          <section aria-labelledby="avisos-elementos" className="mt-5">
            <h3 id="avisos-elementos" className="text-sm font-medium">
              Elementos ({p.elementos.length} de {MAX_ELEMENTS})
            </h3>
            <FieldError>{errorOf("elementos")}</FieldError>
            <CollapsibleList className="mt-2">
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
            </CollapsibleList>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <FileButton
                wrap
                accept="image/png,image/jpeg,image/webp"
                multiple
                loading={processing}
                disabled={!free}
                startIcon={<IconPhotoPlus />}
                onFiles={(files) => void addImages(files)}
              >
                {processing ? "Preparando…" : "Agregar imagen"}
              </FileButton>
              <Button
                variant="dashed"
                wrap
                onClick={addText}
                disabled={!free || processing}
                startIcon={<IconBlockquote />}
              >
                Agregar aviso escrito
              </Button>
            </div>
            <p className="mt-1 text-xs text-panel-gray">
              {free
                ? `Imágenes: se reducen y se pasan a WebP al subirlas (recomendado: menos de ${formatBytes(RECOMMENDED_IMAGE_BYTES)}).`
                : `Ya hay ${MAX_ELEMENTS} elementos: quita uno para agregar otro.`}
            </p>
          </section>
        </>
      )}

      <Confirm question={question} close={() => setQuestion(null)} />
    </>,
    // The buttons, always in view
    <>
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
        <div className="mt-1.5 -ml-3 flex flex-wrap gap-y-1">
          {inDraft && (
            <Button
              variant="ghost"
              size="sm"
              startIcon={<IconCopy />}
              onClick={bringPublished}
              // Always in view; with nothing published, or if it is already the same, there is nothing to bring
              disabled={!published || same || busy}
            >
              Traer lo publicado
            </Button>
          )}
          {changes && (
            <Button
              variant="ghost"
              size="sm"
              startIcon={<IconArrowBackUp />}
              onClick={discard}
              disabled={busy}
            >
              Descartar cambios
            </Button>
          )}
        </div>
      )}
      {/* In a column; on a phone, in a row: the sheet is low and they would cover the options */}
      {inDraft ? (
        <div className={buttons}>
          <Button
            variant="accent"
            loading={sending === "publicar"}
            onClick={publish}
            disabled={!sending && (same || busy)}
          >
            {sending === "publicar" ? "Publicando…" : "Publicar"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void send("guardar")}
            disabled={!changes || busy}
          >
            {sending === "guardar" ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      ) : (
        published && (
          <div className={buttons}>
            <Button
              onClick={() => void send("corregir")}
              disabled={!changes || busy}
            >
              {sending === "corregir" ? "Publicando…" : "Publicar cambios"}
            </Button>
            <Button variant="dangerOutline" onClick={askRemove} disabled={busy}>
              {sending === "quitar" ? "Quitando…" : "Quitar del sitio"}
            </Button>
          </div>
        )
      )}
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
  const name = nameOf(el, n);
  const summary =
    el.tipo === "imagen"
      ? `${el.ancho} × ${el.alto} · ${formatBytes(el.bytes)}`
      : el.titulo || "Sin título";
  // Its last day has passed: it does not show on the site, although it stays in the list
  const expired = !!el.hasta && el.hasta < today;
  return (
    <CollapsibleItem
      title={name}
      badge={expired && <Badge tone="warning">Venció</Badge>}
      summary={
        expired
          ? `El ${shortDay(el.hasta!)}: ya no se muestra`
          : el.hasta
            ? `Hasta el ${shortDay(el.hasta)} · ${summary}`
            : summary
      }
      error={withErrors && "Hay campos por corregir"}
      media={
        el.tipo === "imagen" ? <img src={src(el)} alt="" /> : <IconBlockquote />
      }
      open={open}
      onOpenChange={toggle}
      actions={
        <>
          <IconButton
            size="sm"
            label={`Subir ${name}`}
            disabled={n === 0}
            onClick={() => move(n - 1)}
          >
            <IconArrowUp />
          </IconButton>
          <IconButton
            size="sm"
            label={`Bajar ${name}`}
            disabled={n === total - 1}
            onClick={() => move(n + 1)}
          >
            <IconArrowDown />
          </IconButton>
          <IconButton size="sm" label={`Quitar ${name}`} onClick={remove}>
            <IconTrash />
          </IconButton>
        </>
      }
    >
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
    </CollapsibleItem>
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
  return (
    <>
      {i.bytes > RECOMMENDED_IMAGE_BYTES && (
        <p className="text-xs">
          Pesa más de lo recomendado ({formatBytes(RECOMMENDED_IMAGE_BYTES)}):
          se ve igual, pero tarda más en celulares.
        </p>
      )}
      <TextArea
        size="sm"
        rows={2}
        label="Qué muestra la imagen"
        help="Para quien usa lector de pantalla: lo importante del flyer."
        error={error("alt")}
        value={i.alt}
        placeholder="Por ejemplo: Inscripciones abiertas para el ciclo de verano, desde el 5 de enero."
        onChange={(ev) => change((x) => ({ ...x, alt: ev.target.value }))}
      />
      {withTone && (
        <SegmentedControl
          size="sm"
          block
          label="Flechas y puntos sobre esta imagen"
          info="Oscuros para una imagen clara; claros para una oscura."
          value={i.tono ?? "oscuro"}
          onValueChange={(v) =>
            change((x) => ({ ...x, tono: v as EditableImage["tono"] }))
          }
        >
          <Segment value="oscuro" label="Oscuros" />
          <Segment value="claro" label="Claros" />
        </SegmentedControl>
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
  return (
    <>
      <TextField
        size="sm"
        label="Antetítulo"
        optional
        error={error("antetitulo")}
        value={t.antetitulo ?? ""}
        placeholder="Por ejemplo: AVISO"
        onChange={(ev) =>
          change((x) => ({ ...x, antetitulo: ev.target.value }))
        }
      />
      <TextField
        size="sm"
        label="Título"
        error={error("titulo")}
        value={t.titulo}
        onChange={(ev) => change((x) => ({ ...x, titulo: ev.target.value }))}
      />
      <TextArea
        size="sm"
        rows={5}
        label="Texto"
        error={error("cuerpo")}
        help={
          <>
            Como en las páginas legales: una línea en blanco separa párrafos y
            listas, y cada punto de una lista empieza con «- ». **texto**
            resalta y [texto](dirección) es un enlace. {"{telefono}"},{" "}
            {"{correo}"} y {"{facebook}"} ponen la información compartida.
          </>
        }
        value={t.cuerpo}
        onChange={(ev) => change((x) => ({ ...x, cuerpo: ev.target.value }))}
      />
    </>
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
  const expired = !!until && until < today;
  return (
    <div>
      <TextField
        size="sm"
        type="date"
        label="Último día en el sitio"
        optional
        min={today}
        value={until ?? ""}
        onChange={(ev) => change(ev.target.value || undefined)}
        error={error}
        help={
          until
            ? expired
              ? "Ese día ya pasó: no se muestra. Pon otra fecha, quítala o quita el elemento."
              : `Deja de mostrarse al terminar ese día (hora de ${config().copy.timeZoneName}).`
            : "Sin fecha, se muestra mientras el aviso esté publicado."
        }
      />
      {until && (
        <Button
          variant="ghost"
          size="sm"
          flush="start"
          onClick={() => change(undefined)}
        >
          Sin fecha de fin
        </Button>
      )}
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
  return (
    <>
      <Checkbox
        size="sm"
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
        label="Con botón"
      />
      {button && (
        <div className="flex flex-col gap-3 border-l-2 border-panel-line pl-3">
          <TextField
            size="sm"
            label="Texto del botón"
            error={error("boton.texto")}
            value={button.texto}
            onChange={(ev) => change({ ...button, texto: ev.target.value })}
          />
          <ActionControl
            value={button.destino}
            change={(destination) =>
              change({ ...button, destino: destination })
            }
            // Without «scroll to a section»: the notice shows over any page
            types={["pagina", "externo", "whatsapp", "contacto"]}
          />
          <FieldError>{error("boton.destino")}</FieldError>
        </div>
      )}
    </>
  );
}
