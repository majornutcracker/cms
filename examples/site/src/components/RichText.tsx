/**
 * Editable text as the site paints it: variables replaced with the shared information («{correo}»),
 * `**highlights**` and, in a body, paragraphs, lists and links. Never as HTML.
 */
import {
  blocks,
  highlights,
  withVariables,
  type Inline,
} from "@majornutcracker/cms/schema";
import { general } from "../content/store.ts";
import { valuesOf } from "../content/variables.ts";
import { Action } from "./Action.tsx";

const withShared = (text: string) => withVariables(text, valuesOf(general()));

function Parts({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.kind === "highlight" ? (
      <strong key={i} className="highlight">
        {p.text}
      </strong>
    ) : p.kind === "link" ? (
      <Action key={i} to={p.href}>
        {p.text}
      </Action>
    ) : (
      p.text
    ),
  );
}

/** One line: variables and highlights. */
export function Line({ text }: { text: string }) {
  return <Parts parts={highlights(withShared(text))} />;
}

/** A formatted body: paragraphs, lists and links. */
export function Body({ text }: { text: string }) {
  return blocks(withShared(text)).map((b, i) =>
    b.kind === "list" ? (
      <ul key={i}>
        {b.items.map((item, j) => (
          <li key={j}>
            <Parts parts={item} />
          </li>
        ))}
      </ul>
    ) : (
      <p key={i}>
        <Parts parts={b.parts} />
      </p>
    ),
  );
}
