# Majornutcracker CMS

A visual content editor for React sites. The people who run a site edit its texts, sections, header and
footer **on the page itself**, see the change as it will look, and publish it; developers keep full
control of the design, because every section is a component of the site with a typed schema.

- **Edit in place.** The panel paints the site's real pages (with the site's own components) in a canvas
  and makes their texts and lists editable.
- **Typed sections.** Each site defines its sections and documents with [zod](https://zod.dev); the
  panel reads limits, optional parts and defaults from those schemas, and the server validates every
  publication against them.
- **Publishing with history.** Every publication is a version: see what changed, view any of them and restore it. Drafts
  stay in each editor's browser until they are published.
- **Fast, prerendered sites.** The site builds with the published content (good for search engines and
  first paint) and catches up in the browser by downloading only what changed.
- **Portable core.** The API is plain `Request → Response` handlers over ports (store, identity,
  deployer). The Cloudflare adapter runs it on Pages Functions, D1 and Access.

| Package                                                        | What it is                                                                                              |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [`@majornutcracker/cms`](./packages/cms)                       | The core: schema building blocks, the API handlers, the site SDK and the editing panel                  |
| [`@majornutcracker/cms-cloudflare`](./packages/cms-cloudflare) | The Cloudflare adapter: D1 store, Access identity, deploy hook, edge cache and Pages Functions handlers |

## What it is not

- **Not a page builder.** Editors fill the sections a site defines; they do not design or write CSS.
- **React sites only.** The canvas paints the site's own React components.
- **One language per site, Spanish panel.** The panel's interface is in Spanish for now.
- **No roles yet.** Everyone the identity port lets in can edit and publish.
- **One instance per site.** Each site has its own database and its own panel deployment.

## Documentation

- [Getting started](./docs/getting-started.md): integrate a site, step by step.
- [Configuration](./docs/configuration.md): `EditorConfig`, `CmsConfig` and the canvas entry.
- [Collections](./docs/collections.md): news, a blog or any other set of entries with their own pages.
- [Cloudflare](./docs/cloudflare.md): D1, Access, deploy hook and local development.
- [Migrations](./docs/migrations.md): changing the structure of documents that are already published.
- [Example](./examples): a minimal site and its panel, wired as in production.
- [Publishing](./docs/publishing.md): how releases are made (maintainers).

## License

[FSL-1.1-MIT](./LICENSE.md) © 2026 Majornutcracker (Joshua Pariona). You may use, modify and
redistribute it for any purpose except offering a product or service that competes with it. Each version
becomes MIT two years after its release.
