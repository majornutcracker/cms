/**
 * The panel's guide (`guia.md`) as data: categories (##), topics (###) with their keywords
 * («Claves: …») and their blocks. It is painted with React components, never as HTML.
 *
 * Format of `guia.md`:
 * - `# Título` and the paragraphs that follow: the introduction.
 * - `## Categoría` and `### Tema`; the first line of a topic is `Claves: palabra, otra…`.
 * - Paragraphs (a blank line separates them), lists with «- », steps with «1. » and notes with «> ».
 * - In the text: `**negrita**`, `` `Botón` `` (a button of the panel, a key or what is typed) and
 *   `[texto](#tema)` or `[texto](https://…)`.
 */

export type Inline =
  | { tipo: "texto" | "negrita" | "boton" | "tecla" | "codigo"; texto: string }
  | { tipo: "enlace"; texto: string; destino: string };

export type Block =
  | { tipo: "parrafo" | "nota"; partes: Inline[] }
  | { tipo: "lista" | "pasos"; items: Inline[][] };

export type Topic = {
  id: string;
  titulo: string;
  claves: string[];
  bloques: Block[];
  /** Id of its category */
  categoria: string;
  /** Its text without formatting, to search */
  texto: string;
};

export type Category = { id: string; titulo: string; temas: Topic[] };

export type Guide = {
  titulo: string;
  intro: Block[];
  categorias: Category[];
};

/** Lowercase and without accents, letter by letter (keeps the positions of the original text). */
export const plainText = (texto: string) =>
  [...texto]
    .map(
      (c) =>
        c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().charAt(0) || c,
    )
    .join("");

/** «Cambiar el teléfono, el correo» → «cambiar-el-telefono-el-correo». */
export const topicId = (titulo: string) =>
  plainText(titulo)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const TECLA = /^(⌘|⇧|Shift|Ctrl|Alt|Enter|Esc|F2|Tab|\/$)/;
const CODIGO = /[*[\]{}#]|^- $|^https?:|^\//;

/** What goes between backticks: a key, something typed or a button. */
export const inlineKind = (texto: string): "tecla" | "codigo" | "boton" =>
  TECLA.test(texto) ? "tecla" : CODIGO.test(texto) ? "codigo" : "boton";

export function parseInline(texto: string): Inline[] {
  const partes: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let desde = 0;
  for (const m of texto.matchAll(re)) {
    if (m.index > desde)
      partes.push({ tipo: "texto", texto: texto.slice(desde, m.index) });
    if (m[1] !== undefined) partes.push({ tipo: "negrita", texto: m[1] });
    else if (m[2] !== undefined)
      partes.push({ tipo: inlineKind(m[2]), texto: m[2] });
    else partes.push({ tipo: "enlace", texto: m[3], destino: m[4] });
    desde = m.index + m[0].length;
  }
  if (desde < texto.length)
    partes.push({ tipo: "texto", texto: texto.slice(desde) });
  return partes;
}

const textoDe = (partes: Inline[]) => partes.map((p) => p.texto).join("");

const textoDeBloque = (b: Block) =>
  "partes" in b ? textoDe(b.partes) : b.items.map(textoDe).join(" ");

export function parseGuide(md: string): Guide {
  const guia: Guide = { titulo: "", intro: [], categorias: [] };
  let bloques = guia.intro;
  let tema: Topic | null = null;
  let parrafo: string[] = [];
  let nota: string[] = [];

  const cerrar = () => {
    if (parrafo.length)
      bloques.push({ tipo: "parrafo", partes: parseInline(parrafo.join(" ")) });
    if (nota.length)
      bloques.push({ tipo: "nota", partes: parseInline(nota.join(" ")) });
    parrafo = [];
    nota = [];
  };
  const item = (tipo: "lista" | "pasos", texto: string) => {
    cerrar();
    const ultimo = bloques.at(-1);
    if (ultimo?.tipo === tipo) ultimo.items.push(parseInline(texto));
    else bloques.push({ tipo, items: [parseInline(texto)] });
  };
  const terminarTema = () => {
    cerrar();
    if (tema) tema.texto = tema.bloques.map(textoDeBloque).join(" ");
  };

  for (const crudo of md.split("\n")) {
    const linea = crudo.trimEnd();
    let m: RegExpExecArray | null;
    if ((m = /^# (.+)/.exec(linea))) {
      guia.titulo = m[1];
    } else if ((m = /^## (.+)/.exec(linea))) {
      terminarTema();
      tema = null;
      guia.categorias.push({ id: topicId(m[1]), titulo: m[1], temas: [] });
      bloques = [];
    } else if ((m = /^### (.+)/.exec(linea))) {
      terminarTema();
      const categoria = guia.categorias.at(-1);
      if (!categoria) throw new Error(`«${m[1]}» no está en una categoría`);
      tema = {
        id: topicId(m[1]),
        titulo: m[1],
        claves: [],
        bloques: [],
        categoria: categoria.id,
        texto: "",
      };
      categoria.temas.push(tema);
      bloques = tema.bloques;
    } else if (tema && (m = /^Claves: (.+)/.exec(linea))) {
      tema.claves = m[1]
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    } else if ((m = /^- (.+)/.exec(linea))) {
      item("lista", m[1]);
    } else if ((m = /^\d+\. (.+)/.exec(linea))) {
      item("pasos", m[1]);
    } else if ((m = /^> ?(.*)/.exec(linea))) {
      if (parrafo.length) cerrar();
      if (m[1]) nota.push(m[1]);
    } else if (!linea.trim()) {
      cerrar();
    } else {
      if (nota.length) cerrar();
      parrafo.push(linea.trim());
    }
  }
  terminarTema();
  return guia;
}

export type SearchResult = {
  tema: Topic;
  /** A piece of the text where the search appears (or the start of the topic) */
  trozo: string;
};

/** Words of the search, without accents; one-letter ones are ignored. */
export const searchWords = (consulta: string) =>
  plainText(consulta)
    .split(/[^a-z0-9ñ⌘]+/)
    .filter((p) => p.length > 1);

/**
 * Topics that have every word (in the title, the keywords or the text), first those that have them in
 * the title and then in the keywords.
 */
export function search(guia: Guide, consulta: string): SearchResult[] {
  const palabras = searchWords(consulta);
  if (!palabras.length) return [];
  const resultados: (SearchResult & { puntos: number })[] = [];
  for (const c of guia.categorias)
    for (const tema of c.temas) {
      const titulo = plainText(tema.titulo);
      const claves = plainText(tema.claves.join(" · "));
      const texto = plainText(tema.texto);
      let puntos = 0;
      let todas = true;
      for (const p of palabras) {
        const aqui =
          (titulo.includes(p) ? 5 : 0) +
          (claves.includes(p) ? 3 : 0) +
          (texto.includes(p) ? 1 : 0);
        if (!aqui) todas = false;
        puntos += aqui;
      }
      if (!todas) continue;
      resultados.push({
        tema,
        trozo: snippet(tema.texto, palabras),
        puntos,
      });
    }
  return resultados
    .sort((a, b) => b.puntos - a.puntos)
    .map(({ tema, trozo }) => ({ tema, trozo }));
}

/** About 140 characters around the first word found, cut at spaces. */
export function snippet(texto: string, palabras: string[], largo = 140) {
  const llano = plainText(texto);
  const en = Math.min(
    ...palabras.map((p) => llano.indexOf(p)).filter((i) => i >= 0),
    Infinity,
  );
  if (!Number.isFinite(en) || en < largo / 2)
    return texto.length > largo
      ? `${texto.slice(0, texto.lastIndexOf(" ", largo))}…`
      : texto;
  const inicio = texto.indexOf(" ", en - largo / 3) + 1;
  const fin = texto.lastIndexOf(" ", inicio + largo);
  return `…${texto.slice(inicio, fin > inicio ? fin : undefined)}${fin > inicio && fin < texto.length ? "…" : ""}`;
}

/** Splits a text into spans, marking the ones that match a searched word. */
export function highlight(texto: string, palabras: string[]) {
  const llano = plainText(texto);
  const marcas = new Array<boolean>(texto.length).fill(false);
  for (const p of palabras) {
    let i = llano.indexOf(p);
    while (i >= 0) {
      marcas.fill(true, i, i + p.length);
      i = llano.indexOf(p, i + p.length);
    }
  }
  const tramos: { texto: string; marca: boolean }[] = [];
  for (let i = 0; i < texto.length; i++) {
    const ultimo = tramos.at(-1);
    if (ultimo && ultimo.marca === marcas[i]) ultimo.texto += texto[i];
    else tramos.push({ texto: texto[i], marca: marcas[i] });
  }
  return tramos;
}
