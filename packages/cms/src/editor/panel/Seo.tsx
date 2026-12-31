/**
 * The SEO tab: each page shows as a Google result (title, address and description) and as the card
 * that appears when sharing it on WhatsApp or Facebook. The texts are typed on the same card, with
 * their counter. Publishing the SEO deploys the site again (1 or 2 minutes).
 *
 * Since a title that already ranks can drop in Google if changed, the tab explains at the top what
 * impact it has and when changing it does pay off, and warns on every page whose title changed.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button, FieldError } from "@majornutcracker/design-system-react";
import {
  IconAlertTriangle,
  IconBulb,
  IconCheck,
  IconCopy,
} from "@tabler/icons-react";
import { cn } from "../cn.ts";
import { config } from "../config.ts";
import { useEditor } from "../store.ts";

/** Colors of Google and of WhatsApp's cards: only so the preview looks alike. */
const G = {
  title: "text-[#1a0dab]",
  text: "text-[#4d5156]",
  site: "text-[#202124]",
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

const pageName = (route: string) =>
  config().documents.find(
    (d) => d.route === route && (d.kind === "pagina" || d.kind === "legal"),
  )?.name ?? route;

/** Text typed on the card: no borders until hovered or typed in. */
function Editable({
  path,
  value,
  max,
  className,
  multiline,
  label,
  placeholder,
}: {
  path: string;
  value: string;
  max: number;
  className: string;
  multiline?: boolean;
  label: string;
  placeholder?: string;
}) {
  const e = useEditor();
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const error = e.errors.seo
    ?.filter((x) => x.ruta === path)
    .map((x) => x.mensaje)
    .join(" · ");
  // The text area grows with what is typed, like Google's text
  useLayoutEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [value]);
  const n = value.length;
  return (
    <div className="group relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={1}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(ev) =>
          window.editor!.setValue(
            SEO().docId,
            path,
            multiline ? ev.target.value : ev.target.value.replace(/\n/g, " "),
          )
        }
        className={cn(
          "block w-full resize-none overflow-hidden rounded-md bg-transparent outline-none",
          "hover:bg-panel-sheet/60 focus:bg-panel-tint focus:ring-2 focus:ring-panel-highlight",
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
            ? "bg-(--mn-danger-fill) text-white"
            : n > max * 0.9
              ? "bg-panel-tint text-panel-accent"
              : "bg-panel-ink text-panel-bg",
        )}
      >
        {n} / {max}
      </span>
      <FieldError>{error}</FieldError>
    </div>
  );
}

/**
 * Copies a text. If the browser does not allow the modern clipboard (permissions, an embedded
 * window), it copies it the classic way: a hidden text area and «copy».
 */
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // The focus goes back to the button after copying
    const before = document.activeElement as HTMLElement | null;
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    before?.focus();
    if (!ok) throw new Error("No se pudo copiar");
  }
}

/** The page's address, with a button to copy it (to paste it in a message, in Google…). */
function CopyUrl({ address, page }: { address: string; page: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!copied && !failed) return;
    const t = setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 2000);
    return () => clearTimeout(t);
  }, [copied, failed]);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className="min-w-0 truncate text-xs text-panel-gray"
        title={address}
      >
        {address}
      </span>
      <Button
        variant="secondary"
        size="sm"
        aria-label={`Copiar la dirección de ${page}`}
        startIcon={copied ? <IconCheck /> : <IconCopy />}
        onClick={() =>
          copy(address)
            .then(() => setCopied(true))
            .catch(() => setFailed(true))
        }
      >
        {copied ? "Copiada" : "Copiar"}
      </Button>
      {/* The screen reader announces it */}
      <span role="status" className="sr-only">
        {copied ? "Dirección copiada" : failed ? "No se pudo copiar" : ""}
      </span>
      {failed && (
        <span className="text-xs text-panel-error">No se pudo copiar</span>
      )}
    </div>
  );
}

/** What impact changing these texts has and when it does pay off, for people who edit without knowing SEO. */
function Tips() {
  const { searchExamples } = config().copy;
  return (
    <section
      aria-labelledby="seo-consejos"
      className="rounded-lg border border-panel-line bg-panel-bg p-5"
    >
      <h2 id="seo-consejos" className="text-sm font-semibold">
        Antes de cambiar un título o una descripción
      </h2>
      <div className="mt-3 grid gap-5 text-sm md:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-2 font-medium">
            <IconAlertTriangle
              aria-hidden
              className="size-4 text-panel-error"
            />
            Qué impacto tiene
          </h3>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-panel-gray">
            <li>
              <strong className="font-medium text-panel-ink">
                El título es lo que más pesa
              </strong>{" "}
              {/* A single text: split in several, the browser draws it slightly differently */}
              {`para que te encuentren. Si quitas las palabras que la gente busca${searchExamples && ` (${searchExamples})`}, la página puede bajar en Google, y recuperar el puesto toma semanas.`}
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
            <IconBulb aria-hidden className="size-4 text-panel-gray" />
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
  const { docId, siteName, favicon, shareImage } = SEO();
  const doc = e.docs[docId] as DocSeo;
  const url = doc.sitio.url;
  const domain = url.replace(/^https:\/\//, "");
  // The published one: to warn on the pages whose title changed
  const published = (e.details[docId]?.publicado?.contenido ??
    e.details[docId]?.base) as DocSeo | undefined;
  const publishedTitle = (route: string) =>
    published?.paginas.find((x) => x.ruta === route)?.titulo;

  return (
    // relative: the screen-reader-only texts (sr-only, absolute position) stay inside this box;
    // otherwise, they are placed relative to the page and add a second scroll
    <div className="relative h-full overflow-auto bg-(--mn-surface) p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header>
          <h1 className="text-lg font-semibold">SEO y buscadores</h1>
          <p className="mt-1 max-w-[46rem] text-sm text-panel-gray">
            Así aparece cada página en Google y al compartirla. Escribe sobre la
            tarjeta: el título hasta 60 caracteres y la descripción hasta 160.
            Al publicar, el sitio se vuelve a desplegar y tarda 1 o 2 minutos.
          </p>
        </header>

        <Tips />

        {doc.paginas.map((p, i) => {
          const base = `paginas.${i}`;
          return (
            <section
              key={p.ruta}
              aria-labelledby={`seo-${i}`}
              className="rounded-lg border border-panel-line bg-panel-bg p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 id={`seo-${i}`} className="text-sm font-semibold">
                  {pageName(p.ruta)}
                </h2>
                <CopyUrl address={`${url}${p.ruta}`} page={pageName(p.ruta)} />
              </div>
              <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
                {/* Google result: always on white, as it is seen */}
                <div
                  data-theme="light"
                  className="max-w-[40rem] self-start rounded-lg border border-panel-line bg-panel-bg p-4 font-[Arial,sans-serif] text-panel-ink"
                >
                  <div className="flex items-center gap-3">
                    <span className="grid size-7 place-items-center rounded-full border border-panel-line bg-panel-bg">
                      <img src={favicon} alt="" className="size-4" />
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className={cn("block text-sm", G.site)}>
                        {siteName}
                      </span>
                      <span className={cn("flex items-center text-xs", G.text)}>
                        <span className="shrink-0">{url}</span>
                        {p.ruta !== "/" && (
                          <>
                            <span className="mx-1 shrink-0">›</span>
                            {p.nombre !== undefined ? (
                              <span className="min-w-0 flex-1">
                                <Editable
                                  path={`${base}.nombre`}
                                  value={p.nombre}
                                  max={40}
                                  label={`Nombre de ${pageName(p.ruta)} en las migas de pan`}
                                  className={cn("text-xs", G.text)}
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
                      path={`${base}.titulo`}
                      value={p.titulo}
                      max={60}
                      label={`Título de ${pageName(p.ruta)} en Google`}
                      className={cn("text-xl leading-[1.3]", G.title)}
                    />
                  </div>
                  <div className="mt-1">
                    <Editable
                      path={`${base}.descripcion`}
                      value={p.descripcion}
                      max={160}
                      label={`Descripción de ${pageName(p.ruta)} en Google`}
                      className={cn("text-sm leading-[1.58]", G.text)}
                    />
                  </div>
                  {publishedTitle(p.ruta) !== undefined &&
                    publishedTitle(p.ruta) !== p.titulo && (
                      <div
                        role="note"
                        className="mt-6 flex gap-2 rounded-md border-l-4 border-panel-highlight bg-panel-tint px-3 py-2 font-panel text-xs text-panel-ink"
                      >
                        <IconAlertTriangle
                          aria-hidden
                          className="mt-px size-4 shrink-0"
                        />
                        <p>
                          <strong className="font-semibold">
                            Cambiaste el título.
                          </strong>{" "}
                          Si la página ya aparece en Google, puede bajar unas
                          semanas: deja al inicio el servicio que la gente
                          busca. Antes decía «{publishedTitle(p.ruta)}».
                        </p>
                      </div>
                    )}
                </div>

                {/* Card when sharing (WhatsApp, Facebook) */}
                <figure
                  aria-label="Vista al compartir en WhatsApp o Facebook"
                  className="self-start overflow-hidden rounded-lg border border-panel-line bg-[#f0f2f5] text-[#111b21]"
                >
                  <img
                    src={shareImage}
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
                    <p className="mt-1 text-xs text-[#54656f]">{domain}</p>
                  </figcaption>
                </figure>
              </div>
            </section>
          );
        })}

        <section
          aria-labelledby="seo-404"
          className="rounded-lg border border-panel-line bg-panel-bg p-5"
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
                path="noEncontrada.titulo"
                value={doc.noEncontrada.titulo}
                max={60}
                label="Título de la página no encontrada"
                className="text-sm"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
