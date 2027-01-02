# Examples

A minimal site edited with `@majornutcracker/cms` and `@majornutcracker/cms-cloudflare`: «Café de
Ejemplo», a fictitious café. It tests the packages as a client would use them (from their `dist`) and is
the reference for the documentation.

It is two Cloudflare Pages projects that share one D1 database, as in production:

| Workspace        | Folder    | What it is                                                                                                                                                                                       |
| ---------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `example-site`   | `site/`   | The site: Vite, React 19 and React Router. It reads its content with `createContentStore` (the build copy, then `GET /api/contenido/versiones`) and serves `createPagesPublicApi` (read only).   |
| `example-editor` | `editor/` | The panel: `startPanel` in `index.html` and `startCanvas` in `lienzo.html`, which paints the site's pages with the site's own code (alias `@site` → `../site/src`). Its API is `createPagesCms`. |

In production the editor sits behind Cloudflare Access; locally its API lets you in as `DEV_EMAIL`, which
`.dev.vars` must set.

## What to look at

- `site/src/content/`: the documents (`documents/*.json`, their build copy), their zod schemas
  (`schema.ts`), the variables of the shared information (`variables.ts`) and the content store
  (`store.ts`). The editor and its API import them from here.
- `site/src/components/DocumentPage.tsx`: a page built from its document, with `EditablePage`.
- `site/src/components/Layout.tsx`: the header and the footer as `EditableRegion`s, the menu buttons as
  widgets (`useWidget`).
- `site/src/sections/`: three section types, with `<E>` on every editable text and `useItems` on the
  cards of the list.
- `site/src/content/collections.ts`: the news, a collection with two fields of its own. Its API is in
  `functions/api/entradas/` of each project.
- `editor/src/cms.config.ts`: the whole `EditorConfig`. `editor/src/canvas/main.tsx`: the canvas entry.
- `editor/functions/` and `site/functions/`: one file per route, each exporting one handler.

## Run it locally

From the repository's root (Node 22, Yarn 1):

```sh
yarn install
yarn build                 # the packages and both examples (wrangler serves their dist/)
```

Then, each in its own terminal:

```sh
yarn dev:site:api          # the site's functions on http://localhost:8788
yarn dev:editor:api        # the editor's functions on http://localhost:8789
yarn dev                   # the site on http://localhost:5180
yarn dev:editor            # the panel on http://localhost:5181
```

Start the two `dev:api` one after the other, not at the same time: both open the same local D1
(`.wrangler/state` at the root) and the second one fails with `SQLITE_BUSY` if they start together. They
use different inspector ports (9230 and 9231), so they can run side by side.

The Vite servers send `/api/*` to their functions. To change the editor's local user, copy
`editor/.dev.vars.example` to `editor/.dev.vars`.

Try it: open the panel, click a text in the canvas, change it, press Enter and «Publicar». Reload the site:
it downloads the published version (`/api/contenido/versiones`, then `/api/contenido/home/1`) and shows
it. The header and the footer are edited from «Encabezado y pie de página» in the page selector; the
phone and the email in the footer come from the shared information (`{telefono}`, `{correo}`).

To start over, delete `.wrangler/state` at the root and the panel's drafts (localStorage keys starting
with `example-cms:`).

## Deploy

The examples are not deployed. A real site follows the same shape:

1. One D1 database (`wrangler d1 create <name>`), its id in both `wrangler.toml`.
2. Two Pages projects, one per folder (root directory `examples/site` and `examples/editor`, so Pages
   finds each `functions/`), each building the packages it depends on first (for example
   `cd ../.. && yarn turbo run build --filter=example-site...`).
3. The editor's host behind a Cloudflare Access application, with `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`
   in its project, and optionally `DEPLOY_HOOK_URL` (the site's deploy hook) so each publication
   rebuilds the site.
