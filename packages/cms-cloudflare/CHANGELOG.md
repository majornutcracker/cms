# Changelog

All notable changes to `@majornutcracker/cms-cloudflare` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- The entries of the collections on D1 (`cms_entrada`, `cms_entrada_historial` and `cms_entrada_ruta`, which
  create themselves) and their handlers in `createPagesCms` and `createPagesPublicApi` (`entries`).
- `withEdgeCache` and `cacheKey` accept the query parameters a route uses, with their valid values.

### Changed

- The function `withEdgeCache` receives gets the address its answer is stored under.

## [0.3.0] - 2026-12-31

No changes: released with `@majornutcracker/cms` 0.3.0.

## [0.2.0] - 2026-12-23

### Added

- Optional R2 storage for the promotion's images: bind a bucket as `BUCKET` in the site's and the
  panel's projects. Without it they stay in D1, as before; images already in D1 keep working.

### Changed

- Each package has its own version and changelog. Until 0.1.2, `@majornutcracker/cms` and
  `@majornutcracker/cms-cloudflare` were released together.
- The `author` contact in `package.json` is `dev@majornutcracker.com`.
- `CHANGELOG.md` ships with the package.

## [0.1.2] - 2026-12-14

No changes: released with `@majornutcracker/cms` 0.1.2.

## [0.1.1] - 2026-12-13

### Fixed

- The repository URL in `package.json` uses npm's canonical form (`git+https://…/cms.git`), so
  publishing no longer corrects it.

## [0.1.0] - 2026-12-13

### Added

- The store on D1, identity with Cloudflare Access, rebuilds with a Pages deploy hook, the edge cache
  of the public API and Pages Functions handlers.

[unreleased]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms-cloudflare@0.3.0...HEAD
[0.3.0]: https://github.com/majornutcracker/cms/compare/@majornutcracker/cms-cloudflare@0.2.0...@majornutcracker/cms-cloudflare@0.3.0
[0.2.0]: https://github.com/majornutcracker/cms/compare/v0.1.2...@majornutcracker/cms-cloudflare@0.2.0
[0.1.2]: https://github.com/majornutcracker/cms/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/majornutcracker/cms/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/majornutcracker/cms/releases/tag/v0.1.0
