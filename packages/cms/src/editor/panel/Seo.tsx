/**
 * The SEO tab: each page shows as a Google result (title, address and description) and as the card
 * that appears when sharing it on WhatsApp or Facebook. The texts are typed on the same card, with
 * their counter. Publishing the SEO deploys the site again (1 or 2 minutes).
 *
 * Since a title that already ranks can drop in Google if changed, the tab explains at the top what
 * impact it has and when changing it does pay off, and warns on every page whose title changed.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, Lightbulb, TriangleAlert } from "lucide-react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import { useEditor } from "../store.ts";

/** Colors of Google and of WhatsApp's cards: only so the preview looks alike. */
const G = {
  titulo: "text-[#1a0dab]",
  texto: "text-[#4d5156]",
  sitio: "text-[#202124]",
};

/** The SEO document: the site's address, the 404's title and each route's (data contract). */
type DocSeo = {
  sitio: { url: string };
  noEncontrada: { titulo: string };
  paginas: {
    ruta: string;
    /** Name in the breadcrumbs (inner pages) */
    nombre?: string;
    titulo: string;
    descripcion: string;
  }[];
};

/** The SEO module of the configuration (the tab only shows if the site uses it). */
const SEO = () => config().modules.seo!;

const nombrePagina = (ruta: string) =>
  config().documents.find(
    (d) => d.route === ruta && (d.kind === "pagina" || d.kind === "legal"),
  )?.name ?? ruta;

/** Text typed on the card: no borders until hovered or typed in. */
function Editable({
  ruta,
  valor,
  max,
  className,
  multilinea,
  etiqueta,
  marcador,
}: {
  ruta: string;
  valor: string;
  max: number;
  className: string;
  multilinea?: boolean;
  etiqueta: string;
  marcador?: string;
}) {
  const e = useEditor();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const error = e.errores.seo
    ?.filter((x) => x.ruta === ruta)
    .map((x) => x.mensaje)
    .join(" · ");
  // The text area grows with what is typed, like Google's text
  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [valor]);
  const n = valor.length;
  return (
    <div className="group relative">
      <label htmlFor={id} className="sr-only">
        {etiqueta}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={1}
        value={valor}
        placeholder={marcador}
        aria-invalid={error ? true : undefined}
        onChange={(ev) =>
          window.editor!.fijar(
            SEO().docId,
            ruta,
            multilinea ? ev.target.value : ev.target.value.replace(/\n/g, " "),
          )
        }
        className={cn(
          "block w-full resize-none overflow-hidden rounded-sm bg-transparent outline-none",
          "hover:bg-panel-sheet/60 focus:bg-panel-highlight/15 focus:ring-2 focus:ring-panel-highlight",
          error &&
            "underline decoration-panel-error decoration-wavy underline-offset-4",
          className,
        )}
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute -bottom-5 right-0 rounded px-1.5 text-[11px] font-medium opacity-0 group-focus-within:opacity-100",
          n > max
            ? "bg-panel-error text-white"
            : n > max * 0.9
              ? "bg-panel-highlight text-panel-ink"
              : "bg-panel-ink text-white",
        )}
      >
        {n} / {max}
      </span>
      {error && (
        <p role="alert" className="mt-1 text-xs text-panel-error">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Copies a text. If the browser does not allow the modern clipboard (permissions, an embedded
 * window), it copies it the classic way: a hidden text area and «copy».
 */
async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // The focus goes back to the button after copying
    const antes = document.activeElement as HTMLElement | null;
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    antes?.focus();
    if (!ok) throw new Error("No se pudo copiar");
  }
}

/** The page's address, with a button to copy it (to paste it in a message, in Google…). */
function CopiarUrl({
  direccion,
  pagina,
}: {
  direccion: string;
  pagina: string;
}) {
  const [copiada, setCopiada] = useState(false);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    if (!copiada && !fallo) return;
    const t = setTimeout(() => {
      setCopiada(false);
      setFallo(false);
    }, 2000);
    return () => clearTimeout(t);
  }, [copiada, fallo]);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className="min-w-0 truncate text-xs text-panel-gray"
        title={direccion}
      >
        {direccion}
      </span>
      <button
        type="button"
        aria-label={`Copiar la dirección de ${pagina}`}
        onClick={() =>
          copiar(direccion)
            .then(() => setCopiada(true))
            .catch(() => setFallo(true))
        }
        className="flex shrink-0 items-center gap-1 rounded-sm px-2 py-1 text-xs font-medium ring-1 ring-panel-line hover:bg-panel-sheet"
      >
        {copiada ? (
          <Check aria-hidden className="size-3.5" />
        ) : (
          <Copy aria-hidden className="size-3.5" />
        )}
        {copiada ? "Copiada" : "Copiar"}
      </button>
      {/* The screen reader announces it */}
      <span role="status" className="sr-only">
        {copiada ? "Dirección copiada" : fallo ? "No se pudo copiar" : ""}
      </span>
      {fallo && (
        <span className="text-xs text-panel-error">No se pudo copiar</span>
      )}
    </div>
  );
}

/** What impact changing these texts has and when it does pay off, for people who edit without knowing SEO. */
function Consejos() {
  return (
    <section
      aria-labelledby="seo-consejos"
      className="rounded-md bg-white p-5 shadow-[0_2px_12px_rgb(28_36_48/0.08)]"
    >
      <h2 id="seo-consejos" className="text-sm font-semibold">
        Antes de cambiar un título o una descripción
      </h2>
      <div className="mt-3 grid gap-5 text-sm md:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-2 font-medium">
            <TriangleAlert aria-hidden className="size-4 text-panel-error" />
            Qué impacto tiene
          </h3>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-panel-gray">
            <li>
              <strong className="font-medium text-panel-ink">
                El título es lo que más pesa
              </strong>{" "}
              {/* A single text: split in several, the browser draws it slightly differently */}
              {`para que te encuentren. Si quitas las palabras que la gente busca (${config().copy.searchExamples}), la página puede bajar en Google, y recuperar el puesto toma semanas.`}
            </li>
            <li>
              La descripción no cambia el puesto, pero es lo que convence de
              entrar: Google la muestra bajo el título.
            </li>
            <li>
              Google y Bing tardan días o semanas en mostrar un cambio, y su
              efecto se ve recién en 4 a 8 semanas. Si cambias seguido, no se
              sabe qué funcionó.
            </li>
          </ul>
        </div>
        <div>
          <h3 className="flex items-center gap-2 font-medium">
            <Lightbulb aria-hidden className="size-4 text-panel-gray" />
            Cuándo sí conviene cambiarlo
          </h3>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-panel-gray">
            <li>
              Cambió algo que el texto menciona: un precio, un curso, la
              modalidad o a quién va dirigido.
            </li>
            <li>Se agregó o se quitó un servicio o un curso importante.</li>
            <li>
              Search Console muestra que la gente busca con otras palabras, o
              que la página aparece pero casi nadie entra (mejora la
              descripción).
            </li>
          </ul>
          <p className="mt-3 text-panel-gray">
            <strong className="font-medium text-panel-ink">Al escribir:</strong>{" "}
            el servicio al inicio del título y la marca al final, sin repetir ni
            amontonar palabras (Google lo castiga), y solo lo que la página
            dice.
          </p>
        </div>
      </div>
    </section>
  );
}

export function Seo() {
  const e = useEditor();
  const { docId, siteName, favicon, shareImage: imagenCompartir } = SEO();
  const doc = e.docs[docId] as DocSeo;
  const url = doc.sitio.url;
  const dominio = url.replace(/^https:\/\//, "");
  // The published one: to warn on the pages whose title changed
  const publicado = (e.detalles[docId]?.publicado?.contenido ??
    e.detalles[docId]?.base) as DocSeo | undefined;
  const tituloPublicado = (ruta: string) =>
    publicado?.paginas.find((x) => x.ruta === ruta)?.titulo;

  return (
    // relative: the screen-reader-only texts (sr-only, absolute position) stay inside this box;
    // otherwise, they are placed relative to the page and add a second scroll
    <div className="relative h-full overflow-auto bg-panel-sheet p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header>
          <h1 className="text-lg font-semibold">SEO y buscadores</h1>
          <p className="mt-1 max-w-[46rem] text-sm text-panel-gray">
            Así aparece cada página en Google y al compartirla. Escribe sobre la
            tarjeta: el título hasta 60 caracteres y la descripción hasta 160.
            Al publicar, el sitio se vuelve a desplegar y tarda 1 o 2 minutos.
          </p>
        </header>

        <Consejos />

        {doc.paginas.map((p, i) => {
          const base = `paginas.${i}`;
          return (
            <section
              key={p.ruta}
              aria-labelledby={`seo-${i}`}
              className="rounded-md bg-white p-5 shadow-[0_2px_12px_rgb(28_36_48/0.08)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 id={`seo-${i}`} className="text-sm font-semibold">
                  {nombrePagina(p.ruta)}
                </h2>
                <CopiarUrl
                  direccion={`${url}${p.ruta}`}
                  pagina={nombrePagina(p.ruta)}
                />
              </div>
              <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
                {/* Google result */}
                <div className="max-w-[40rem] font-[Arial,sans-serif]">
                  <div className="flex items-center gap-3">
                    <span className="grid size-7 place-items-center rounded-full border border-panel-line bg-white">
                      <img src={favicon} alt="" className="size-4" />
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className={cn("block text-sm", G.sitio)}>
                        {siteName}
                      </span>
                      <span
                        className={cn("flex items-center text-xs", G.texto)}
                      >
                        <span className="shrink-0">{url}</span>
                        {p.ruta !== "/" && (
                          <>
                            <span className="mx-1 shrink-0">›</span>
                            {p.nombre !== undefined ? (
                              <span className="min-w-0 flex-1">
                                <Editable
                                  ruta={`${base}.nombre`}
                                  valor={p.nombre}
                                  max={40}
                                  etiqueta={`Nombre de ${nombrePagina(p.ruta)} en las migas de pan`}
                                  className={cn("text-xs", G.texto)}
                                />
                              </span>
                            ) : (
                              <span>
                                {p.ruta.slice(1).replace(/\//g, " › ")}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2">
                    <Editable
                      ruta={`${base}.titulo`}
                      valor={p.titulo}
                      max={60}
                      etiqueta={`Título de ${nombrePagina(p.ruta)} en Google`}
                      className={cn("text-xl leading-[1.3]", G.titulo)}
                    />
                  </div>
                  <div className="mt-1">
                    <Editable
                      ruta={`${base}.descripcion`}
                      valor={p.descripcion}
                      max={160}
                      etiqueta={`Descripción de ${nombrePagina(p.ruta)} en Google`}
                      className={cn("text-sm leading-[1.58]", G.texto)}
                    />
                  </div>
                  {tituloPublicado(p.ruta) !== undefined &&
                    tituloPublicado(p.ruta) !== p.titulo && (
                      <div
                        role="note"
                        className="mt-6 flex gap-2 rounded-sm border-l-4 border-panel-highlight bg-panel-highlight/10 px-3 py-2 font-panel text-xs text-panel-ink"
                      >
                        <TriangleAlert
                          aria-hidden
                          className="mt-px size-4 shrink-0"
                        />
                        <p>
                          <strong className="font-semibold">
                            Cambiaste el título.
                          </strong>{" "}
                          Si la página ya aparece en Google, puede bajar unas
                          semanas: deja al inicio el servicio que la gente
                          busca. Antes decía «{tituloPublicado(p.ruta)}».
                        </p>
                      </div>
                    )}
                </div>

                {/* Card when sharing (WhatsApp, Facebook) */}
                <figure
                  aria-label="Vista al compartir en WhatsApp o Facebook"
                  className="overflow-hidden rounded-lg border border-panel-line bg-[#f0f2f5] text-[#111b21]"
                >
                  <img
                    src={imagenCompartir}
                    alt=""
                    className="aspect-[1200/630] w-full object-cover"
                  />
                  <figcaption className="px-3 py-2">
                    <p className="line-clamp-2 text-sm font-semibold">
                      {p.titulo}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#54656f]">
                      {p.descripcion}
                    </p>
                    <p className="mt-1 text-xs text-[#54656f]">{dominio}</p>
                  </figcaption>
                </figure>
              </div>
            </section>
          );
        })}

        <section
          aria-labelledby="seo-404"
          className="rounded-md bg-white p-5 shadow-[0_2px_12px_rgb(28_36_48/0.08)]"
        >
          <h2 id="seo-404" className="text-sm font-semibold">
            Página no encontrada
          </h2>
          <p className="mt-1 text-xs text-panel-gray">
            No aparece en Google: es el título de la pestaña del navegador
            cuando alguien entra a una dirección que no existe.
          </p>
          <div className="mt-3 flex max-w-md items-center gap-2 rounded-t-lg border border-b-0 border-panel-line bg-panel-sheet px-3 py-2 text-sm">
            <img src={favicon} alt="" className="size-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <Editable
                ruta="noEncontrada.titulo"
                valor={doc.noEncontrada.titulo}
                max={60}
                etiqueta="Título de la página no encontrada"
                className="text-sm"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
