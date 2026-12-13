/**
 * The panel's «Tutorial» page (/tutorial, opened from the account menu): the site's guide with a
 * search box, its keywords per topic and an index. It uses the panel's voice: the grid sheet as the
 * background, a white sheet to read on and the highlighter yellow for what is found and the topic on screen.
 * A topic with a video (`videos` of the guide, by topic id, with its poster) shows it below the title.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Printer, Search, X } from "lucide-react";
import { cn } from "../cn.ts";
import type { EditorConfig, TutorialContent } from "../config.ts";
import {
  search,
  parseGuide,
  searchWords,
  highlight,
  type Block,
  type Guide,
  type Inline,
  type Topic,
} from "./guide.ts";

/** The site's guide (`modules.tutorial` of the configuration), ready to show: see setTutorial */
let GUIDE: Guide;
let TOPICS: Topic[];
let CATEGORY_NAME: Record<string, string>;
let VIDEOS: Record<string, string>;
let COVERS: Record<string, string>;
let HIGHLIGHTED: TutorialContent["highlights"];
let SUGGESTIONS: TutorialContent["suggestions"];
let BRAND: EditorConfig["brand"];

/** Prepares the guide (and the brand, for the bar and the title) before showing the page. */
export function setTutorial(c: TutorialContent, brand: EditorConfig["brand"]) {
  BRAND = brand;
  GUIDE = parseGuide(c.guide);
  TOPICS = GUIDE.categories.flatMap((x) => x.topics);
  CATEGORY_NAME = Object.fromEntries(
    GUIDE.categories.map((x) => [x.id, x.title]),
  );
  VIDEOS = c.videos;
  COVERS = c.posters;
  HIGHLIGHTED = c.highlights;
  SUGGESTIONS = c.suggestions;
}

/**
 * A short video of a topic, muted and looping. It downloads only when it gets near the screen; it
 * plays while visible and pauses when leaving. With «reduce motion», or if the person paused it, it
 * waits for them to play it.
 */
function Video({ id, title }: { id: string; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let pausedByUser = false;
    let ourPause = false;
    const load = () => {
      if (v.getAttribute("src")) return;
      if (COVERS[id]) v.poster = COVERS[id];
      v.src = VIDEOS[id];
    };
    const onPause = () => {
      if (!ourPause) pausedByUser = true;
      ourPause = false;
    };
    const onPlay = () => {
      pausedByUser = false;
    };
    v.addEventListener("pause", onPause);
    v.addEventListener("play", onPlay);
    const near = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        load();
        near.disconnect();
      },
      { rootMargin: "800px 0px" },
    );
    const inView = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          load();
          if (!still.matches && !pausedByUser) v.play().catch(() => {});
        } else if (!v.paused) {
          ourPause = true;
          v.pause();
        }
      },
      { threshold: 0.5 },
    );
    near.observe(v);
    inView.observe(v);
    return () => {
      near.disconnect();
      inView.disconnect();
      v.removeEventListener("pause", onPause);
      v.removeEventListener("play", onPlay);
    };
  }, [id]);
  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      controls
      preload="none"
      aria-label={`Video sin sonido: ${title}`}
      className="mt-3 aspect-[3/2] w-full rounded-lg border border-panel-line bg-panel-sheet object-contain print:hidden"
    />
  );
}

/** The highlighter's stroke: the lower half of the line, like underlining in a notebook */
const HIGHLIGHT =
  "rounded-[2px] bg-[linear-gradient(transparent_42%,var(--color-panel-highlight)_42%)] text-inherit";

function Highlight({ text, words }: { text: string; words: string[] }) {
  return highlight(text, words).map((t, i) =>
    t.marked ? (
      <mark key={i} className={HIGHLIGHT}>
        {t.text}
      </mark>
    ) : (
      t.text
    ),
  );
}

function InlineParts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) => {
    switch (p.type) {
      case "negrita":
        return (
          <strong key={i} className="font-semibold text-panel-ink">
            {p.text}
          </strong>
        );
      case "boton":
        // As seen in the panel: a button with its name
        return (
          <span
            key={i}
            className="whitespace-nowrap rounded-[5px] border border-panel-line bg-white px-1.5 py-px text-[0.875em] font-medium text-panel-ink shadow-[0_1px_0_var(--color-panel-line)]"
          >
            {p.text}
          </span>
        );
      case "tecla":
        return (
          <kbd
            key={i}
            className="whitespace-nowrap rounded-[5px] border border-b-2 border-panel-line bg-panel-sheet px-1.5 font-panel text-[0.85em] font-medium text-panel-ink"
          >
            {p.text}
          </kbd>
        );
      case "codigo":
        return (
          <code
            key={i}
            className="whitespace-pre-wrap rounded-[5px] bg-panel-sheet px-1.5 py-px font-mono text-[0.85em] text-panel-ink"
          >
            {p.text}
          </code>
        );
      case "enlace": {
        const external = /^https?:/.test(p.destination);
        return (
          <a
            key={i}
            href={p.destination}
            {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
            className="font-medium text-panel-ink underline decoration-panel-highlight decoration-2 underline-offset-3 hover:decoration-panel-ink"
          >
            {p.text}
          </a>
        );
      }
      default:
        return p.text;
    }
  });
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((b, i) => {
    if (b.type === "parrafo")
      return (
        <p key={i} className="mt-3 first:mt-0">
          <InlineParts parts={b.parts} />
        </p>
      );
    if (b.type === "nota")
      return (
        <p
          key={i}
          className="mt-4 rounded-r-md border-l-4 border-panel-highlight bg-panel-sheet px-4 py-3"
        >
          <InlineParts parts={b.parts} />
        </p>
      );
    if (b.type === "lista")
      return (
        <ul
          key={i}
          className="mt-3 list-disc space-y-1.5 pl-5 marker:text-panel-gray"
        >
          {b.items.map((it, j) => (
            <li key={j} className="pl-1">
              <InlineParts parts={it} />
            </li>
          ))}
        </ul>
      );
    if ("parts" in b) return null;
    // Steps: a sequence, with its number
    return (
      <ol key={i} className="mt-3 space-y-2">
        {b.items.map((it, j) => (
          <li key={j} className="flex gap-3">
            <span
              aria-hidden
              className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-panel-ink text-xs font-semibold text-white tabular-nums"
            >
              {j + 1}
            </span>
            <span className="min-w-0">
              <span className="sr-only">{j + 1}. </span>
              <InlineParts parts={it} />
            </span>
          </li>
        ))}
      </ol>
    );
  });
}

/** Keyword: a click searches it. */
function Key({
  text,
  searchFor,
  words = [],
}: {
  text: string;
  searchFor: (t: string) => void;
  words?: string[];
}) {
  return (
    <button
      type="button"
      onClick={() => searchFor(text)}
      aria-label={`Buscar «${text}»`}
      className="rounded-full border border-panel-line px-2.5 py-0.5 text-xs text-panel-gray hover:border-panel-gray hover:text-panel-ink print:hidden"
    >
      <Highlight text={text} words={words} />
    </button>
  );
}

function Index({
  active,
  go,
  className,
}: {
  active: string | null;
  go: (id: string) => void;
  className?: string;
}) {
  return (
    <nav aria-label="Temas de la guía" className={className}>
      <ul className="space-y-5">
        {GUIDE.categories.map((c) => (
          <li key={c.id}>
            <a
              href={`#${c.id}`}
              onClick={() => go(c.id)}
              className="text-sm font-semibold text-panel-ink hover:underline"
            >
              {c.title}
            </a>
            <ul className="mt-1.5 space-y-px border-l border-panel-line">
              {c.topics.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    onClick={() => go(t.id)}
                    aria-current={active === t.id ? "location" : undefined}
                    className={cn(
                      "-ml-px block border-l-[3px] py-1 pr-2 pl-3 text-[0.8125rem] leading-snug",
                      active === t.id
                        ? "border-panel-highlight font-medium text-panel-ink"
                        : "border-transparent text-panel-gray hover:text-panel-ink",
                    )}
                  >
                    {t.title}
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Tutorial() {
  const { Logo } = BRAND;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const words = useMemo(() => searchWords(query), [query]);
  const results = useMemo(() => search(GUIDE, query), [query]);
  const searching = words.length > 0;

  useEffect(() => {
    document.title = `Guía del panel · ${BRAND.name}`;
  }, []);

  // «/» goes to the search box from anywhere on the page
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement;
      if (ev.key !== "/" || /INPUT|TEXTAREA/.test(t.tagName)) return;
      ev.preventDefault();
      field.current?.focus();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  // The topic on screen (the last one starting in the top third) is marked in the index
  useEffect(() => {
    if (searching) return;
    let frameId = 0;
    const review = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        const limit = innerHeight * 0.33;
        let current: string | null = null;
        for (const t of TOPICS) {
          const el = document.getElementById(t.id);
          if (el && el.getBoundingClientRect().top <= limit) current = t.id;
        }
        // At the end of the page, the last topic (it does not reach the top third)
        const atEnd =
          scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
        setActive(atEnd ? TOPICS.at(-1)!.id : current);
      });
    };
    review();
    addEventListener("scroll", review, { passive: true });
    addEventListener("resize", review);
    return () => {
      cancelAnimationFrame(frameId);
      removeEventListener("scroll", review);
      removeEventListener("resize", review);
    };
  }, [searching]);

  /** Goes to a topic (or category): stops searching, scrolls to it and marks it for a moment. */
  const go = (id: string) => {
    setQuery("");
    setFlash(id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        el?.scrollIntoView({ block: "start" });
        el?.focus({ preventScroll: true });
        history.replaceState(null, "", `#${id}`);
      }),
    );
  };

  // On opening with a topic in the address (#publicar-una-pagina), or if it changes later
  useEffect(() => {
    const onHashChange = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id && document.getElementById(id)) go(id);
    };
    onHashChange();
    addEventListener("hashchange", onHashChange);
    return () => removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(t);
  }, [flash]);

  const searchFor = (text: string) => {
    setQuery(text);
    field.current?.focus();
  };

  const suggestions: ReactNode = (
    <span className="inline-flex flex-wrap gap-1.5 align-middle">
      {SUGGESTIONS.map((s) => (
        <Key key={s} text={s} searchFor={searchFor} />
      ))}
    </span>
  );

  return (
    <div className="panel min-h-dvh font-panel text-panel-ink panel-paper print:bg-none print:bg-white">
      <header className="border-b border-panel-line bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Logo className="h-7 shrink-0" />
            <span aria-hidden className="h-6 w-px bg-panel-line" />
            <span className="truncate text-base font-semibold">
              Guía del panel
            </span>
          </div>
          <a
            href="/"
            className="h-9 shrink-0 content-center rounded-md border border-panel-line px-3 text-sm font-medium hover:bg-panel-sheet"
          >
            Ir al panel
          </a>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:py-10 lg:grid-cols-[15rem_minmax(0,46rem)] lg:justify-center print:block print:p-0">
        <aside className="hidden lg:block print:hidden">
          <Index
            active={searching ? null : active}
            go={go}
            className="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto pb-6"
          />
        </aside>

        <main className="min-w-0 rounded-xl border border-panel-line bg-white shadow-[0_1px_2px_rgb(28_36_48/0.06)] print:border-0 print:shadow-none">
          <div className="px-5 pt-8 sm:px-10 sm:pt-10">
            <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.01em] sm:text-[2rem]">
              {GUIDE.title}
            </h1>
            <div className="mt-3 max-w-[62ch] text-[0.9375rem] leading-relaxed text-panel-gray">
              <Blocks blocks={GUIDE.intro} />
            </div>
          </div>

          {/* The search box goes along with the reading: it stays above the sheet when scrolling */}
          <div
            role="search"
            className="sticky top-0 z-10 border-b border-panel-line bg-white/95 px-5 py-4 backdrop-blur-sm sm:px-10 print:hidden"
          >
            <label htmlFor="buscar-guia" className="sr-only">
              Buscar en la guía
            </label>
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-panel-gray"
              />
              <input
                ref={field}
                id="buscar-guia"
                type="search"
                value={query}
                onChange={(ev) => setQuery(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === "Escape") setQuery("");
                  if (ev.key === "Enter" && results[0]) go(results[0].topic.id);
                }}
                placeholder="¿Qué quieres hacer? Por ejemplo: publicar, poner un aviso"
                autoComplete="off"
                aria-describedby="buscar-ayuda"
                className="h-12 w-full rounded-lg border border-panel-line bg-panel-sheet/60 pr-20 pl-11 text-base placeholder:text-panel-gray focus:border-panel-ink focus:bg-white [&::-webkit-search-cancel-button]:hidden"
              />
              <span className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-1">
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      field.current?.focus();
                    }}
                    aria-label="Borrar la búsqueda"
                    className="grid size-8 place-items-center rounded-md text-panel-gray hover:bg-panel-sheet hover:text-panel-ink"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                ) : (
                  <kbd
                    aria-hidden
                    className="hidden rounded-[5px] border border-b-2 border-panel-line bg-white px-1.5 text-xs text-panel-gray sm:block"
                  >
                    /
                  </kbd>
                )}
              </span>
            </div>
            <p id="buscar-ayuda" className="sr-only">
              Escribe palabras; Enter abre el primer resultado y Esc borra la
              búsqueda.
            </p>
          </div>

          {searching ? (
            <section
              aria-labelledby="resultados"
              className="px-5 py-6 sm:px-10"
            >
              <h2
                id="resultados"
                aria-live="polite"
                className="text-sm text-panel-gray"
              >
                {results.length === 0
                  ? `Ningún tema habla de «${query.trim()}».`
                  : results.length === 1
                    ? `1 tema para «${query.trim()}»`
                    : `${results.length} temas para «${query.trim()}»`}
              </h2>
              {results.length === 0 ? (
                <p className="mt-4 text-[0.9375rem] leading-relaxed">
                  Prueba con otra palabra, por ejemplo {suggestions}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-panel-line">
                  {results.map(({ topic, excerpt }) => (
                    <li key={topic.id}>
                      <a
                        href={`#${topic.id}`}
                        onClick={(ev) => {
                          ev.preventDefault();
                          go(topic.id);
                        }}
                        className="-mx-3 block rounded-md px-3 py-4 hover:bg-panel-sheet"
                      >
                        <span className="text-xs text-panel-gray">
                          {CATEGORY_NAME[topic.category]}
                        </span>
                        <span className="mt-0.5 block text-base font-semibold">
                          <Highlight text={topic.title} words={words} />
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-panel-gray">
                          <Highlight text={excerpt} words={words} />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <>
              <section
                aria-labelledby="empieza"
                className="px-5 pt-6 sm:px-10 print:hidden"
              >
                <h2 id="empieza" className="text-sm font-semibold">
                  Empieza por aquí
                </h2>
                <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
                  {HIGHLIGHTED.map((d) => (
                    <li key={d.id} className="border-b border-panel-line">
                      <a
                        href={`#${d.id}`}
                        onClick={(ev) => {
                          ev.preventDefault();
                          go(d.id);
                        }}
                        className="-mx-2 block rounded-md px-2 py-2.5 text-[0.9375rem] font-medium hover:bg-panel-sheet"
                      >
                        {d.text}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 text-sm text-panel-gray">
                  O busca una palabra: {suggestions}
                </p>
                <button
                  type="button"
                  onClick={() => print()}
                  className="mt-4 inline-flex h-9 items-center gap-2 rounded-md border border-panel-line px-3 text-sm font-medium hover:bg-panel-sheet"
                >
                  <Printer aria-hidden className="size-4" />
                  Imprimir o guardar en PDF
                </button>
                <details className="mt-6 rounded-lg border border-panel-line lg:hidden">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
                    Todos los temas
                  </summary>
                  <Index active={active} go={go} className="px-4 pb-4" />
                </details>
              </section>

              {GUIDE.categories.map((c) => (
                <section
                  key={c.id}
                  id={c.id}
                  tabIndex={-1}
                  aria-labelledby={`t-${c.id}`}
                  className="scroll-mt-24 px-5 pt-12 outline-none sm:px-10 print:break-before-auto"
                >
                  <h2
                    id={`t-${c.id}`}
                    className="border-b-2 border-panel-ink pb-2 text-xl font-semibold"
                  >
                    {c.title}
                  </h2>
                  {c.topics.map((t) => (
                    <article
                      key={t.id}
                      id={t.id}
                      tabIndex={-1}
                      aria-labelledby={`t-${t.id}`}
                      className={cn(
                        "-mx-3 mt-6 scroll-mt-28 rounded-lg px-3 py-3 outline-none transition-colors duration-700 motion-reduce:transition-none print:break-inside-avoid",
                        flash === t.id && "bg-panel-highlight/25",
                      )}
                    >
                      <h3
                        id={`t-${t.id}`}
                        className="text-[1.0625rem] leading-snug font-semibold"
                      >
                        <a href={`#${t.id}`} className="hover:underline">
                          {t.title}
                        </a>
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="sr-only">Palabras clave:</span>
                        {t.keys.map((k) => (
                          <Key key={k} text={k} searchFor={searchFor} />
                        ))}
                      </div>
                      {VIDEOS[t.id] && <Video id={t.id} title={t.title} />}
                      <div className="mt-3 max-w-[66ch] text-[0.9375rem] leading-relaxed text-panel-ink/90">
                        <Blocks blocks={t.blocks} />
                      </div>
                    </article>
                  ))}
                </section>
              ))}
              <p className="mt-12 border-t border-panel-line px-5 py-6 text-sm text-panel-gray sm:px-10">
                ¿No encontraste lo que buscabas? Pregúntale a quien mantiene el
                sitio.
              </p>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
