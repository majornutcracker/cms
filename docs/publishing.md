# Publishing

For maintainers. Each package has its own version, changelog and GitHub Release, and is published on its
own: a fix in the adapter does not release the core, and the other way round.

## Versioning

[SemVer](https://semver.org/). While at 0.x, a minor (0.2.0) may break the API and a patch (0.1.1) does
not. What counts as the API: the exports of every subpath, `EditorConfig`, `CmsConfig`, `CanvasConfig`,
the `/editor/panel` building blocks, the CSS entry points, and the **stored data** (document keys, API
bodies and routes, `cms_*` tables, the `data-ed-*` attributes and `ed-*` classes a site may style). A
change to stored data is breaking unless it ships its migration.

| Package                           | Role                                                                 |
| --------------------------------- | -------------------------------------------------------------------- |
| `@majornutcracker/cms`            | The core. Owns **minor** and **major**                               |
| `@majornutcracker/cms-cloudflare` | Adapter. Same `major.minor` as the core; its **patches** are its own |

- **Patch**: only the package that changed. The other one stays as it is.
- **Minor or major**: the core moves, and every adapter moves with it to the same `x.y.0`, with its
  peer range on the new line. So any `0.2.x` adapter works with any `0.2.x` core from its peer range on.
- An adapter that needs something new from the core waits for the core's release: it raises the start
  of its peer range (`^0.2.3`) and says so in its changelog.

| Change                | `cms`             | `cms-cloudflare`  |
| --------------------- | ----------------- | ----------------- |
| Fix in the adapter    | `0.2.0`           | `0.2.0` → `0.2.1` |
| Fix in the core       | `0.2.0` → `0.2.1` | `0.2.1`           |
| New minor of the core | `0.2.1` → `0.3.0` | `0.2.1` → `0.3.0` |

Inside the repository, the adapter's `devDependencies` and the examples ask for the packages with `*`,
so Yarn always links the workspace. What a site gets is the adapter's `peerDependencies` range.

## Releasing

Packages are published only from **GitHub Actions**, by the manual **Release** workflow
([`release.yml`](../.github/workflows/release.yml)), and **always from `main`**: work reaches `main`
through reviewed pull requests first, so what goes to npm is reviewed, CI-verified code. Nothing
publishes on push, tag or pull request.

1. Merge the `feat`/`fix` pull requests of the release. Each one notes its change under
   `## [Unreleased]` in the `CHANGELOG.md` of the package it changes and leaves the versions alone.
2. **Bump PR**, with nothing else in it. Branch `bump/<package>-vX.Y.Z` and commit
   `bump: <package> vX.Y.Z` (`cms` or `cms-cloudflare`); a new minor or major moves both packages in
   one PR, `bump/vX.Y.0`:
   - `version` in the package's `package.json`;
   - its `CHANGELOG.md`: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a new empty
     `## [Unreleased]` above it and update the comparison links at the bottom. This section is the
     text of the GitHub Release;
   - on a new minor or major, the adapter's `peerDependencies["@majornutcracker/cms"]` (`^X.Y.0`) and
     the supported versions in `SECURITY.md`.
3. Optionally, **dry-run** Release from the bump branch (Actions → Release → Run workflow, the branch,
   the package, `dry_run` ticked) to check it before merging.
4. **Merge** the bump PR with CI green.
5. **Run Release from `main`** (Actions → Release → Run workflow, branch `main`, the package). When both
   packages change, `cms` first and `cms-cloudflare` when that run ends.

Each run installs, lints, typechecks, tests and builds everything, then runs
[`scripts/publish-package.mjs`](../scripts/publish-package.mjs) for that package, which:

1. refuses to publish when the core and the adapter are not on the same `major.minor`, when the
   adapter's peer range does not allow the core of the repository or was built against another copy of
   it, when the package's `CHANGELOG.md` has no section for the version, or when its docs link outside
   the package (`](../`);
2. for the adapter, refuses to publish while the core of the repository is not on npm;
3. publishes the package with provenance, unless that version is already on npm;
4. creates the GitHub Release (and tag) `<name>@X.Y.Z`, for example
   `@majornutcracker/cms-cloudflare@0.2.1`, on the commit it published from. «Latest» on GitHub is
   always the core. Versions up to 0.1.2 were released together, under `vX.Y.Z` tags.

A real publish from any branch other than `main` is rejected; a dry run is allowed from any branch and
publishes nothing. A prerelease (`0.2.0-beta.1`) is published under the dist-tag named after its
identifier (`beta`), never `latest`, and its GitHub Release is marked as a prerelease.

If the run fails, fix it and run Release again: what is already on npm is skipped. A published version
is never reused, so a broken release is fixed with the next patch of that package, and the broken one is
deprecated (`npm deprecate <package>@X.Y.Z "Use X.Y.Z+1"`).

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
Renaming the repository or the workflow breaks publishing until each one is recreated. Publishing access:
"Require two-factor authentication and disallow tokens".

The **first** version of each package is published by hand (npm requires a package to exist before it
can trust a workflow), from the `main` commit being released. For a new adapter:

```sh
yarn install --frozen-lockfile && yarn verify
(cd packages/<package> && npm publish)
```

It starts on the core's current `major.minor`. The bump PR of that first release removes its
`"private": true` and adds it to the workflow's `package` options. `publishConfig.access` makes it public;
that version has no provenance (npm only generates it in CI). Then add its trusted publisher.

Check a release: `npm view @majornutcracker/cms _npmUser --prefer-online` shows `GitHub Actions`, and
`npm audit signatures` in a project that installs it verifies the provenance.
