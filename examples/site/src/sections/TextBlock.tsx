import { E } from "@majornutcracker/cms/site";
import type { SectionOf } from "../content/schema.ts";
import { Body, Line } from "../components/RichText.tsx";

/** «Texto»: a title and a formatted body. */
export function TextBlock({ s }: { s: SectionOf<"texto"> }) {
  return (
    <section id={s.id} className="section" aria-labelledby={`${s.id}-title`}>
      <div className="container narrow">
        <h2 id={`${s.id}-title`}>
          <E c="titulo">
            <Line text={s.titulo} />
          </E>
        </h2>
        <E c="cuerpo" block>
          <div className="body">
            <Body text={s.cuerpo} />
          </div>
        </E>
      </div>
    </section>
  );
}
