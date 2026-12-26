# Changelog

All notable changes to `@majornutcracker/cms` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[unreleased]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms@0.2.1...HEAD
[0.2.1]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms@0.2.0...@majornutcracker/cms@0.2.1
[0.2.0]: https://github.com/majornutcracker/cms/compare/v0.1.2...@majornutcracker/cms@0.2.0
[0.1.2]: https://github.com/majornutcracker/cms/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/majornutcracker/cms/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/majornutcracker/cms/releases/tag/v0.1.0
