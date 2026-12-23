# Contributing

Thanks for your interest in improving **@majornutcracker/cms**! This guide covers how to set up
the project, the workflow, and the conventions we follow.

By contributing, you agree that your contributions are licensed under the project's
[license (FSL-1.1-MIT)](./LICENSE.md), and that you will follow our
[Code of Conduct](./CODE_OF_CONDUCT.md).

Found a security issue? Do **not** open a public issue — see [SECURITY.md](./SECURITY.md).

## Prerequisites

- **Node** — the version is pinned in [`.nvmrc`](./.nvmrc). Run `nvm use` (or install
  that version).
- **Yarn 1 (Classic)** — managed via Corepack, pinned through the `packageManager`
  field. Enable it once per Node version:

  ```sh
  corepack enable
  ```

- **Wrangler** (Cloudflare) runs through `npx` for the example's Pages Functions; no install or
  account is needed locally.

## Getting started

```sh
git clone https://github.com/majornutcracker/cms
cd cms
nvm use
corepack enable
yarn install
```

```sh
yarn build     # the packages (JS, types and CSS) and the example
yarn test      # the packages' tests (vitest)
yarn verify    # lint, typecheck, test and build: what CI runs
```

The example site and its panel run locally against a local D1: see
[examples/README.md](./examples/README.md).

## Project layout

```
packages/cms/             @majornutcracker/cms: the core (schema, server, site SDK, editor)
packages/cms-cloudflare/  @majornutcracker/cms-cloudflare: the Cloudflare adapter
examples/                 a minimal site and its panel, wired as in production
docs/                     integration guides
```

The core never imports a site or a platform, and the adapter only imports the core: ESLint enforces it
(`no-restricted-imports`). Identifiers, comments and docs are in English; the texts people see in the
panel are Spanish, and so are the keys of the stored data (see
[packages/cms/README.md](./packages/cms/README.md#data-contract)).

## Checks

Everything must pass before a PR is merged:

```sh
yarn lint           # ESLint
yarn format:check   # Prettier (yarn format to fix)
yarn typecheck      # tsc --noEmit
yarn test           # tests
yarn build          # packages and example
```

A pre-commit hook (Husky + lint-staged) formats the staged files with Prettier and runs
lint and typecheck in every workspace (Turbo caches what did not change); a commit-msg hook runs commitlint.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request to
`main`: commit messages, formatting, lint, typecheck, tests and build, in the
`Lint · test · typecheck` job. Keep CI green before requesting a review.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/), enforced by
commitlint. Format:

```
<type>: <subject>
```

Allowed **types**: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `chore`,
`build`, `ci`, `bump`.

Subject rules: keep it short and do **not** start it with a capital / Title Case
(identifiers mid-sentence are fine).

## Pull requests

1. Fork and branch off `main` (e.g. `feat/my-change`).
2. Make your change and keep the docs up to date.
3. Run the checks above.
4. Update the `CHANGELOG.md` of the package you changed (`packages/<package>/CHANGELOG.md`) under
   `## [Unreleased]`.
5. Open the PR with a clear description of the change and how you tested it.

Do not bump the version in a feature PR — releases are cut separately.

## Reporting issues

Open a GitHub issue using the **Bug report** or **Feature request** template. For
anything security-related, use [SECURITY.md](./SECURITY.md) instead.
