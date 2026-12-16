# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Both packages: the `author` contact in `package.json` is `dev@majornutcracker.com`.

## [0.1.2] - 2026-12-14

### Fixed

- `@majornutcracker/cms`: `fromBase64` returns `Uint8Array<ArrayBuffer>`, so its bytes
  are a valid `Response` body under TypeScript 5.9 and later.

## [0.1.1] - 2026-12-13

### Fixed

- Both packages: the repository URL in `package.json` uses npm's canonical form
  (`git+https://…/cms.git`), so publishing no longer corrects it.

## [0.1.0] - 2026-12-13

### Added

- `@majornutcracker/cms`: schema building blocks (`/schema`), the editor's and the site's APIs as
  `Request → Response` handlers over ports (`/server`), the site SDK (`/site`), the editing panel and its
  canvas (`/editor`), and the panel's precompiled stylesheet (`/styles.css`, `/theme.css`).
- `@majornutcracker/cms-cloudflare`: the store on D1, identity with Cloudflare Access, rebuilds with a
  Pages deploy hook, the edge cache of the public API and Pages Functions handlers.
- A minimal example site and its panel, and guides for integrating a site, configuration, Cloudflare and
  migrations.

[unreleased]: https://github.com/majornutcracker/cms/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/majornutcracker/cms/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/majornutcracker/cms/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/majornutcracker/cms/releases/tag/v0.1.0
