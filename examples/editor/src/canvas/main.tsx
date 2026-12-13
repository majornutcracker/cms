/**
 * The canvas (lienzo.html): the site's pages, painted with the panel's drafts inside an iframe. The
 * shell is @majornutcracker/cms's; the styles, routes and components are the site's own.
 */
import "@site/styles.css";
import { MemoryRouter } from "react-router-dom";
import { startCanvas } from "@majornutcracker/cms/editor/canvas";
import { pinDocuments } from "@site/content/store.ts";
import type { Section } from "@site/content/schema.ts";
import { SiteRoutes } from "@site/routes.tsx";
import { SectionView } from "@site/sections/index.tsx";
import { config } from "../cms.config.ts";
import { Empty } from "./Empty.tsx";
import { Frame } from "./Frame.tsx";

startCanvas(config, {
  Router: ({ route, children }) => (
    <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
  ),
  Routes: SiteRoutes,
  pinDocuments,
  Frame,
  // The site's sections use router links: the gallery thumbnail brings its own router
  SectionPreview: ({ section }) => (
    <MemoryRouter>
      <SectionView section={section as Section} />
    </MemoryRouter>
  ),
  Empty,
  // This example has no promotion popup («Avisos»)
  PromotionDialog: () => null,
});
