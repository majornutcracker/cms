# Configuration

Three objects describe a site to the CMS. They share the documents and schemas, so keep those in one
module the site, the panel and the Pages Functions all import (see the [example](../examples)).

| Object                      | Where                                                                    | Used by                  |
| --------------------------- | ------------------------------------------------------------------------ | ------------------------ |
| `EditorConfig`              | `/editor`, passed to `startPanel` and `startCanvas`                      | the panel and its canvas |
| `CanvasConfig`              | `/editor/canvas`, second argument of `startCanvas`                       | the canvas               |
| `CmsConfig`, `PublicConfig` | `/server`, passed to the APIs (`createPagesCms`, `createPagesPublicApi`) | the APIs                 |

Texts in these objects are what editors see, in the site's language (the panel's own texts are Spanish).

## `EditorConfig`

Definition: [`packages/cms/src/editor/config.ts`](../packages/cms/src/editor/config.ts). A small
example: [`examples/editor/src/cms.config.ts`](../examples/editor/src/cms.config.ts).

**Required**: `brand`, `storagePrefix`, `timeZone`, `documents`, `schemaOf`, `migrate` and, in
`sections`, `names`, `jsonSchema` and `gallery`. The rest is optional: a site declares what it uses, and
the panel leaves out what it does not (without `sharedInfo` there is no «Información compartida»
button; without `contacts` or `whatsappMessages`, buttons do not offer them).

| Field                | What it is                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `brand`              | `{ name, Logo }`: the logo in the panel's bar and the name in the guide                                                                                   |
| `storagePrefix`      | Prefix of the panel's `localStorage` keys (drafts). **Never change it once people edit**: their drafts live under it                                      |
| `locale`, `timeZone` | Dates and numbers in the panel. `locale` is `es` by default                                                                                               |
| `documents`          | `{ id, name, kind, route }` of every document                                                                                                             |
| `schemaOf(id)`       | The zod schema of a document: the panel validates drafts with it, as the API does when publishing                                                         |
| `migrate(id, doc)`   | Brings an older document to the current schema ([migrations.md](./migrations.md))                                                                         |
| `homeDocument`       | The page the panel opens. Default: the first page of `documents`                                                                                          |
| `canvasUrl`          | The canvas page (the HTML entry that calls `startCanvas`). Default `/lienzo.html`                                                                         |
| `frames`             | Header-and-footer pages: `{ id, name, route, brand }` per layout document. `route` is a canvas route (`/_marco/<brand>`) that `CanvasConfig.Frame` paints |
| `notDestinations`    | Pages a button cannot lead to (a 404 page)                                                                                                                |
| `sharedInfo`         | «Información compartida»: its document, its variables (`{ key, name, field?, fields?, help }`) and how to compute their values                            |
| `whatsappMessages`   | The shared WhatsApp messages (`mensajes` of the shared document) and their names                                                                          |
| `contacts`           | Destinations that use the shared information (`contacto:correo`) and what each does                                                                       |
| `anchorReferences`   | Other documents that store a section's anchor (a navigation): renaming the section updates them                                                           |
| `sections`           | The section types and how the editor treats them (below)                                                                                                  |
| `widgets`            | Widgets of the header and footer: `names` per type, `lists` of buttons, `newInList`, `footerTypes`, `hosts`                                               |
| `labels`             | Names of fields (`fields`), list elements (`items`), settings, parents, yes/no options and changes                                                        |
| `icons`              | The site's icon files, the catalog offered to choose and `fromSite`. Empty if the site has none                                                           |
| `photos`             | The site's photo keys, their URL and which section types each fits. Photos are chosen, not uploaded                                                       |
| `modules`            | Optional tabs: `promotion` (the site's popup), `seo` (titles and descriptions per route) and `tutorial` (a guide in Markdown, loaded on demand)           |
| `settings`           | The site's own components in the side panel: `Region` (a header or footer), `Widget`, and per section type in `sections`                                  |
| `copy`               | Example texts of the site in the panel (a custom message, an external link, searches, the time zone's name)                                               |

### `sections`

| Field                                                | What it is                                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `names`                                              | Name of each type                                                                                                   |
| `jsonSchema(type)`                                   | The JSON schema of a type (`toJsonSchema(zodSchema)`): the editor reads optional parts, limits and defaults from it |
| `basic`                                              | Types that come with their example text when added                                                                  |
| `fixedOnPage`                                        | Types fixed on their page: they move and hide, but are not created, duplicated or deleted                           |
| `variants`, `defaultVariant`, `variantField`         | Variants of a type and how to read and set them                                                                     |
| `gallery`                                            | The «Agregar sección» gallery, by groups                                                                            |
| `examples`                                           | Example content of each basic type                                                                                  |
| `partValues`                                         | Content an optional part comes with when it is added back                                                           |
| `whatsappButton`                                     | Example of a WhatsApp button                                                                                        |
| `notParts`, `hiddenKeys`                             | Fields that are not visible parts (identity, visibility, design), and keys settings never show                      |
| `notWithVariant`, `fixedParts`, `completeOnVariant`  | Parts per variant, required parts and what a variant needs                                                          |
| `models`                                             | The repository's copy of the pages: models for new sections                                                         |
| `withAlignment`, `columns`, `photoSide`, `itemWidth` | Layout options per type                                                                                             |
| `ownSettingsOnly`                                    | Types whose settings are only the site's own (`settings.sections`)                                                  |

Defaults: `basic` is the types in `examples`; `notParts` and `hiddenKeys` are the section's identity and
visibility (`id`, `tipo`, `visible`, `ocultos`; and `variante` in `notParts`); `whatsappButton` uses the
first shared message; the others are empty.

### Settings components

`settings.Region`, `settings.Widget` and `settings.sections[type]` are the site's React components in the
side panel. Build them with `/editor/panel`:

| Export            | What it is                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `SidePanel`       | The side panel's frame, with its `label`                                                      |
| `TextField`       | A text field bound to a document `path`, with its limit and the variables                     |
| `ButtonEditor`    | A button's text and destination (a page, a section, a link, WhatsApp, contact), or a dropdown |
| `CollapsibleCard` | A card that opens, with move up, move down and remove                                         |
| `useEditor()`     | A read-only view of the editor: `docs`, `errors`, `selection`, `route`                        |
| `showSharedInfo`  | Opens «Información compartida»                                                                |

Fields write through their `path`; settings components never change the editor's state directly.

## `CanvasConfig`

What the canvas needs from the site's code ([`examples/editor/src/canvas/main.tsx`](../examples/editor/src/canvas/main.tsx)):

| Field             | What it is                                                                |
| ----------------- | ------------------------------------------------------------------------- |
| `Router`          | A router at a route (a `MemoryRouter`), around the page                   |
| `Routes`          | The site's routes                                                         |
| `pinDocuments`    | The site store's `pinDocuments`: paints the pages with the panel's drafts |
| `Frame`           | A header-and-footer page. Only with `frames`                              |
| `SectionPreview`  | A section alone, for the gallery's thumbnails                             |
| `Empty`           | A page without sections, with a button that opens the gallery (`onAdd`)   |
| `PromotionDialog` | The site's popup. Only with the promotion module                          |

## `CmsConfig` and `PublicConfig`

Definition: [`packages/cms/src/server/config.ts`](../packages/cms/src/server/config.ts).

| Field                   | What it is                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `documents`             | `{ id, name, kind, route, schema, initial }`: the zod schema validates a publication; `initial` is the repository's copy   |
| `schemaVersion`         | The current version of the documents' structure                                                                            |
| `migrate`               | The same function as the panel's                                                                                           |
| `beforePublish`         | Optional: changes a document right before it is stored (a date)                                                            |
| `promotion`             | Optional: the schemas of the promotion module (`createPromotionSchemas(destination)`). Without them, its routes answer 404 |
| `collections`           | Optional, in both: the site's [collections](./collections.md). Without them, their routes answer 404                       |
| `messages`              | Optional: replaces the API's messages (Spanish by default)                                                                 |
| `PublicConfig.timeZone` | The site's time zone: a promotion element shows until the end of its last day there                                        |

Validation messages of the schema building blocks can be replaced with `setSchemaMessages`.
