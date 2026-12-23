/** A page built from its document. `EditablePage` paints its sections, on the site and in the canvas. */
import { useEffect } from "react";
import { EditablePage } from "@majornutcracker/cms/site";
import { discardDownloaded, page, seo, useContent } from "../content/store.ts";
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

export function DocumentPage({ id, route }: { id: string; route: string }) {
  useContent();
  usePageMeta(route);
  return (
    <EditablePage
      docId={id}
      sections={page(id).secciones}
      // If a section breaks with downloaded content, the site goes back to its build copy
      recover={discardDownloaded}
    >
      {(section) => <SectionView section={section} />}
    </EditablePage>
  );
}
