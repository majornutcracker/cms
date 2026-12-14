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
  | { type: "texto" | "negrita" | "boton" | "tecla" | "codigo"; text: string }
  | { type: "enlace"; text: string; destination: string };

export type Block =
  | { type: "parrafo" | "nota"; parts: Inline[] }
  | { type: "lista" | "pasos"; items: Inline[][] };

export type Topic = {
  id: string;
  title: string;
  keys: string[];
  blocks: Block[];
  /** Id of its category */
  category: string;
  /** Its text without formatting, to search */
  text: string;
};

export type Category = { id: string; title: string; topics: Topic[] };

export type Guide = {
  title: string;
  intro: Block[];
  categories: Category[];
};

/** Lowercase and without accents, letter by letter (keeps the positions of the original text). */
export const plainText = (text: string) =>
  [...text]
    .map(
      (c) =>
        c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().charAt(0) || c,
    )
    .join("");

/** «Cambiar el teléfono, el correo» → «cambiar-el-telefono-el-correo». */
export const topicId = (title: string) =>
  plainText(title)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const KEY = /^(⌘|⇧|Shift|Ctrl|Alt|Enter|Esc|F2|Tab|\/$)/;
const CODE = /[*[\]{}#]|^- $|^https?:|^\//;

/** What goes between backticks: a key, something typed or a button. */
export const inlineKind = (text: string): "tecla" | "codigo" | "boton" =>
  KEY.test(text) ? "tecla" : CODE.test(text) ? "codigo" : "boton";

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  // Brackets and parentheses never inside a link (see inline() in schema/text.ts): linear time
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^[\]]+)\]\(([^()[\]\s]+)\)/g;
  let from = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > from)
      parts.push({ type: "texto", text: text.slice(from, m.index) });
    if (m[1] !== undefined) parts.push({ type: "negrita", text: m[1] });
    else if (m[2] !== undefined)
      parts.push({ type: inlineKind(m[2]), text: m[2] });
    else parts.push({ type: "enlace", text: m[3], destination: m[4] });
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push({ type: "texto", text: text.slice(from) });
  return parts;
}

const textOf = (parts: Inline[]) => parts.map((p) => p.text).join("");

const blockText = (b: Block) =>
  "parts" in b ? textOf(b.parts) : b.items.map(textOf).join(" ");

export function parseGuide(md: string): Guide {
  const guide: Guide = { title: "", intro: [], categories: [] };
  let blocks = guide.intro;
  let topic: Topic | null = null;
  let paragraph: string[] = [];
  let note: string[] = [];

  const close = () => {
    if (paragraph.length)
      blocks.push({ type: "parrafo", parts: parseInline(paragraph.join(" ")) });
    if (note.length)
      blocks.push({ type: "nota", parts: parseInline(note.join(" ")) });
    paragraph = [];
    note = [];
  };
  const item = (type: "lista" | "pasos", text: string) => {
    close();
    const last = blocks.at(-1);
    if (last?.type === type) last.items.push(parseInline(text));
    else blocks.push({ type, items: [parseInline(text)] });
  };
  const finishTopic = () => {
    close();
    if (topic) topic.text = topic.blocks.map(blockText).join(" ");
  };

  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    let m: RegExpExecArray | null;
    if ((m = /^# (.+)/.exec(line))) {
      guide.title = m[1];
    } else if ((m = /^## (.+)/.exec(line))) {
      finishTopic();
      topic = null;
      guide.categories.push({ id: topicId(m[1]), title: m[1], topics: [] });
      blocks = [];
    } else if ((m = /^### (.+)/.exec(line))) {
      finishTopic();
      const category = guide.categories.at(-1);
      if (!category) throw new Error(`«${m[1]}» no está en una categoría`);
      topic = {
        id: topicId(m[1]),
        title: m[1],
        keys: [],
        blocks: [],
        category: category.id,
        text: "",
      };
      category.topics.push(topic);
      blocks = topic.blocks;
    } else if (topic && (m = /^Claves: (.+)/.exec(line))) {
      topic.keys = m[1]
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
    } else if ((m = /^- (.+)/.exec(line))) {
      item("lista", m[1]);
    } else if ((m = /^\d+\. (.+)/.exec(line))) {
      item("pasos", m[1]);
    } else if ((m = /^> ?(.*)/.exec(line))) {
      if (paragraph.length) close();
      if (m[1]) note.push(m[1]);
    } else if (!line.trim()) {
      close();
    } else {
      if (note.length) close();
      paragraph.push(line.trim());
    }
  }
  finishTopic();
  return guide;
}

export type SearchResult = {
  topic: Topic;
  /** A piece of the text where the search appears (or the start of the topic) */
  excerpt: string;
};

/** Words of the search, without accents; one-letter ones are ignored. */
export const searchWords = (query: string) =>
  plainText(query)
    .split(/[^a-z0-9ñ⌘]+/)
    .filter((p) => p.length > 1);

/**
 * Topics that have every word (in the title, the keywords or the text), first those that have them in
 * the title and then in the keywords.
 */
export function search(guide: Guide, query: string): SearchResult[] {
  const words = searchWords(query);
  if (!words.length) return [];
  const results: (SearchResult & { score: number })[] = [];
  for (const c of guide.categories)
    for (const topic of c.topics) {
      const title = plainText(topic.title);
      const keys = plainText(topic.keys.join(" · "));
      const text = plainText(topic.text);
      let score = 0;
      let all = true;
      for (const p of words) {
        const here =
          (title.includes(p) ? 5 : 0) +
          (keys.includes(p) ? 3 : 0) +
          (text.includes(p) ? 1 : 0);
        if (!here) all = false;
        score += here;
      }
      if (!all) continue;
      results.push({
        topic,
        excerpt: snippet(topic.text, words),
        score,
      });
    }
  return results
    .sort((a, b) => b.score - a.score)
    .map(({ topic, excerpt }) => ({ topic, excerpt }));
}

/** About 140 characters around the first word found, cut at spaces. */
export function snippet(text: string, words: string[], maxLength = 140) {
  const plain = plainText(text);
  const at = Math.min(
    ...words.map((p) => plain.indexOf(p)).filter((i) => i >= 0),
    Infinity,
  );
  if (!Number.isFinite(at) || at < maxLength / 2)
    return text.length > maxLength
      ? `${text.slice(0, text.lastIndexOf(" ", maxLength))}…`
      : text;
  const start = text.indexOf(" ", at - maxLength / 3) + 1;
  const end = text.lastIndexOf(" ", start + maxLength);
  return `…${text.slice(start, end > start ? end : undefined)}${end > start && end < text.length ? "…" : ""}`;
}

/** Splits a text into spans, marking the ones that match a searched word. */
export function highlight(text: string, words: string[]) {
  const plain = plainText(text);
  const marks = new Array<boolean>(text.length).fill(false);
  for (const p of words) {
    let i = plain.indexOf(p);
    while (i >= 0) {
      marks.fill(true, i, i + p.length);
      i = plain.indexOf(p, i + p.length);
    }
  }
  const spans: { text: string; marked: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = spans.at(-1);
    if (last && last.marked === marks[i]) last.text += text[i];
    else spans.push({ text: text[i], marked: marks[i] });
  }
  return spans;
}
