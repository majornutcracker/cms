/**
 * The body of an entry: Markdown with a closed set of formats, turned into blocks that the site paints
 * with its own components. Never into HTML: what is not in the set (raw HTML, code, a link to a disallowed
 * destination) stays as its text, so content cannot inject code.
 *
 * Formats: two levels of headings, paragraphs, bold, italics, lists, quotes, links, images and dividers.
 */
import type { Nodes, PhrasingContent, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { LINK_DESTINATION } from "./text.ts";

export type MarkdownInline =
  | { kind: "text"; text: string }
  | { kind: "strong"; children: MarkdownInline[] }
  | { kind: "emphasis"; children: MarkdownInline[] }
  | { kind: "link"; href: string; children: MarkdownInline[] }
  | { kind: "break" };

/** An item of a list, with the list inside it if it has one. */
export type MarkdownItem = { children: MarkdownInline[]; list?: MarkdownList };

export type MarkdownList = {
  kind: "list";
  ordered: boolean;
  items: MarkdownItem[];
};

export type MarkdownImage = {
  kind: "image";
  /** Id of the uploaded image */
  id: string;
  alt: string;
  /** Its size, so that the page does not jump while it loads */
  width: number;
  height: number;
  /** The text under it */
  caption?: string;
};

export type MarkdownBlock =
  /** Levels 2 and 3: the page's h1 is the title of the entry */
  | { kind: "heading"; level: 2 | 3; children: MarkdownInline[] }
  | { kind: "paragraph"; children: MarkdownInline[] }
  | MarkdownList
  | { kind: "quote"; blocks: MarkdownBlock[] }
  | MarkdownImage
  | { kind: "divider" };

/** An uploaded image in the text: `![alt](imagen:<id>/<width>x<height> "caption")`. */
const IMAGE = /^imagen:([a-f0-9]{32})\/([1-9]\d{0,3})x([1-9]\d{0,3})$/;

/** The destination of an uploaded image in the text. */
export const imageDestination = (id: string, width: number, height: number) =>
  `imagen:${id}/${width}x${height}`;

const text = (value: string): MarkdownInline => ({ kind: "text", text: value });

/** The inline formats of some nodes; whatever is not one of them gives its text. */
function inline(nodes: Nodes[]): MarkdownInline[] {
  return nodes.flatMap((n): MarkdownInline[] => {
    switch (n.type) {
      case "strong":
      case "emphasis":
        return [{ kind: n.type, children: inline(n.children) }];
      case "link":
        return LINK_DESTINATION.test(n.url)
          ? [{ kind: "link", href: n.url, children: inline(n.children) }]
          : inline(n.children);
      case "break":
        return [{ kind: "break" }];
      case "image":
      case "imageReference":
        return n.alt ? [text(n.alt)] : [];
      default:
        if ("children" in n) return inline(n.children);
        // A line break in the source is a space, as in any Markdown
        return "value" in n ? [text(n.value.replace(/\n/g, " "))] : [];
    }
  });
}

function image(n: PhrasingContent): MarkdownImage | null {
  const found = n.type === "image" ? IMAGE.exec(n.url) : null;
  if (n.type !== "image" || !found) return null;
  return {
    kind: "image",
    id: found[1],
    alt: n.alt ?? "",
    width: Number(found[2]),
    height: Number(found[3]),
    ...(n.title ? { caption: n.title } : {}),
  };
}

const isBlank = (parts: MarkdownInline[]) =>
  parts.every(
    (p) => p.kind === "break" || (p.kind === "text" && !p.text.trim()),
  );

/** A paragraph. Its images are blocks of their own, and split the text around them. */
function paragraph(nodes: PhrasingContent[]): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let pending: PhrasingContent[] = [];
  const flush = () => {
    const children = inline(pending);
    if (!isBlank(children)) blocks.push({ kind: "paragraph", children });
    pending = [];
  };
  for (const n of nodes) {
    const found = image(n);
    if (!found) {
      pending.push(n);
      continue;
    }
    flush();
    blocks.push(found);
  }
  flush();
  return blocks;
}

function list(n: Extract<RootContent, { type: "list" }>): MarkdownList {
  return {
    kind: "list",
    ordered: !!n.ordered,
    items: n.children.map((item) => {
      const children: MarkdownInline[] = [];
      let nested: MarkdownList | undefined;
      for (const c of item.children) {
        if (c.type === "list") {
          const inner = list(c);
          if (nested) nested.items.push(...inner.items);
          else nested = inner;
          continue;
        }
        const parts = inline([c]);
        if (children.length && parts.length) children.push({ kind: "break" });
        children.push(...parts);
      }
      return { children, ...(nested ? { list: nested } : {}) };
    }),
  };
}

function blocksOf(nodes: RootContent[]): MarkdownBlock[] {
  return nodes.flatMap((n): MarkdownBlock[] => {
    switch (n.type) {
      case "heading":
        return [
          {
            kind: "heading",
            level: n.depth <= 2 ? 2 : 3,
            children: inline(n.children),
          },
        ];
      case "paragraph":
        return paragraph(n.children);
      case "list":
        return [list(n)];
      case "blockquote":
        return [{ kind: "quote", blocks: blocksOf(n.children) }];
      case "thematicBreak":
        return [{ kind: "divider" }];
      default: {
        const children = inline([n]);
        return isBlank(children) ? [] : [{ kind: "paragraph", children }];
      }
    }
  });
}

/** The body of an entry, in blocks. */
export const markdownBlocks = (body: string) =>
  blocksOf(fromMarkdown(body).children);

/** The images used in the body of an entry. */
export function markdownImages(body: string): string[] {
  const ids = (blocks: MarkdownBlock[]): string[] =>
    blocks.flatMap((b) =>
      b.kind === "image" ? [b.id] : b.kind === "quote" ? ids(b.blocks) : [],
    );
  return [...new Set(ids(markdownBlocks(body)))];
}
