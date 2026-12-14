# Publishing

For maintainers. `@majornutcracker/cms` and `@majornutcracker/cms-cloudflare` are released **together,
with the same version**: the adapter is built against one version of the core, and one person maintains
both. A fix in either package is a new version of both.

## Versioning

[SemVer](https://semver.org/). While at 0.x, a minor (0.2.0) may break the API and a patch (0.1.1) does
not. What counts as the API: the exports of every subpath, `EditorConfig`, `CmsConfig`, `CanvasConfig`,
the `/editor/panel` building blocks, the CSS entry points, and the **stored data** (document keys, API
bodies and routes, `cms_*` tables, the `data-ed-*` attributes and `ed-*` classes a site may style). A
change to stored data is breaking unless it ships its migration.

## Releasing

1. **Bump PR** (`bump/vX.Y.Z`, commit `bump: vX.Y.Z`), with nothing else in it:
   - `version` in `packages/cms/package.json` and `packages/cms-cloudflare/package.json`;
   - the adapter's `devDependencies["@majornutcracker/cms"]` to `X.Y.Z`, and its `peerDependencies`
     range if the minor changed (`^X.Y.0`);
   - `CHANGELOG.md`: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a new empty
     `## [Unreleased]` above it and update the comparison links at the bottom;
   - the supported versions in `SECURITY.md` on a new minor;
   - `yarn install` so the lockfile follows.
2. **Merge** it with CI green.
3. **Tag the merge commit** and push the tag:
   ```sh
   git checkout main && git pull --ff-only
   git tag vX.Y.Z && git push origin vX.Y.Z
   ```
4. [`release.yml`](../.github/workflows/release.yml) runs three jobs. `build` (read-only) checks that
   the tag, both versions and the adapter's core version agree, runs lint, typecheck, tests and build,
   and packs both tarballs. `publish` waits for approval in the `npm` environment and publishes the core
   and then the adapter with provenance; it only has the OIDC token and never runs the project's code.
   `release` creates the GitHub Release.

A prerelease (`v0.2.0-beta.1`) is published under the dist-tag named after its identifier (`beta`), never
`latest`.

If the workflow fails **before** publishing, delete the tag (`git push --delete origin vX.Y.Z`), fix it
and tag again. If it published the core but not the adapter, fix it and release the next patch of both:
a published version is never reused.

## Trusted Publishing

The workflow has no npm token: npm trusts `release.yml` of this repository (OIDC). Each package has its
own trusted publisher on npmjs.com (package → Settings → Trusted Publisher): GitHub Actions, owner
`majornutcracker`, repository `cms`, workflow `release.yml`, environment `npm`. On GitHub, the `npm`
environment (Settings → Environments) requires a reviewer and only allows `v*` tags. Publishing access: "Require
two-factor authentication and disallow tokens". Renaming the repository, the workflow or the
environment breaks publishing until both trusted publishers are recreated.

The **first** version of each package is published by hand (npm requires a package to exist before it
can trust a workflow), from the tagged commit, core first:

```sh
yarn install --frozen-lockfile && yarn verify
(cd packages/cms && npm publish)
(cd packages/cms-cloudflare && npm publish)
```

Remove `"private": true` from both packages in that first release's bump PR. `publishConfig.access`
makes them public; they have no provenance (npm only generates it in CI). Then add both trusted
publishers.

Check a release: `npm view @majornutcracker/cms _npmUser --prefer-online` shows `GitHub Actions`, and
`npm audit signatures` in a project that installs it verifies the provenance.
