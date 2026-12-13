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
  MAX_ELEMENTS as MAX_ELEMENTOS,
  RECOMMENDED_IMAGE_BYTES as BYTES_RECOMENDADOS,
  SECONDS_PER_ELEMENT as SEGUNDOS_POR_ELEMENTO,
  todayIn,
  type Promotion,
  type PromotionAction as AccionPromocion,
  type PromotionButton as BotonPromocion,
} from "../../schema/promotion.ts";
import { promotionStamp as selloAvisos } from "../../server/protocol.ts";
import { cn } from "../cn.ts";
import { config, type PreviewElement as ElementoVista } from "../config.ts";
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

type Entorno = "edicion" | "publicada";
const ENTORNOS: { id: Entorno; nombre: string }[] = [
  { id: "edicion", nombre: "Edición" },
  { id: "publicada", nombre: "Publicado" },
];

/**
 * What is edited without saving in each environment and which one was open, while the panel is open.
 * `servidor` is the last thing that arrived and `base`, the date of what started being edited in each
 * environment: if it is another one when sending, someone else changed it (promotionStamp).
 */
const enCurso: Record<Entorno, EditablePromotion | null> & {
  entorno: Entorno;
  servidor: PromotionState | null;
  base: Record<Entorno, string | null>;
} = {
  edicion: null,
  publicada: null,
  entorno: "edicion",
  servidor: null,
  base: { edicion: null, publicada: null },
};

/** What is being sent to the server */
type Operacion = AccionPromocion | "quitar";

/** Today in the site's time zone (YYYY-MM-DD) */
const hoyEnLima = () => todayIn(config().timeZone);
/** Does it show today? Published and with at least one current element. */
const vigente = (p: Promotion) => isCurrent(p, config().timeZone);
/** What the panel sends, with the site's destinations */
const envioPromocion = () => config().modules.promotion!.schemas.submission;

const src = (i: EditableImage) => `data:${i.formato};base64,${i.datos}`;

/** What the preview paints: with example texts while a notice is empty. */
const aVista = (e: EditableElement): ElementoVista =>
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
const vencidosDe = (l: { hasta?: string }[]) =>
  l.filter((e) => !!e.hasta && e.hasta < hoyEnLima()).length;

const nombreDe = (e: EditableElement, n: number) =>
  e.tipo === "imagen" ? `Imagen ${n + 1}` : `Aviso ${n + 1}`;

const entrada =
  "w-full rounded-md border border-panel-line bg-white px-2 py-1.5 text-sm text-panel-ink";
const enlace =
  "flex items-center gap-1 rounded text-xs text-panel-gray underline-offset-2 hover:text-panel-ink hover:underline disabled:opacity-40";

const botones = "mt-2 grid grid-cols-2 gap-2 lg:grid-cols-1";
const primario =
  "h-9 truncate rounded-sm bg-panel-ink px-3 text-sm font-medium text-white disabled:opacity-40";
const secundario =
  "h-9 truncate rounded-sm border border-panel-line px-3 text-sm font-medium hover:bg-panel-sheet disabled:opacity-40";

/** A question before something that cannot be undone. */
type Pregunta = {
  titulo: string;
  texto: ReactNode;
  acciones: { nombre: string; peligro?: boolean; hacer: () => void }[];
};

function Confirmar({
  pregunta,
  cerrar,
}: {
  pregunta: Pregunta | null;
  cerrar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (pregunta && !d?.open) d?.showModal();
    else if (!pregunta && d?.open) d.close();
  }, [pregunta]);
  return (
    <dialog
      ref={ref}
      // Esc. Without onClose: its event comes late, and would close a question opened right after
      onCancel={(ev) => {
        ev.preventDefault();
        cerrar();
      }}
      aria-labelledby={id}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg bg-white p-6 text-panel-ink backdrop:bg-panel-ink/40"
    >
      {pregunta && (
        <>
          <h2 id={id} className="text-lg font-semibold">
            {pregunta.titulo}
          </h2>
          <div className="mt-2 flex flex-col gap-2 text-sm text-panel-gray">
            {pregunta.texto}
          </div>
          <div
            className={cn(
              "mt-6 flex justify-end gap-2",
              // Three buttons do not fit in a phone's row
              pregunta.acciones.length > 1 ? "max-sm:flex-col" : "flex-wrap",
            )}
          >
            <button
              type="button"
              autoFocus
              onClick={cerrar}
              className="h-9 rounded-md px-4 text-sm hover:bg-panel-sheet"
            >
              Cancelar
            </button>
            {pregunta.acciones.map((a) => (
              <button
                key={a.nombre}
                type="button"
                onClick={() => {
                  cerrar();
                  a.hacer();
                }}
                className={cn(
                  "h-9 rounded-md px-4 text-sm font-medium",
                  a.peligro
                    ? "border border-panel-error text-panel-error hover:bg-panel-sheet"
                    : "bg-panel-ink text-white",
                )}
              >
                {a.nombre}
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  );
}

export function PromotionPanel() {
  const [servidor, setServidor] = useState<PromotionState | null>(null);
  const [entorno, setEntorno] = useState<Entorno>(enCurso.entorno);
  const [lados, setLados] = useState<Record<Entorno, EditablePromotion | null>>(
    {
      edicion: enCurso.edicion,
      publicada: enCurso.publicada,
    },
  );
  const [fallo, setFallo] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [enviando, setEnviando] = useState<Operacion | null>(null);
  /** The last attempt, to show its errors */
  const [intento, setIntento] = useState<AccionPromocion | null>(null);
  /** The open element (one at a time), by its key */
  const [abierto, setAbierto] = useState<string | null>(null);
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .promocion()
      .then((r) => {
        // On coming back to the tab: what was being edited stays; the rest is brought up to date
        const antes = enCurso.servidor;
        const lado = (e: Entorno) => {
          const l = enCurso[e];
          if (
            l &&
            antes &&
            fingerprint(l) !== fingerprint(fromServer(antes, e))
          )
            return l;
          enCurso.base[e] = r[e]?.en ?? null;
          return fromServer(r, e);
        };
        setLados({ edicion: lado("edicion"), publicada: lado("publicada") });
        setServidor(r);
        enCurso.servidor = r;
      })
      .catch(() => setFallo("No se pudieron cargar los avisos."));
  }, []);
  useEffect(() => {
    enCurso.edicion = lados.edicion;
    enCurso.publicada = lados.publicada;
    enCurso.entorno = entorno;
  }, [lados, entorno]);

  const p = lados[entorno];
  // The preview in the canvas: the home page with the popup of the chosen environment
  useEffect(() => {
    setPromotionPreview({
      elementos: (p?.elementos ?? []).map(aVista),
      indicador: p?.indicador ?? "debajo",
      automatico: p?.automatico ?? true,
    });
  }, [p]);
  // On leaving the tab, the canvas goes back to the page being edited
  useEffect(() => () => setPromotionPreview(null), []);

  const conCambios = (e: Entorno) =>
    !!servidor &&
    !!lados[e] &&
    fingerprint(lados[e]) !== fingerprint(fromServer(servidor, e));
  const cambios = conCambios(entorno);
  const algunCambio = conCambios("edicion") || conCambios("publicada");
  // When closing the browser tab with changes, the browser asks
  useEffect(() => {
    if (!algunCambio) return;
    const f = (ev: BeforeUnloadEvent) => ev.preventDefault();
    addEventListener("beforeunload", f);
    return () => removeEventListener("beforeunload", f);
  }, [algunCambio]);

  const panel = (contenido: ReactNode) => (
    <SidePanel
      etiqueta="Avisos"
      cerrable={false}
      // On a phone, taller for the canvas: the preview needs the screen
      altoHoja="max-h-[42dvh]"
      // In a column: the buttons go to the bottom even with little content
      className="flex flex-col lg:w-96 [&>*]:shrink-0"
    >
      {contenido}
    </SidePanel>
  );

  if (fallo || !p || !servidor)
    return panel(
      <p
        className={cn(
          "text-sm",
          fallo ? "text-panel-error" : "text-panel-gray",
        )}
      >
        {fallo ?? "Cargando…"}
      </p>,
    );

  const enEdicion = entorno === "edicion";
  const publicada = servidor.publicada;
  const enSitio = !!publicada && vigente(publicada.promocion);
  /** Edición is already the same as what is published */
  const igual =
    !!publicada &&
    sameContent(lados.edicion!, fromServer(servidor, "publicada"));
  // Images the server still has go by their id; the others, with their data
  const conocidas = new Set(Object.keys(servidor.imagenes));
  const envioDe = (accion: AccionPromocion) =>
    toRequest(p, accion !== "guardar", conocidas);
  // Publishing asks for at least one element; saving does not
  const validar = (accion: AccionPromocion) =>
    envioPromocion().safeParse(envioDe(accion));
  const ultimo = intento === null ? null : validar(intento);
  const errores =
    !ultimo || ultimo.success
      ? []
      : ultimo.error.issues.map((x) => ({
          ruta: x.path.join("."),
          mensaje: x.message,
        }));
  const errorDe = (ruta: string) =>
    errores.find((x) => x.ruta === ruta)?.mensaje;
  const conErrores = (n: number) =>
    errores.some((x) => x.ruta.startsWith(`elementos.${n}.`));

  const ponerLado = (e: Entorno, valor: EditablePromotion) =>
    setLados((l) => ({ ...l, [e]: valor }));
  /** What the server answered: replaces the given environments and those without unsaved changes */
  const recibir = (r: PromotionState, reemplazados: Entorno[]) => {
    for (const { id } of ENTORNOS)
      if (reemplazados.includes(id) || !conCambios(id)) {
        enCurso.base[id] = r[id]?.en ?? null;
        ponerLado(id, fromServer(r, id));
      }
    setServidor(r);
    enCurso.servidor = r;
  };
  /** Someone else changed what was going to be replaced (409): it is not overwritten without asking. */
  const preguntarConflicto = (c: Partial<Conflict>) => {
    const traerNuevo = async (conservar: boolean) => {
      try {
        const r = await api.promocion();
        const cambiados = ENTORNOS.map((x) => x.id).filter(
          (e) => (r[e]?.en ?? null) !== enCurso.base[e],
        );
        recibir(r, conservar ? [] : cambiados);
        // The following changes start from the new one: sending them replaces it
        if (conservar)
          for (const e of cambiados) enCurso.base[e] = r[e]?.en ?? null;
        setAbierto(null);
        setIntento(null);
        setAviso(
          conservar
            ? "Tus cambios siguen aquí. Si los mandas, reemplazan los de la otra persona."
            : "Se cargó lo que está en el servidor.",
        );
      } catch {
        setAviso("No se pudieron cargar los avisos. Inténtalo de nuevo.");
      }
    };
    setPregunta({
      titulo: "Los avisos cambiaron mientras los editabas",
      texto: (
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
      acciones: [
        {
          nombre: "Cargar lo nuevo",
          peligro: true,
          hacer: () => void traerNuevo(false),
        },
        {
          nombre: "Seguir con mis cambios",
          hacer: () => void traerNuevo(true),
        },
      ],
    });
  };
  const esConflicto = (err: unknown): err is ApiError =>
    err instanceof ApiError && err.status === 409;
  const cambiar = (f: (p: EditablePromotion) => EditablePromotion) => {
    setAviso(null);
    setLados((l) => ({ ...l, [entorno]: l[entorno] && f(l[entorno]) }));
  };
  const cambiarElemento = (
    n: number,
    f: (e: EditableElement) => EditableElement,
  ) =>
    cambiar((x) => ({
      ...x,
      elementos: x.elementos.map((e, j) => (j === n ? f(e) : e)),
    }));
  const mover = (n: number, a: number) => {
    cambiar((x) => {
      const l = [...x.elementos];
      const [e] = l.splice(n, 1);
      l.splice(a, 0, e);
      return { ...x, elementos: l };
    });
    setTimeout(() => openPromotionPreview(a));
  };
  /** Opens an element in the panel (closes the one that was open) and shows it in the preview */
  const abrir = (clave: string, n: number) => {
    setAbierto((a) => (a === clave ? null : clave));
    openPromotionPreview(n);
  };
  /** Switches to an environment: its content, its preview and its buttons */
  const irA = (e: Entorno, mensaje: string | null = null) => {
    setEntorno(e);
    setAbierto(null);
    setIntento(null);
    setAviso(mensaje);
    setTimeout(() => openPromotionPreview(0));
  };
  const libres = MAX_ELEMENTOS - p.elementos.length;

  const agregarImagenes = async (archivos: FileList | null) => {
    if (!archivos?.length) return;
    const elegidos = [...archivos].slice(0, libres);
    const antes = p.elementos.length;
    setProcesando(true);
    setAviso(
      archivos.length > libres
        ? `Solo entran ${MAX_ELEMENTOS} elementos: se agregaron las primeras ${libres} imágenes.`
        : null,
    );
    const nuevas: EditableImage[] = [];
    for (const a of elegidos) {
      try {
        const lista = await prepareImage(a);
        nuevas.push({
          tipo: "imagen",
          clave: crypto.randomUUID(),
          datos: lista.datos,
          formato: lista.tipo,
          ancho: lista.ancho,
          alto: lista.alto,
          bytes: lista.bytes,
          alt: "",
        });
      } catch (err) {
        setAviso(`«${a.name}»: ${(err as Error).message}`);
      }
    }
    setProcesando(false);
    if (archivo.current) archivo.current.value = "";
    if (!nuevas.length) return;
    cambiar((x) => ({ ...x, elementos: [...x.elementos, ...nuevas] }));
    setAbierto(nuevas[0].clave);
    // The preview shows the first one added
    setTimeout(() => openPromotionPreview(antes));
  };
  const agregarTexto = () => {
    const nuevo: EditableNotice = {
      tipo: "texto",
      clave: crypto.randomUUID(),
      titulo: "",
      cuerpo: "",
    };
    const n = p.elementos.length;
    cambiar((x) => ({ ...x, elementos: [...x.elementos, nuevo] }));
    setAbierto(nuevo.clave);
    setTimeout(() => openPromotionPreview(n));
  };

  /** There are fields to fix: says so and opens the first element with errors. */
  const revisar = (accion: AccionPromocion) => {
    setIntento(accion);
    const v = validar(accion);
    if (v.success) return true;
    setAviso(
      `Hay campos por corregir antes de ${accion === "guardar" ? "guardar" : "publicar"}.`,
    );
    const n = v.error.issues
      .map((x) => /^elementos\.(\d+)\./.exec(x.path.join("."))?.[1])
      .find((x) => x !== undefined);
    if (n !== undefined) setAbierto(p.elementos[Number(n)].clave);
    return false;
  };

  const enviar = async (accion: AccionPromocion) => {
    if (!revisar(accion)) return;
    setEnviando(accion);
    setAviso(null);
    try {
      const r = await api.enviarPromocion(
        accion,
        envioDe(accion),
        selloAvisos(enCurso.base),
      );
      // What was sent stays as it is on the server; the other side keeps what it has unsaved,
      // except the published one when it is replaced whole
      recibir(
        r,
        accion === "publicar"
          ? ["edicion", "publicada"]
          : [accion === "guardar" ? "edicion" : "publicada"],
      );
      setAbierto(null);
      setIntento(null);
      const vencidos = r.publicada
        ? vencidosDe(r.publicada.promocion.elementos)
        : 0;
      const mensaje =
        accion === "guardar"
          ? "Guardado. El sitio no cambió."
          : r.publicada && vigente(r.publicada.promocion)
            ? `Publicado: el sitio lo muestra en unos segundos.${vencidos ? ` Los vencidos (${vencidos}) no salen.` : ""}`
            : "Publicado, pero todos los elementos vencieron: no se muestran.";
      if (accion === "publicar") irA("publicada", mensaje);
      else setAviso(mensaje);
    } catch (err) {
      if (esConflicto(err)) return preguntarConflicto(err.cuerpo);
      const verbo = accion === "guardar" ? "guardó" : "publicó";
      setAviso(
        err instanceof ApiError && err.cuerpo.errores?.length
          ? `No se ${verbo}: ${err.cuerpo.errores.map((x) => x.mensaje).join(" · ")}`
          : `No se pudo ${accion === "guardar" ? "guardar" : "publicar"}. Inténtalo de nuevo.`,
      );
    } finally {
      setEnviando(null);
    }
  };

  /** Publishing from Edición: if something is published, it is replaced (and there is no history): confirm. */
  const publicar = () => {
    if (!revisar("publicar")) return;
    if (!publicada) return void enviar("publicar");
    const n = publicada.promocion.elementos.length;
    setPregunta({
      titulo: "¿Reemplazar lo publicado?",
      texto: (
        <>
          <p>
            En el sitio hay {n === 1 ? "1 elemento" : `${n} elementos`}. Se
            reemplaza por lo de Edición y no se puede recuperar: los avisos no
            tienen historial.
          </p>
          {conCambios("publicada") && (
            <p>
              También se pierden los cambios sin publicar que hiciste en la
              pestaña Publicado.
            </p>
          )}
        </>
      ),
      acciones: [
        { nombre: "Reemplazar", hacer: () => void enviar("publicar") },
      ],
    });
  };

  const quitar = async (pasar: boolean) => {
    setEnviando("quitar");
    setAviso(null);
    try {
      const r = await api.quitarPromocion(pasar, selloAvisos(enCurso.base));
      recibir(r, pasar ? ["publicada", "edicion"] : ["publicada"]);
      irA(
        pasar ? "edicion" : "publicada",
        pasar
          ? "Quitado del sitio. Quedó aquí, en Edición."
          : "Quitado del sitio.",
      );
    } catch (err) {
      if (esConflicto(err)) return preguntarConflicto(err.cuerpo);
      setAviso("No se pudo quitar del sitio. Inténtalo de nuevo.");
    } finally {
      setEnviando(null);
    }
  };
  /** Removing from the site: with nothing else in Edición, it stays there; if there is, ask what to do. */
  const preguntarQuitar = () => {
    const descartados = conCambios("publicada") && (
      <p>Los cambios sin publicar de esta pestaña se descartan.</p>
    );
    // Edición already has the same saved: there is nothing to move
    if (
      sameContent(
        fromServer(servidor, "edicion"),
        fromServer(servidor, "publicada"),
      )
    )
      return setPregunta({
        titulo: "¿Quitar del sitio?",
        texto: (
          <>
            <p>Deja de mostrarse. En Edición queda una copia.</p>
            {descartados}
          </>
        ),
        acciones: [
          {
            nombre: "Quitar del sitio",
            peligro: true,
            hacer: () => void quitar(false),
          },
        ],
      });
    if (
      !lados.edicion!.elementos.length &&
      !servidor.edicion?.promocion.elementos.length
    )
      return setPregunta({
        titulo: "¿Quitar del sitio?",
        texto: (
          <>
            <p>
              Deja de mostrarse y pasa a Edición, por si lo quieres usar otra
              vez.
            </p>
            {descartados}
          </>
        ),
        acciones: [
          {
            nombre: "Quitar del sitio",
            peligro: true,
            hacer: () => void quitar(true),
          },
        ],
      });
    setPregunta({
      titulo: "¿Quitar del sitio?",
      texto: (
        <>
          <p>
            Deja de mostrarse. En Edición ya hay otros avisos, así que elige: si
            lo pasas a Edición, reemplaza los que tienes ahí; si no, se borra.
            Ninguna de las dos se puede deshacer.
          </p>
          {descartados}
        </>
      ),
      acciones: [
        {
          nombre: "Pasar a Edición",
          peligro: true,
          hacer: () => void quitar(true),
        },
        {
          nombre: "Quitar y borrar",
          peligro: true,
          hacer: () => void quitar(false),
        },
      ],
    });
  };

  /** Copies the published one into Edición, unsaved: «Descartar cambios» goes back to what there was. */
  const traer = () => {
    const copiar = () => {
      ponerLado("edicion", fromServer(servidor, "publicada"));
      irA(
        "edicion",
        "Copiado de lo publicado. El sitio no cambia hasta que publiques.",
      );
    };
    if (!conCambios("edicion")) return copiar();
    setPregunta({
      titulo: "¿Traer lo publicado?",
      texto: <p>Reemplaza los cambios sin guardar que tienes en Edición.</p>,
      acciones: [{ nombre: "Traer lo publicado", hacer: copiar }],
    });
  };

  const descartar = () =>
    setPregunta({
      titulo: "¿Descartar cambios?",
      texto: (
        <p>
          {enEdicion
            ? "Edición vuelve a lo último que guardaste."
            : "Vuelve a lo que está en el sitio."}
        </p>
      ),
      acciones: [
        {
          nombre: "Descartar cambios",
          peligro: true,
          hacer: () => {
            enCurso.base[entorno] = servidor[entorno]?.en ?? null;
            ponerLado(entorno, fromServer(servidor, entorno));
            irA(entorno, "Cambios descartados.");
          },
        },
      ],
    });

  const hoy = hoyEnLima();
  const varios = p.elementos.length > 1;
  const ocupado = !!enviando || procesando;
  const lado = servidor[entorno];
  const vacioPublicado = !enEdicion && !publicada;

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
            sobre="Avisos"
            texto="Se muestra una sola vez, hasta que el usuario lo cierre, y no sale en las páginas legales."
          />
        </div>
        <div
          role="group"
          aria-label="Entorno"
          className="flex flex-1 gap-1 rounded-sm bg-panel-sheet p-0.5 lg:mt-3 lg:flex-none"
        >
          {ENTORNOS.map(({ id, nombre }) => (
            <button
              key={id}
              type="button"
              aria-pressed={entorno === id}
              // With something in progress it does not switch: the result belongs to the environment where it started
              disabled={ocupado}
              onClick={() => entorno !== id && irA(id)}
              className={cn(
                "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[6px] text-sm",
                entorno === id
                  ? "bg-white font-medium shadow-[0_1px_2px_rgb(28_36_48/0.12)]"
                  : "text-panel-gray hover:text-panel-ink",
              )}
            >
              {nombre}
              {conCambios(id) && (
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
        {enEdicion
          ? "Prepara aquí tus avisos: el sitio no cambia hasta que publiques."
          : "Lo que está en el sitio. Aquí no se guarda: los cambios salen al publicarlos."}
      </p>

      {vacioPublicado ? (
        <div className="mt-5 rounded-md border border-dashed border-panel-line p-4 text-center">
          <p className="text-sm">No hay avisos publicados.</p>
          <button
            type="button"
            onClick={() => irA("edicion")}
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
          {varios && (
            <section aria-labelledby="avisos-carrusel" className="mt-5">
              <h3 id="avisos-carrusel" className="text-sm font-medium">
                Carrusel
              </h3>
              <div className="mt-2">
                <Segments
                  etiqueta="Flechas y puntos"
                  ayuda="Con «Sobre el aviso», en cada imagen puedes elegir si van oscuros o claros, para que se vean sobre ella."
                  valor={p.indicador}
                  cambiar={(indicador) => cambiar((x) => ({ ...x, indicador }))}
                  opciones={[
                    { valor: "debajo", nombre: "Debajo del aviso" },
                    { valor: "flotante", nombre: "Sobre el aviso" },
                  ]}
                />
              </div>
              <div className="mt-3 flex items-center gap-1">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={p.automatico}
                    onChange={(ev) =>
                      cambiar((x) => ({ ...x, automatico: ev.target.checked }))
                    }
                  />
                  Pasar solo, cada {SEGUNDOS_POR_ELEMENTO} segundos
                </label>
                <Help
                  sobre="Pasar solo"
                  texto="Tiene botón de pausa y se detiene al pasar el mouse o al moverlo a mano. Con «reducir movimiento» activado en el dispositivo, no pasa solo."
                />
              </div>
            </section>
          )}

          {/* Elements */}
          <section aria-labelledby="avisos-elementos" className="mt-5">
            <h3 id="avisos-elementos" className="text-sm font-medium">
              Elementos ({p.elementos.length} de {MAX_ELEMENTOS})
            </h3>
            {errorDe("elementos") && (
              <p role="alert" className="mt-1 text-xs text-panel-error">
                {errorDe("elementos")}
              </p>
            )}
            <ol className="mt-2 flex flex-col gap-2">
              {p.elementos.map((el, n) => (
                <Elemento
                  key={el.clave}
                  elemento={el}
                  n={n}
                  total={p.elementos.length}
                  abierto={abierto === el.clave}
                  conErrores={conErrores(n)}
                  // The tone only matters with the indicator over the image (and there is one only with more than one element)
                  conTono={varios && p.indicador === "flotante"}
                  hoy={hoy}
                  error={(campo) => errorDe(`elementos.${n}.${campo}`)}
                  abrir={() => abrir(el.clave, n)}
                  cambiar={(f) => cambiarElemento(n, f)}
                  mover={(a) => mover(n, a)}
                  quitar={() => {
                    cambiar((x) => ({
                      ...x,
                      elementos: x.elementos.filter((_, j) => j !== n),
                    }));
                    if (abierto === el.clave) setAbierto(null);
                  }}
                />
              ))}
            </ol>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label
                className={cn(
                  "flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-panel-line px-2 py-2.5 text-sm font-medium hover:bg-panel-sheet",
                  (!libres || procesando) && "pointer-events-none opacity-50",
                )}
              >
                <ImagePlus aria-hidden className="size-4 shrink-0" />
                {procesando ? "Preparando…" : "Agregar imagen"}
                <input
                  ref={archivo}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  disabled={!libres || procesando}
                  onChange={(ev) => void agregarImagenes(ev.target.files)}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={agregarTexto}
                disabled={!libres || procesando}
                className="flex items-center justify-center gap-2 rounded-md border border-dashed border-panel-line px-2 py-2.5 text-sm font-medium hover:bg-panel-sheet disabled:opacity-50"
              >
                <TextQuote aria-hidden className="size-4 shrink-0" />
                Agregar aviso escrito
              </button>
            </div>
            <p className="mt-1 text-xs text-panel-gray">
              {libres
                ? `Imágenes: se reducen y se pasan a WebP al subirlas (recomendado: menos de ${formatBytes(BYTES_RECOMENDADOS)}).`
                : `Ya hay ${MAX_ELEMENTOS} elementos: quita uno para agregar otro.`}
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
            {enEdicion
              ? cambios
                ? "Cambios sin guardar"
                : !lado
                  ? "Edición vacía"
                  : igual
                    ? "Igual a lo publicado"
                    : "Guardado, sin publicar"
              : !publicada
                ? "Sin avisos en el sitio"
                : cambios
                  ? "Cambios sin publicar"
                  : enSitio
                    ? "En el sitio"
                    : "Publicado, pero todos los elementos vencieron"}
          </p>
          {lado && (
            <p className="text-xs text-panel-gray">
              {`${enEdicion ? "Guardado" : "Publicado"}: ${relativeTime(lado.en)}, por ${lado.por}`}
            </p>
          )}
          {aviso && <p className="mt-1 text-xs">{aviso}</p>}
        </div>
        {(cambios || enEdicion) && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {enEdicion && (
              <button
                type="button"
                onClick={traer}
                // Always in view; with nothing published, or if it is already the same, there is nothing to bring
                disabled={!publicada || igual || ocupado}
                className={enlace}
              >
                <Copy aria-hidden className="size-3.5" />
                Traer lo publicado
              </button>
            )}
            {cambios && (
              <button
                type="button"
                onClick={descartar}
                disabled={ocupado}
                className={enlace}
              >
                <Undo2 aria-hidden className="size-3.5" />
                Descartar cambios
              </button>
            )}
          </div>
        )}
        {/* In a column; on a phone, in a row: the sheet is low and they would cover the options */}
        {enEdicion ? (
          <div className={botones}>
            <button
              type="button"
              onClick={publicar}
              disabled={igual || ocupado}
              className={primario}
            >
              {enviando === "publicar" ? "Publicando…" : "Publicar"}
            </button>
            <button
              type="button"
              onClick={() => void enviar("guardar")}
              disabled={!cambios || ocupado}
              className={secundario}
            >
              {enviando === "guardar" ? "Guardando…" : "Guardar"}
            </button>
          </div>
        ) : (
          publicada && (
            <div className={botones}>
              <button
                type="button"
                onClick={() => void enviar("corregir")}
                disabled={!cambios || ocupado}
                className={primario}
              >
                {enviando === "corregir" ? "Publicando…" : "Publicar cambios"}
              </button>
              <button
                type="button"
                onClick={preguntarQuitar}
                disabled={ocupado}
                className={cn(secundario, "text-panel-error")}
              >
                {enviando === "quitar" ? "Quitando…" : "Quitar del sitio"}
              </button>
            </div>
          )
        )}
      </div>
      <Confirmar pregunta={pregunta} cerrar={() => setPregunta(null)} />
    </>,
  );
}

/** An element of the list: folded (its header) or open (its fields). */
function Elemento({
  elemento: el,
  n,
  total,
  abierto,
  conErrores,
  conTono,
  hoy,
  error,
  abrir,
  cambiar,
  mover,
  quitar,
}: {
  elemento: EditableElement;
  n: number;
  total: number;
  abierto: boolean;
  conErrores: boolean;
  conTono: boolean;
  /** Today in the site's time zone (YYYY-MM-DD), to know whether its last day has passed */
  hoy: string;
  error: (campo: string) => string | undefined;
  abrir: () => void;
  cambiar: (f: (e: EditableElement) => EditableElement) => void;
  mover: (a: number) => void;
  quitar: () => void;
}) {
  const id = useId();
  const accion =
    "grid size-8 place-items-center rounded-sm hover:bg-panel-sheet disabled:opacity-30";
  const nombre = nombreDe(el, n);
  const resumen =
    el.tipo === "imagen"
      ? `${el.ancho} × ${el.alto} · ${formatBytes(el.bytes)}`
      : el.titulo || "Sin título";
  const vencido = !!el.hasta && el.hasta < hoy;
  return (
    <li
      className={cn(
        "rounded-md border",
        abierto ? "border-panel-ink/40" : "border-panel-line",
        conErrores && "border-panel-error",
      )}
    >
      {/* Its last day has passed: it does not show on the site, although it stays in the list */}
      {vencido && (
        <p className="flex items-center gap-1.5 rounded-t-md bg-panel-highlight/15 px-3 py-1.5 text-xs font-medium">
          <CalendarX aria-hidden className="size-3.5 shrink-0" />
          Venció el {diaCorto(el.hasta!)}: ya no se muestra
        </p>
      )}
      <div className="flex items-center gap-2 p-2">
        <button
          type="button"
          onClick={abrir}
          aria-expanded={abierto}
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
            <span className="block text-sm font-medium">{nombre}</span>
            <span className="block truncate text-xs text-panel-gray">
              {conErrores ? (
                <span className="text-panel-error">
                  Hay campos por corregir
                </span>
              ) : el.hasta && !vencido ? (
                `Hasta el ${diaCorto(el.hasta)} · ${resumen}`
              ) : (
                resumen
              )}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-panel-gray transition-transform",
              abierto && "rotate-180",
            )}
          />
        </button>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            aria-label={`Subir ${nombre}`}
            disabled={n === 0}
            onClick={() => mover(n - 1)}
            className={accion}
          >
            <ArrowUp aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-label={`Bajar ${nombre}`}
            disabled={n === total - 1}
            onClick={() => mover(n + 1)}
            className={accion}
          >
            <ArrowDown aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-label={`Quitar ${nombre}`}
            onClick={quitar}
            className={cn(accion, "text-panel-gray hover:text-panel-error")}
          >
            <Trash2 aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      {abierto && (
        <div id={id} className="border-t border-panel-line px-3 pt-3 pb-3">
          {el.tipo === "imagen" ? (
            <CamposImagen
              imagen={el}
              conTono={conTono}
              error={error}
              cambiar={(f) => cambiar((x) => f(x as EditableImage))}
            />
          ) : (
            <CamposTexto
              texto={el}
              error={error}
              cambiar={(f) => cambiar((x) => f(x as EditableNotice))}
            />
          )}
          <CampoFecha
            hasta={el.hasta}
            hoy={hoy}
            error={error("hasta")}
            cambiar={(hasta) => cambiar((x) => ({ ...x, hasta }))}
          />
          <CampoBoton
            boton={el.boton}
            error={error}
            cambiar={(boton) => cambiar((x) => ({ ...x, boton }))}
          />
        </div>
      )}
    </li>
  );
}

function ErrorCampo({ mensaje }: { mensaje?: string }) {
  if (!mensaje) return null;
  return (
    <p role="alert" className="mt-1 text-xs text-panel-error">
      {mensaje}
    </p>
  );
}

function CamposImagen({
  imagen: i,
  conTono,
  error,
  cambiar,
}: {
  imagen: EditableImage;
  conTono: boolean;
  error: (campo: string) => string | undefined;
  cambiar: (f: (i: EditableImage) => EditableImage) => void;
}) {
  const idAlt = useId();
  return (
    <>
      {i.bytes > BYTES_RECOMENDADOS && (
        <p className="mb-2 text-xs">
          Pesa más de lo recomendado ({formatBytes(BYTES_RECOMENDADOS)}): se ve
          igual, pero tarda más en celulares.
        </p>
      )}
      <label htmlFor={idAlt} className="block text-sm">
        Qué muestra la imagen
      </label>
      <textarea
        id={idAlt}
        rows={2}
        value={i.alt}
        placeholder="Por ejemplo: Inscripciones abiertas para el ciclo de verano, desde el 5 de enero."
        onChange={(ev) => cambiar((x) => ({ ...x, alt: ev.target.value }))}
        aria-invalid={error("alt") ? true : undefined}
        className={cn(entrada, "mt-1")}
      />
      <p className="mt-0.5 text-xs text-panel-gray">
        Para quien usa lector de pantalla: lo importante del flyer.
      </p>
      <ErrorCampo mensaje={error("alt")} />
      {conTono && (
        <div className="mt-3">
          <Segments
            etiqueta="Flechas y puntos sobre esta imagen"
            valor={i.tono ?? "oscuro"}
            cambiar={(tono) => cambiar((x) => ({ ...x, tono }))}
            ayuda="Oscuros para una imagen clara; claros para una oscura."
            opciones={[
              { valor: "oscuro", nombre: "Oscuros" },
              { valor: "claro", nombre: "Claros" },
            ]}
          />
        </div>
      )}
    </>
  );
}

function CamposTexto({
  texto: t,
  error,
  cambiar,
}: {
  texto: EditableNotice;
  error: (campo: string) => string | undefined;
  cambiar: (f: (t: EditableNotice) => EditableNotice) => void;
}) {
  const ids = { ante: useId(), titulo: useId(), cuerpo: useId() };
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor={ids.ante} className="block text-sm">
          Antetítulo (opcional)
        </label>
        <input
          id={ids.ante}
          value={t.antetitulo ?? ""}
          placeholder="Por ejemplo: AVISO"
          onChange={(ev) =>
            cambiar((x) => ({ ...x, antetitulo: ev.target.value }))
          }
          aria-invalid={error("antetitulo") ? true : undefined}
          className={cn(entrada, "mt-1")}
        />
        <ErrorCampo mensaje={error("antetitulo")} />
      </div>
      <div>
        <label htmlFor={ids.titulo} className="block text-sm">
          Título
        </label>
        <input
          id={ids.titulo}
          value={t.titulo}
          onChange={(ev) => cambiar((x) => ({ ...x, titulo: ev.target.value }))}
          aria-invalid={error("titulo") ? true : undefined}
          className={cn(entrada, "mt-1")}
        />
        <ErrorCampo mensaje={error("titulo")} />
      </div>
      <div>
        <label htmlFor={ids.cuerpo} className="block text-sm">
          Texto
        </label>
        <textarea
          id={ids.cuerpo}
          rows={5}
          value={t.cuerpo}
          onChange={(ev) => cambiar((x) => ({ ...x, cuerpo: ev.target.value }))}
          aria-invalid={error("cuerpo") ? true : undefined}
          aria-describedby={`${ids.cuerpo}-ayuda`}
          className={cn(entrada, "mt-1")}
        />
        <p
          id={`${ids.cuerpo}-ayuda`}
          className="mt-0.5 text-xs text-panel-gray"
        >
          Como en las páginas legales: una línea en blanco separa párrafos y
          listas, y cada punto de una lista empieza con «- ». **texto** resalta
          y [texto](dirección) es un enlace. {"{telefono}"}, {"{correo}"} y{" "}
          {"{facebook}"} ponen la información compartida.
        </p>
        <ErrorCampo mensaje={error("cuerpo")} />
      </div>
    </div>
  );
}

/** «5 dic.» from a YYYY-MM-DD date. */
const diaCorto = (f: string) =>
  new Date(`${f}T12:00:00Z`).toLocaleDateString(config().locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** Last day the element shows (optional). */
function CampoFecha({
  hasta,
  hoy,
  error,
  cambiar,
}: {
  hasta?: string;
  hoy: string;
  error?: string;
  cambiar: (hasta: string | undefined) => void;
}) {
  const id = useId();
  const vencido = !!hasta && hasta < hoy;
  return (
    <div className="mt-3">
      <label htmlFor={id} className="block text-sm">
        Último día en el sitio (opcional)
      </label>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="date"
          min={hoy}
          value={hasta ?? ""}
          onChange={(ev) => cambiar(ev.target.value || undefined)}
          aria-invalid={error ? true : undefined}
          className={cn(entrada, "w-auto")}
        />
        {hasta && (
          <button
            type="button"
            onClick={() => cambiar(undefined)}
            className="rounded px-1.5 text-xs text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
          >
            Sin fecha de fin
          </button>
        )}
      </div>
      <p
        className={cn(
          "mt-1 text-xs",
          vencido ? "font-medium text-panel-ink" : "text-panel-gray",
        )}
      >
        {hasta
          ? vencido
            ? "Ese día ya pasó: no se muestra. Pon otra fecha, quítala o quita el elemento."
            : `Deja de mostrarse al terminar ese día (hora de ${config().copy.timeZoneName}).`
          : "Sin fecha, se muestra mientras el aviso esté publicado."}
      </p>
      <ErrorCampo mensaje={error} />
    </div>
  );
}

function CampoBoton({
  boton,
  error,
  cambiar,
}: {
  boton?: BotonPromocion;
  error: (campo: string) => string | undefined;
  cambiar: (boton: BotonPromocion | undefined) => void;
}) {
  const idTexto = useId();
  return (
    <>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={!!boton}
          onChange={(ev) =>
            cambiar(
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
      {boton && (
        <div className="mt-2 flex flex-col gap-3 border-l-2 border-panel-line pl-3">
          <div>
            <label htmlFor={idTexto} className="block text-sm">
              Texto del botón
            </label>
            <input
              id={idTexto}
              value={boton.texto}
              onChange={(ev) => cambiar({ ...boton, texto: ev.target.value })}
              aria-invalid={error("boton.texto") ? true : undefined}
              className={cn(entrada, "mt-1")}
            />
            <ErrorCampo mensaje={error("boton.texto")} />
          </div>
          <ActionControl
            valor={boton.destino}
            cambiar={(destino) => cambiar({ ...boton, destino })}
            // Without «scroll to a section»: the notice shows over any page
            tipos={["pagina", "externo", "whatsapp", "contacto"]}
          />
          <ErrorCampo mensaje={error("boton.destino")} />
        </div>
      )}
    </>
  );
}
