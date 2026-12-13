/** Section type → the component that paints it. */
import type { ComponentType } from "react";
import type { Section, SectionOf, SectionType } from "../content/schema.ts";
import { Cards } from "./Cards.tsx";
import { Hero } from "./Hero.tsx";
import { TextBlock } from "./TextBlock.tsx";

const components: { [T in SectionType]: ComponentType<{ s: SectionOf<T> }> } = {
  portada: Hero,
  texto: TextBlock,
  lista: Cards,
};

/** One section, as on its page (the editor also paints it alone, in the gallery). */
export function SectionView({ section }: { section: Section }) {
  const C = components[section.tipo] as ComponentType<{ s: Section }>;
  return <C s={section} />;
}
