import { E, useItems } from "@majornutcracker/cms/site";
import type { SectionOf } from "../content/schema.ts";
import { Line } from "../components/RichText.tsx";

/** «Lista»: a title and cards. In the editor each card can be moved, duplicated, hidden or removed. */
export function Cards({ s }: { s: SectionOf<"lista"> }) {
  const item = useItems();
  return (
    <section id={s.id} className="section" aria-labelledby={`${s.id}-title`}>
      <div className="container">
        <h2 id={`${s.id}-title`}>
          <E c="titulo">
            <Line text={s.titulo} />
          </E>
        </h2>
        <ul className="cards">
          {s.items.map((it, i) => (
            <li key={i} className="card" {...item("items", i)}>
              <h3>
                <E c={`items.${i}.titulo`}>
                  <Line text={it.titulo} />
                </E>
              </h3>
              <p>
                <E c={`items.${i}.texto`}>
                  <Line text={it.texto} />
                </E>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
