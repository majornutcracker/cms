/**
 * Editable text with minimal formatting and no HTML. What is stored is plain text; the site turns it into
 * components (never into innerHTML), so content cannot inject code.
 *
 * - Highlight: `**text**`. Each site decides how it looks (an accent color in a title, bolder text in a
 *   paragraph…).
 * - Formatted body (limited Markdown): paragraphs separated by a blank line, lists with «- » at the start
 *   of each line, and links `[text](destination)`.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "highlight"; text: string }
  | { kind: "link"; text: string; href: string };

export type Block =
  { kind: "paragraph"; parts: Inline[] } | { kind: "list"; items: Inline[][] };

/**
 * Allowed link destinations: pages and anchors of the site, https, mail, phone and WhatsApp
 * (`whatsapp:<message>`).
 */
export const LINK_DESTINATION =
  /^(\/(?!\/)[\w\-/]*|#[\w-]+|https:\/\/\S+|mailto:\S+|tel:\+?[\d\s]+|whatsapp:[a-z]+)$/;

/** Splits `**highlighted**` text from the rest. An unclosed `**` stays as text. */
export function highlights(text: string): Inline[] {
  const parts: Inline[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let from = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > from)
      parts.push({ kind: "text", text: text.slice(from, m.index) });
    parts.push({ kind: "highlight", text: m[1] });
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push({ kind: "text", text: text.slice(from) });
  return parts;
}

/** One line with highlights and `[text](destination)` links. A link to a disallowed destination stays as text. */
export function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  // The text never holds brackets and the destination never holds brackets or parentheses: every
  // attempt stops at the next one, so a long run of «[» or «](» costs linear time, not quadratic
  const re = /\[([^[\]]+)\]\(([^()[\]\s]+)\)/g;
  let from = 0;
  for (const m of text.matchAll(re)) {
    if (!LINK_DESTINATION.test(m[2])) continue;
    if (m.index > from) parts.push(...highlights(text.slice(from, m.index)));
    parts.push({ kind: "link", text: m[1], href: m[2] });
    from = m.index + m[0].length;
  }
  if (from < text.length) parts.push(...highlights(text.slice(from)));
  return parts;
}

/** Formatted body: paragraphs and lists. */
export function blocks(body: string): Block[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b): Block => {
      const lines = b.split("\n").map((l) => l.trim());
      if (lines.every((l) => l.startsWith("- ")))
        return { kind: "list", items: lines.map((l) => inline(l.slice(2))) };
      return { kind: "paragraph", parts: inline(lines.join(" ")) };
    });
}

/** Text without marks, for attributes (alt, aria-label) and for counting characters. */
export const plainText = (text: string) =>
  text
    .replace(/\[([^[\]]+)\]\([^()[\]\s]+\)/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1");
