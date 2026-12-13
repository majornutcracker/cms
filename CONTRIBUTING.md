# Contributing

Thanks for your interest in improving **<package>**! This guide covers how to set up
the project, the workflow, and the conventions we follow.

By contributing, you agree that your contributions are licensed under the project's
[MIT License](./LICENSE), and that you will follow our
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

<!-- TODO: any other tooling (Xcode, Android Studio, JDK, Docker…). -->

## Getting started

```sh
git clone https://github.com/<owner>/<repo>
cd <repo>
nvm use
corepack enable
yarn install
```

<!-- TODO: how to run it (dev server, example app, tests). -->

## Project layout

<!-- TODO: the main folders and what lives in each. -->

## Checks

Everything must pass before a PR is merged:

```sh
yarn lint           # ESLint
yarn format:check   # Prettier (yarn format to fix)
yarn typecheck      # tsc --noEmit
yarn test           # tests
```

A pre-commit hook (Husky + lint-staged) formats and lints staged files and runs the
typecheck; a commit-msg hook runs commitlint.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request to
`main`: commit messages, formatting, lint, typecheck and tests, in the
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
4. Update [`CHANGELOG.md`](./CHANGELOG.md) under `## [Unreleased]` (if the project keeps
   one).
5. Open the PR with a clear description of the change and how you tested it.

Do not bump the version in a feature PR — releases are cut separately.

## Reporting issues

Open a GitHub issue using the **Bug report** or **Feature request** template. For
anything security-related, use [SECURITY.md](./SECURITY.md) instead.
