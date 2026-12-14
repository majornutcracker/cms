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

Packages are published only from **GitHub Actions**, by the manual **Release** workflow
([`release.yml`](../.github/workflows/release.yml)), and **always from `main`**: work reaches `main`
through reviewed pull requests first, so what goes to npm is reviewed, CI-verified code. Nothing
publishes on push, tag or pull request.

1. Merge the `feat`/`fix` pull requests of the release. Each one notes its change under
   `## [Unreleased]` in `CHANGELOG.md` and leaves the versions alone.
2. **Bump PR** (`bump/vX.Y.Z`, commit `bump: vX.Y.Z`), with nothing else in it:
   - `version` in `packages/cms/package.json` and `packages/cms-cloudflare/package.json`;
   - the adapter's `devDependencies["@majornutcracker/cms"]` to `X.Y.Z`, and its `peerDependencies`
     range on a new minor (`^X.Y.0`);
   - both packages in `examples/site` and `examples/editor` to `X.Y.Z`, so Yarn keeps linking the
     workspace instead of installing the published version;
   - `CHANGELOG.md`: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a new empty
     `## [Unreleased]` above it and update the comparison links at the bottom;
   - the supported versions in `SECURITY.md` on a new minor;
   - `yarn install` so the lockfile follows.
3. Optionally, **dry-run** Release from the bump branch (Actions → Release → Run workflow, branch
   `bump/vX.Y.Z`, `dry_run` ticked) to check the versions before merging.
4. **Merge** the bump PR with CI green.
5. **Run Release from `main`** (Actions → Release → Run workflow, branch `main`).

Each run installs, lints, typechecks, tests and builds, then runs
[`scripts/publish-packages.mjs`](../scripts/publish-packages.mjs), which:

1. refuses to publish when the two versions differ, when the adapter's core version or peer range
   does not match, when an example pins another version, when `CHANGELOG.md` has no section for the
   version, or when a README links outside its package (`](../`);
2. publishes `@majornutcracker/cms` and then `@majornutcracker/cms-cloudflare` with provenance,
   skipping a version already on npm;
3. creates the GitHub Release `vX.Y.Z` on the commit it published from, with generated notes.

A real publish from any branch other than `main` is rejected; a dry run is allowed from any branch and
publishes nothing. A prerelease (`0.2.0-beta.1`) is published under the dist-tag named after its
identifier (`beta`), never `latest`, and its GitHub Release is marked as a prerelease.

If the run fails before publishing, fix it and run Release again. If it published the core but not
the adapter, fix it and run it again: the core is skipped and the adapter is published. A published
version is never reused, so a broken release is fixed with the next patch of both packages, and the
broken one is deprecated (`npm deprecate <package>@X.Y.Z "Use X.Y.Z+1"`).

## Trusted Publishing

The workflow has no npm token: npm trusts `release.yml` of this repository (OIDC). Each package has its
own trusted publisher on npmjs.com (package → Settings → Trusted Publisher):

| Field             | Value             |
| ----------------- | ----------------- |
| Provider          | GitHub Actions    |
| Owner             | `majornutcracker` |
| Repository        | `cms`             |
| Workflow filename | `release.yml`     |
| Environment       | _(empty)_         |

Every field is case-sensitive, and a trusted publisher cannot be edited: delete it and create it again.
Renaming the repository or the workflow breaks publishing until both are recreated. Publishing access:
"Require two-factor authentication and disallow tokens".

The **first** version of each package is published by hand (npm requires a package to exist before it
can trust a workflow), from the `main` commit being released, core first:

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
