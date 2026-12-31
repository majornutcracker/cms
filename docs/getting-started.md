# Getting started

How to make a React site editable with `@majornutcracker/cms`. The [example](../examples) is the
complete version of every step; this guide points to its files.

## How it fits together

- **The site** renders its pages from **documents** (JSON): a page is a list of **sections** of types the
  site defines. It ships a copy of its documents in its build and, in the browser, downloads what was
  published since.
- **The panel** is a separate app. It loads the documents, paints the site's own pages in a **canvas**
  (an iframe with the site's code) and lets people edit them in place. Drafts stay in the browser;
  **publishing** sends a document to the API, which validates it and stores it as a new version.
- **The API** has two halves: the editor's (write, behind a login) and the site's (read-only, public,
  cached). On Cloudflare they are two Pages projects sharing one D1 database; see
  [cloudflare.md](./cloudflare.md).

## 1. Install

```sh
yarn add @majornutcracker/cms zod react react-dom
yarn add @majornutcracker/cms-cloudflare   # the panel's and the site's Pages Functions
```

The panel looks like Majornutcracker's design system, which comes with the package
(`@majornutcracker/design-system-react`). It needs two fonts that the client loads: DM Sans (400, 500 and 600) and Sora (600), for example from `@fontsource/dm-sans` and `@fontsource/sora`.

The panel shows a «Powered by Majornutcracker» logo from the organization's CDN. If your panel sends a
Content-Security-Policy, allow it: `img-src 'self' https://cdn.majornutcracker.com`. Without it the logo is
replaced by its text; nothing else changes.

The panel has a light and a dark theme, chosen in the account menu. If your logo is not readable on a dark
background, give a version of it in `brand.LogoDark`; without one, the panel puts `brand.Logo` on a white plate.

## 2. Define the documents

With zod and the building blocks of `@majornutcracker/cms/schema` (`line`, `body`, `button`,
`destination`, `sectionFields`…). See
[`examples/site/src/content/schema.ts`](../examples/site/src/content/schema.ts).

```ts
import { z } from "zod";
import {
  button,
  destination,
  line,
  sectionFields,
} from "@majornutcracker/cms/schema";

const to = destination({ whatsappMessages: ["general"], contacts: ["correo"] });

export const hero = z.object({
  ...sectionFields, // id, tipo, visible, ocultos
  tipo: z.literal("portada"),
  titulo: line(80),
  texto: line(240),
  boton: button(to).optional(),
});

export const page = z.object({
  esquema: z.literal(1),
  secciones: z.array(z.discriminatedUnion("tipo", [hero /* , … */])),
});
```

Document and field keys are the stored **data contract** and are Spanish (`secciones`, `titulo`,
`destino`, `visible`, `ocultos`, `esquema`): the editor reads and writes them by name. Your section types
and their own fields can be named as you like.

List the documents — id, the name editors see, kind (`pagina`, `layout`, `general`, `legal`, `seo`) and
the route where each one is seen — with the JSON copy of each, and a migration function
([`documents.ts`](../examples/site/src/content/documents.ts)). Keep that module free of zod and React:
the site, the panel and the Pages Functions all import it.

## 3. Read the content in the site

```ts
// src/content/store.ts
import { createContentStore } from "@majornutcracker/cms/site";

const store = createContentStore({
  copy: INITIAL, // the build's copy of every document
  versions: {}, // the published version of that copy, if the build fetched it
  migrate,
  isValid, // a cheap shape check; the API already validated with zod
  storageKey: "my-site:content",
});

export const page = (id: string) => store.get<Page>(id);
export const useContent = store.useContent; // re-render when content changes
export const pinDocuments = store.pinDocuments; // for the canvas
```

Call `store.update()` once on load: it asks `GET /api/contenido/versiones` and downloads only the
documents that changed. Read content **when rendering** (never keep it in module constants), so that new
content and the panel's drafts show up.

## 4. Mark what is editable

In each section component ([`examples/site/src/sections`](../examples/site/src/sections)):

- wrap every text in `<E c="field">`, with the field's path relative to the section (`titulo`,
  `` `items.${i}.texto` ``, `boton.texto`);
- spread `item("items", i)` from `useItems()` on each element of a list (move, duplicate, hide, remove);
- in the header and footer, spread `widget(path, type)` from `useWidget()` on each widget (a menu
  button), and wrap the region in `<EditableRegion docId region>`.

And paint each page with `EditablePage`
([`DocumentPage.tsx`](../examples/site/src/components/DocumentPage.tsx)):

```tsx
<EditablePage
  docId={id}
  sections={page(id).secciones}
  recover={store.discardDownloaded}
>
  {(section) => <SectionView section={section} />}
</EditablePage>
```

On the site it paints the visible sections, without their hidden parts; in the canvas, all of them, each
one selectable. On the published site none of this adds anything to the HTML.

The site does not need zod in its bundle: import from your schema module only types (`import type`), and
take `createMigration`, the text and variable helpers and `isCustomMessage` from
`@majornutcracker/cms/schema`; the bundler leaves the schemas out.

## 5. The panel app

Two HTML entries in a Vite app ([`examples/editor`](../examples/editor)):

```ts
// src/main.tsx (index.html)
import { startPanel } from "@majornutcracker/cms/editor";
import "./styles.css"; // @import "@majornutcracker/cms/styles.css"; plus the font

startPanel({ brand, load: () => import("./cms.config").then((m) => m.config) });
```

```ts
// src/canvas/main.tsx (lienzo.html)
import "@site/styles.css";
import { startCanvas } from "@majornutcracker/cms/editor/canvas";

startCanvas(config, {
  Router,
  Routes,
  pinDocuments,
  SectionPreview,
  Empty,
  Frame, // only with `frames`
  PromotionDialog, // only with the promotion module
});
```

`@site` is an alias to the site's `src`: the canvas paints the site with its own components and styles.
`cms.config.ts` is the `EditorConfig` — documents, section types, labels, widgets, modules; only a few
fields are required, see [configuration.md](./configuration.md).

## 6. The APIs

Mount the read API in the site's project and the editor's API in the panel's project, one file per
route ([cloudflare.md](./cloudflare.md)). The editor's API needs a `CmsConfig`: the documents with their
zod schema and initial copy, the schema version and `migrate`.

## 7. Run it locally

See [examples/README.md](../examples/README.md): Vite for the site and the panel, and
`wrangler pages dev` for each project's functions with a shared local D1.
