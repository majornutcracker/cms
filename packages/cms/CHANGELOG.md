# Changelog

All notable changes to `@majornutcracker/cms` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Collections**: sets of entries with their own page (news, a blog, events…), with the fields each site
  defines (`collection`, in `/schema`). Entries have their draft on the server, a history, and addresses
  that redirect when they change. `createCmsApi` has their handlers in `entries`, and `createPublicApi` the
  ones the site reads. Optional: without `collections` nothing changes. The panel has no tab for them yet.
- `markdownBlocks`: the body of an entry (Markdown with a closed set of formats) as blocks for the site to
  paint, never as HTML. It adds the dependency `mdast-util-from-markdown`.

### Changed

- The `Store` port has `entries`: an adapter of your own must implement it.

## [0.3.1] - 2026-12-31

### Fixed

- `publishedSection` (and `<EditablePage>`) no longer follows a hidden part's path into `Object.prototype`:
  a document with `"__proto__.toString"` in `ocultos` deleted that method for the whole page.

## [0.3.0] - 2026-12-31

### Added

- **Light and dark themes.** Each person chooses «Claro», «Oscuro» or «Sistema» in the account menu; it is
  kept in the browser, and the guide follows it. The default is «Claro», as until now. The canvas does not
  change: it is the site's page.
- `brand.LogoDark` (optional): the logo for the dark theme. Without it, `Logo` goes on a white plate.
- The `panel-bg` token (`bg-panel-bg`): the background of the panel's pieces in the current theme. A client's
  own settings that use `bg-white` stay white in the dark theme: change them to `bg-panel-bg`.
- `SidePanel` accepts `hideLabel`, `footer` and `width`.
- The panel shows «Powered by Majornutcracker», with the logo from `https://cdn.majornutcracker.com`. A panel
  with a Content-Security-Policy must allow that origin in `img-src`; otherwise the logo's text shows.

### Changed

- **`SidePanel` shows its `label` as the title.** A client that wrote its own `<h2>` inside removes it, or
  passes `hideLabel`. Its `sheetHeight` is now a CSS length (`"42dvh"`) instead of a class, and `className`
  is gone.
- The panel uses Majornutcracker's design system (`@majornutcracker/design-system-react`): its buttons,
  fields, dialogs, tabs, colors and icons. The `panel-*` tokens keep their names and point to its tokens.
- **The panel's fonts are now DM Sans (400, 500 and 600) and Sora (600)** instead of Plus Jakarta Sans. The
  client loads them, for example from `@fontsource/dm-sans` and `@fontsource/sora`.
- The canvas's marks (selection, handles, warnings) use the same colors.

### Fixed

- In «Computadora» the canvas uses all the room it has: it left its margin twice.
- The «Agregar sección» gallery no longer depends on the site's CSS reset: without one, it showed bullets and
  an unstyled «Cerrar» button.
- The guide's highlighted words no longer show the browser's yellow behind the panel's color.

## [0.2.1] - 2026-12-26

### Fixed

- The icon picker shows the icons' drawings again, not only their names.

## [0.2.0] - 2026-12-23

### Added

- `/site`: `<EditablePage>` paints the sections of a page, on the site and in the canvas, and
  `publishedSection` returns a section without what is hidden. They replace the code each site had to
  write around `EditingContext`, which keeps working.
- `/editor`: `resolveConfig` and the `ResolvedEditorConfig` type (the configuration with its defaults).

### Changed

- `EditorConfig`: only `brand`, `storagePrefix`, `timeZone`, `documents`, `schemaOf`, `migrate` and
  `sections` (`names`, `jsonSchema`, `gallery`) are required. Without `sharedInfo`, the panel has no
  «Información compartida» button; without `contacts` or `whatsappMessages`, buttons do not offer them.
- `CmsConfig.promotion`, `CanvasConfig.Frame` and `CanvasConfig.PromotionDialog` are optional. The canvas
  fails at start if `frames` or the promotion module are configured without theirs.
- `config()` returns a `ResolvedEditorConfig`.
- `ImageStore.get` may return an image's bytes (`Uint8Array` or `ReadableStream`) instead of base64, so
  a store on object storage serves it without decoding it.
- Each package has its own version and changelog. Until 0.1.2, `@majornutcracker/cms` and
  `@majornutcracker/cms-cloudflare` were released together.
- The `author` contact in `package.json` is `dev@majornutcracker.com`.
- `CHANGELOG.md` ships with the package.

### Fixed

- A site that takes helpers from `/schema` (`isCustomMessage`, `CUSTOM_MESSAGE`) no longer ships zod in
  its bundle: about 80 KB less in the example.
- A button changed to WhatsApp or to a contact starts with an option the site has, not always with
  `general` and `contacto:correo`.

## [0.1.2] - 2026-12-14

### Fixed

- `fromBase64` returns `Uint8Array<ArrayBuffer>`, so its bytes are a valid `Response` body under
  TypeScript 5.9 and later.

## [0.1.1] - 2026-12-13

### Fixed

- The repository URL in `package.json` uses npm's canonical form (`git+https://…/cms.git`), so
  publishing no longer corrects it.

## [0.1.0] - 2026-12-13

### Added

- Schema building blocks (`/schema`), the editor's and the site's APIs as `Request → Response`
  handlers over ports (`/server`), the site SDK (`/site`), the editing panel and its canvas
  (`/editor`), and the panel's precompiled stylesheet (`/styles.css`, `/theme.css`).
- A minimal example site and its panel, and guides for integrating a site, configuration, Cloudflare
  and migrations.

[unreleased]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms@0.3.1...HEAD
[0.3.1]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms@0.3.0...@majornutcracker/cms@0.3.1
[0.3.0]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms@0.2.1...@majornutcracker/cms@0.3.0
[0.2.1]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms@0.2.0...@majornutcracker/cms@0.2.1
[0.2.0]: https://github.com/majornutcracker/cms/compare/v0.1.2...@majornutcracker/cms@0.2.0
[0.1.2]: https://github.com/majornutcracker/cms/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/majornutcracker/cms/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/majornutcracker/cms/releases/tag/v0.1.0
