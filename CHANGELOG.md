# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `@majornutcracker/cms`: schema building blocks (`/schema`), the editor's and the site's APIs as
  `Request → Response` handlers over ports (`/server`), the site SDK (`/site`), the editing panel and its
  canvas (`/editor`), and the panel's precompiled stylesheet (`/styles.css`, `/theme.css`).
- `@majornutcracker/cms-cloudflare`: the store on D1, identity with Cloudflare Access, rebuilds with a
  Pages deploy hook, the edge cache of the public API and Pages Functions handlers.
- A minimal example site and its panel, and guides for integrating a site, configuration, Cloudflare and
  migrations.

[unreleased]: https://github.com/majornutcracker/cms/commits/main
