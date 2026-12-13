import { E } from "@majornutcracker/cms/site";
import type { SectionOf } from "../content/schema.ts";
import { Action } from "../components/Action.tsx";
import { Line } from "../components/RichText.tsx";

/** «Portada»: the page's h1, a short text and an optional button. */
export function Hero({ s }: { s: SectionOf<"portada"> }) {
  return (
    <section id={s.id} className="hero" aria-labelledby={`${s.id}-title`}>
      <div className="container">
        {s.antetitulo !== undefined && (
          <p className="eyebrow">
            <E c="antetitulo">
              <Line text={s.antetitulo} />
            </E>
          </p>
        )}
        <h1 id={`${s.id}-title`}>
          <E c="titulo">
            <Line text={s.titulo} />
          </E>
        </h1>
        <p className="lead">
          <E c="texto">
            <Line text={s.texto} />
          </E>
        </p>
        {s.boton && (
          <Action to={s.boton.destino} className="button">
            <E c="boton.texto">
              <Line text={s.boton.texto} />
            </E>
          </Action>
        )}
      </div>
    </section>
  );
}
