# @majornutcracker/cms

Core of the content panel, with no platform in it. A site defines its sections and documents with these
building blocks, and mounts the API on its platform through an adapter (for Cloudflare,
`@majornutcracker/cms-cloudflare`).

| Subpath            | What it has                                                                                                                                                                                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/schema`          | zod building blocks (`line`, `body`, `key`, `icon`, `photo`, `sectionFields`, `destination`, `button`, `whatsappMessage`), text with highlights and limited Markdown, variables, migrations, dates, the promotion, and collections (`collection`, `addressFrom`, `markdownBlocks`) |
| `/server`          | The editor's API (`createCmsApi`) and the site's read API (`createPublicApi`) as `Request → Response` handlers over ports                                                                                                                                                          |
| `/site`            | What makes a site editable: `<EditablePage>`, `<E>`, `EditableRegion`, `useItems`, `useWidget`, the editing contexts and `createContentStore` (`pinDocuments` and sync with `/api/contenido/versiones`)                                                                            |
| `/editor`          | The whole content panel (`startPanel`), configured by the site with an `EditorConfig`, plus its logic modules                                                                                                                                                                      |
| `/editor/canvas`   | The canvas shell (`startCanvas`): the iframe that paints the site's pages inside the panel                                                                                                                                                                                         |
| `/editor/panel`    | Building blocks for a site's own settings: `SidePanel`, `TextField`, `ButtonEditor`, `CollapsibleCard`, `showSharedInfo` and `useEditor` (a read-only view: documents, errors, selection and route)                                                                                |
| `/editor/tutorial` | The parser and search of the panel's guide (Markdown)                                                                                                                                                                                                                              |
| `/styles.css`      | The panel's styles, precompiled: `panel-*` tokens, page base, the phone type scale and the editor's utilities                                                                                                                                                                      |
| `/theme.css`       | The `panel-*` tokens and base as Tailwind 4 source, for a site's own settings components                                                                                                                                                                                           |

## Ports

The handlers only see these interfaces (`src/server/ports.ts`):

- `Store`: documents, promotion, images (`images`: base64, or bytes from
  object storage) and the entries of the collections (`entries`).
- `Identity`: `whoIs(request) → email | null`.
- `Deployer`: `deploy()`, to rebuild the site after a publication.
- `Background`: keeps a task running after the response (`waitUntil` on Workers).

## Configuration

`createCmsApi(config: CmsConfig)` takes the site's documents (id, name, kind, route, zod schema and initial
content), its schema version, its `migrate` function, an optional `beforePublish` and, if it uses the promotion module, its
schemas built with the site's destinations (`createPromotionSchemas`). `createPublicApi({ timeZone })`
only needs the site's time zone. Both take the site's `collections`, if it has any
(see [Collections](https://github.com/majornutcracker/cms/blob/main/docs/collections.md)).

## Data contract

The JSON keys of the stored documents and of the API responses (`texto`, `destino`, `publicadoEn`…), the
metadata the editor reads (`maxCaracteres`, `multilinea`) and the messages users see are Spanish, as the
first site stored them. Validation messages (`setSchemaMessages`) and server messages
(`CmsConfig.messages`) can be replaced; the default is Spanish. The zod locale is the site's choice.

## The site: `/site`

A site renders its sections with its own components and marks what can be edited. On the published site
these marks add nothing to the HTML: the hooks only act under an `EditingContext` provider, which only the
editor's canvas sets.

- `<EditablePage docId sections>`: the sections of a page, with a function that paints each one. On the
  site, the visible ones without their hidden parts (`publishedSection`); in the canvas, all of them,
  selectable. `recover` (the store's `discardDownloaded`) goes back to the build's copy if one breaks.
- `<E c="field">`: an editable text, with the field's path relative to its section (`titulo`,
  `` `items.${i}.texto` ``).
- `useItems()`: `{...item("items", i)}` on each element of a list (move, duplicate, hide, remove).
- `useWidget()(path, type)`: marks a widget of the header or the footer (a menu button, the ribbon).
- `EditableRegion`: the header or the footer as a selectable region.
- `EditBase`, `FrameContext`, `PromotionContext`: the document and path of a section, whether the header
  and footer show, and whether the promotion popup shows.
- `createContentStore(options)`: the site's content store. It starts from the build's copy, downloads
  only what changed (`GET /api/contenido/versiones`) and `pinDocuments` lets the canvas paint the
  editor's drafts.

## The editor: `/editor`

The panel knows nothing about a site. Everything specific comes through one `EditorConfig`
(`src/editor/config.ts`): brand, `storagePrefix` of the drafts in localStorage (never change it once in
use: the drafts of the people who edit live under it), locale and time zone, documents and their schemas,
`migrate`, frames (header-and-footer pages), shared info and its variables, WhatsApp messages, section
types (names, JSON schemas, gallery, variants, examples, optional and fixed parts, layout options),
widgets, labels, icons, photos, optional modules (`promotion`, `seo`, `tutorial`), the site's own
settings components (`settings.Region`, `settings.Widget`, `settings.sections`) and the example texts
(`copy`). Only the brand, `storagePrefix`, time zone, documents, schemas, `migrate` and the section types
are required.

A client app needs two entries:

```ts
// src/main.tsx: the panel (index.html)
import { startPanel } from "@majornutcracker/cms/editor";
import "./styles.css";

startPanel({
  brand,
  tutorial: () => import("./guide").then((m) => m.guide), // optional
  load: () => import("./cms.config").then((m) => m.config),
});
```

```ts
// src/canvas/main.tsx: the canvas (lienzo.html), with the site's own code
import "@site/styles/global.css";
import { startCanvas } from "@majornutcracker/cms/editor/canvas";

startCanvas(config, {
  Router, // a MemoryRouter at `route`
  Routes, // the site's routes
  pinDocuments, // from the site's content store
  SectionPreview, // a section alone (gallery thumbnails)
  Empty, // a page without sections
  Frame, // a header-and-footer page (only with `frames`)
  PromotionDialog, // the site's promotion popup (only with the promotion module)
});
```

The panel's stylesheet comes precompiled: import it and the panel needs no Tailwind of its own.

```css
@import "@majornutcracker/cms/styles.css";
```

If the site writes its own settings components with Tailwind 4, build them with the panel's tokens
(`bg-panel-sheet`, `text-panel-gray`…) from `theme.css`:

```css
@import "tailwindcss";
@import "@majornutcracker/cms/theme.css";
@import "@majornutcracker/cms/styles.css";
@source "./cms"; /* the site's settings components */
```

The panel is built with `@majornutcracker/design-system-react`, and the `panel-*` tokens point to its
tokens (`--mn-*`). DM Sans (400, 500 and 600) and Sora (600) are loaded by the client. The «Powered by
Majornutcracker» logo comes from `https://cdn.majornutcracker.com`: allow it in `img-src` if the panel sends
a Content-Security-Policy.

Each person chooses the panel's theme (light, dark or the system's) in the account menu. For the site's own
settings to follow it, use the `panel-*` tokens: `bg-panel-bg`, not `bg-white`. `brand.LogoDark` is the logo for
the dark theme; without it, `Logo` goes on a white plate.

The editor never imports from a site: a
component it needs from the site (the promotion popup, a section thumbnail) comes through the canvas entry
or the configuration. ESLint enforces it (`no-restricted-imports`).

### Adding a section type or a widget

The core does not change. A section type needs its schema and component in the site and its entries in
the configuration (`sections.names`, `sections.gallery`, and, as needed, `examples`, `variants`,
`columns`, `withAlignment`, `settings.sections`…); the editor reads its optional parts, limits and initial
value from the JSON schema. A widget needs its mark in the site (`useWidget`), its name in
`widgets.names` (and its list in `widgets.lists`, if it is a button of a list) and its settings in
`settings.Widget`.

## Language

Identifiers, comments, the canvas's `ed-*` classes, the `data-ed-*` attributes the site and the canvas
share (`data-ed-list`, `data-ed-index`, `data-ed-hidden`…) and this README are in English. What the
people who edit see (labels, buttons, messages) is Spanish and stays as it is, and so is the data
contract above: the data keys and the API bodies, the API routes (`/api/documentos`…), the document kinds
(`pagina`, `layout`…), the destination prefixes (`whatsapp:`, `contacto:`) and the localStorage keys.

## Tests

`yarn test` runs the generic ones with a minimal demo configuration (`src/editor/fixtures/config.ts`,
prefix `demo-cms:`). Tests that need a real site's documents live in that site's app.
