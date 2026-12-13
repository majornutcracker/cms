/**
 * A page built from its document: its visible sections, in order. In the editor's canvas every
 * section (hidden ones too) goes inside the editor's wrapper, with its path in the document.
 */
import { Component, useContext, useEffect, type ReactNode } from "react";
import { EditBase, EditingContext } from "@majornutcracker/cms/site";
import { discardDownloaded, page, seo, useContent } from "../content/store.ts";
import type { Section } from "../content/schema.ts";
import { SectionView } from "../sections/index.tsx";

/** Title and description of the route, from the `seo` document. */
export function usePageMeta(route: string | null) {
  const s = seo();
  const meta = route ? s.paginas.find((p) => p.ruta === route) : undefined;
  const title = meta?.titulo ?? s.noEncontrada.titulo;
  const description = meta?.descripcion;
  useEffect(() => {
    document.title = title;
    if (description)
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute("content", description);
  }, [title, description]);
}

/** The section as it is published: without its hidden parts (`ocultos`) and hidden list elements. */
function published(s: Section): Section {
  const copy = { ...s } as Record<string, unknown>;
  for (const [k, v] of Object.entries(copy))
    if (Array.isArray(v))
      copy[k] = v.filter(
        (x) => !(x && typeof x === "object" && "visible" in x && !x.visible),
      );
  for (const field of s.ocultos ?? []) delete copy[field];
  return copy as Section;
}

/** If a section breaks with downloaded content, the site goes back to its build copy. */
class Fallback extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(error: unknown) {
    if (discardDownloaded()) this.setState({ error: false });
    else console.error(error);
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

export function DocumentPage({ id, route }: { id: string; route: string }) {
  useContent();
  usePageMeta(route);
  const editing = useContext(EditingContext);
  const doc = page(id);
  if (editing && !doc.secciones.length) return <editing.Empty docId={id} />;
  return (
    <Fallback>
      {editing
        ? doc.secciones.map((s, i) => (
            <editing.Wrapper key={s.id} docId={id} section={s} index={i}>
              <EditBase.Provider value={{ docId: id, base: `secciones.${i}` }}>
                <SectionView section={s} />
              </EditBase.Provider>
            </editing.Wrapper>
          ))
        : doc.secciones
            .filter((s) => s.visible)
            .map((s) => <SectionView key={s.id} section={published(s)} />)}
    </Fallback>
  );
}
