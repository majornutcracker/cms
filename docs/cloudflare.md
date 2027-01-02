# Cloudflare

How a site and its panel run on Cloudflare with `@majornutcracker/cms-cloudflare`: two Pages projects,
one D1 database, Cloudflare Access in front of the panel and a deploy hook that rebuilds the site after
each publication.

```
                ┌──────────────────────────┐        ┌───────────────────────────┐
  visitors ───▶ │ site (Pages)             │        │ panel (Pages)             │ ◀─── editors
                │ www.example.com          │        │ cms.example.com           │      (Access)
                │ /api/contenido/* (read)  │        │ /api/documentos/*, /api/yo│
                └────────────┬─────────────┘        └──────┬──────────────┬─────┘
                             │ binding DB                  │ binding DB   │ DEPLOY_HOOK_URL
                             ▼                             ▼              ▼
                       ┌────────────────────────────────────────┐   rebuild of the site
                       │ D1: cms_* tables (and R2, optional)     │   (prerendered HTML)
                       └────────────────────────────────────────┘
```

The example in [`examples/`](../examples) is wired this way.

## 1. D1

Create one database and bind it as `DB` in **both** projects (Settings → Bindings → D1 database, or
`wrangler.toml`):

```sh
npx wrangler d1 create my-site-cms
```

```toml
# wrangler.toml of each project
[[d1_databases]]
binding = "DB"
database_name = "my-site-cms"
database_id = "<the id printed by the command above>"
```

The tables (`cms_documento`, `cms_historial`, and `cms_promocion*`, `cms_imagen` and `cms_registro`
for the promotion module, and `cms_entrada*` for the [collections](./collections.md)) create themselves on the panel's first request: there is nothing to run. Until
a document is published, the site shows the copy of its content that came with its build. Their
definition is in [`packages/cms-cloudflare/src/tables.ts`](../packages/cms-cloudflare/src/tables.ts);
table and column names are stored data and never change.

The site's project only reads (`SELECT`). The panel's project writes.

### Images in R2 (optional)

The images of the promotion module (up to 1 MB each) are kept in D1, in base64: a site needs nothing
else. To keep them out of the database, create an R2 bucket and bind it as `BUCKET` in **both**
projects (Settings → Bindings → R2 bucket, or `wrangler.toml`):

```sh
npx wrangler r2 bucket create my-site-cms
```

```toml
[[r2_buckets]]
binding = "BUCKET"
bucket_name = "my-site-cms"
```

- **Bind it in the site's project first**, then in the panel's: from then on the panel stores new images
  in R2, and the site answers 503 for them if it has no bucket.
- Images already in D1 stay there and keep working; they go when a new promotion replaces them. There is
  nothing to migrate.
- D1 still keeps a row per image (`cms_imagen`, with `datos` empty); the bytes are the object
  `cms/imagen/<id>`. An image that neither the draft nor the published promotion uses is deleted from
  both.
- **Keep the bucket private** (no `r2.dev` address nor custom domain). The site serves the images through
  `functions/api/promocion/imagen/[id].ts`, only those of the published promotion.
- To stop using R2, publish and save the promotion without those images before removing the bindings.

## 2. The site's project

Mount the public read API in `functions/` (one file per route, so Pages keeps its routing):

```ts
// functions/_lib/content.ts
import { createPagesPublicApi } from "@majornutcracker/cms-cloudflare";

export const content = createPagesPublicApi({ timeZone: "America/Lima" });
```

| File                                                | Export                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `functions/api/contenido/versiones.ts`              | `onRequestGet = content.versions`                                   |
| `functions/api/contenido/[id]/[version].ts`         | `onRequestGet = content.document`                                   |
| `functions/api/promocion/index.ts`                  | `onRequestGet = content.promotion` (only with the promotion module) |
| `functions/api/promocion/imagen/[id].ts`            | `onRequestGet = content.image` (only with the promotion module)     |
| `functions/api/entradas/[coleccion]/index.ts`       | `onRequestGet = content.entries.list` (only with collections)       |
| `functions/api/entradas/[coleccion]/[direccion].ts` | `onRequestGet = content.entries.entry` (only with collections)      |

Responses go through the CDN cache (Cache API) for as long as each `Cache-Control` says: the list of
versions and the entries of the collections for 30 s, each document version for 5 minutes at the edge (and for good in the browser: a
version never changes), images for good.

## 3. The panel's project

```ts
// functions/_lib/cms.ts
import { createPagesCms } from "@majornutcracker/cms-cloudflare";
import { config } from "../../src/cms.server"; // your CmsConfig

export const cms = createPagesCms(config);
```

| File                                                   | Export                                                                                                                                             |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `functions/api/_middleware.ts`                         | `onRequest = cms.middleware`                                                                                                                       |
| `functions/api/yo.ts`                                  | `onRequestGet = cms.me`                                                                                                                            |
| `functions/api/documentos.ts`                          | `onRequestGet = cms.documents.list`                                                                                                                |
| `functions/api/documentos/[id]/index.ts`               | `onRequestGet = cms.documents.get`                                                                                                                 |
| `functions/api/documentos/[id]/publicar.ts`            | `onRequestPost = cms.documents.publish`                                                                                                            |
| `functions/api/documentos/[id]/restaurar.ts`           | `onRequestPost = cms.documents.restore`                                                                                                            |
| `functions/api/documentos/[id]/historial.ts`           | `onRequestGet = cms.documents.history`                                                                                                             |
| `functions/api/documentos/[id]/historial/[version].ts` | `onRequestGet = cms.documents.version`                                                                                                             |
| `functions/api/promocion.ts`                           | `onRequestGet = cms.promotion.get`, `onRequestPut = cms.promotion.save`, `onRequestDelete = cms.promotion.remove` (only with the promotion module) |

With [collections](./collections.md), also these, in `functions/api/entradas/[coleccion]/`:

| File                          | Export                                                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `index.ts`                    | `onRequestGet = cms.entries.list`, `onRequestPost = cms.entries.create`                                     |
| `[id]/index.ts`               | `onRequestGet = cms.entries.get`, `onRequestPut = cms.entries.save`, `onRequestDelete = cms.entries.remove` |
| `[id]/publicar.ts`            | `onRequestPost = cms.entries.publish`                                                                       |
| `[id]/retirar.ts`             | `onRequestPost = cms.entries.withdraw`                                                                      |
| `[id]/borrador.ts`            | `onRequestDelete = cms.entries.discard`                                                                     |
| `[id]/historial.ts`           | `onRequestGet = cms.entries.history`                                                                        |
| `[id]/historial/[version].ts` | `onRequestGet = cms.entries.version`                                                                        |

The middleware asks the identity port who is calling and rejects the request if nobody is signed in;
writes must also come from the panel itself (`Sec-Fetch-Site: same-origin`, or a matching `Origin`).

### Variables of the panel's project

| Variable             | Where                    | What                                                                 |
| -------------------- | ------------------------ | -------------------------------------------------------------------- |
| `ACCESS_TEAM_DOMAIN` | Production (and Preview) | Your Access team, for example `my-team.cloudflareaccess.com`         |
| `ACCESS_AUD`         | Production (and Preview) | The Application Audience (AUD) tag of the panel's Access application |
| `DEPLOY_HOOK_URL`    | Production, secret       | The deploy hook of the **site's** production branch                  |
| `DEV_EMAIL`          | `.dev.vars`, local only  | Who you are when testing on localhost                                |

## 4. Cloudflare Access

Access decides who may edit. In Zero Trust → Access → Applications, add a **self-hosted** application
for the panel's hostname (for example `cms.example.com`, and the `*.pages.dev` preview hosts you use)
with a policy that allows the editors' emails. Copy its **Application Audience (AUD) tag** into
`ACCESS_AUD`.

The API does not rely on Access being in front: on every request it verifies the JWT Access adds
(`Cf-Access-Jwt-Assertion`) against the team's public keys, its `aud`, its `iss` and its expiry. With
`ACCESS_*` set, a request without a valid token gets 401. Without `ACCESS_*`, only `localhost` gets in
(as `DEV_EMAIL`, and only if it is set); any other host is refused, so a deployment that forgot the
variables is closed, not open.

Everyone Access lets in can do everything (there are no roles yet).

## 5. Headers of the panel

The canvas runs the site's code on the panel's origin, next to the editor's session. Keep third-party
scripts (analytics, chat widgets, tag managers) out of the canvas entry, and give the panel's project
its own `_headers`: `X-Robots-Tag: noindex`, `X-Frame-Options: SAMEORIGIN` (the canvas is a
same-origin frame; nothing else may frame the panel), `X-Content-Type-Options: nosniff` and HSTS (see
[`examples/editor/public/_headers`](../examples/editor/public/_headers)). A Content Security Policy is
recommended too; it depends on what the site loads.

## 6. Deploy hook

The site's HTML is prerendered at build time with what is published, so each publication (or restore)
asks the site's project to build again. In the **site's** project: Settings → Builds → Deploy hooks →
add one for the production branch, and store its URL as the secret `DEPLOY_HOOK_URL` of the **panel's**
project. Without it, publishing still works and the browser catches up on load, but the prerendered HTML
(search engines, link previews, first paint) stays as it was until the next build.

## Local development

```sh
cp .dev.vars.example .dev.vars          # DEV_EMAIL=you@example.com
npx wrangler@4 pages dev dist --d1 DB --persist-to ../../.wrangler/state --port 8789
```

With R2, add `--r2 BUCKET` (or the binding in `wrangler.toml`): Wrangler keeps a local bucket next to the
local D1.

Give both projects the same `--persist-to` so they share the local D1, and different `--port` and
`--inspector-port` values so two `wrangler pages dev` can run at once. Wrangler only rebuilds the
functions when something under `functions/` changes: after changing your schemas or upgrading the
packages, restart it.
