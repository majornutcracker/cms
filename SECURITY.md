# Security Policy

## Supported versions

Only the latest published minor release of `<package>` receives security fixes.

| Version | Supported |
| ------- | --------- |
| 0.1.x   | ✅        |

<!-- TODO: if the project has no runtime dependencies, say so: alerts on dev tooling do not reach users. -->

## Verifying a release

<!-- TODO: npm packages only; delete this section otherwise. -->

Versions are published only by this repository's
[`release.yml`](./.github/workflows/release.yml) workflow, through npm Trusted
Publishing (OIDC). The package refuses publishes made with an access token, and each
version carries a provenance attestation linking it to the commit and workflow run that
built it. To check the packages in your project:

```sh
npm audit signatures
```

On npmjs.com, a genuine version shows **GitHub Actions** as its publisher and a
provenance badge.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report privately through either channel:

1. **GitHub Security Advisories** (preferred) — use
   [Report a vulnerability](https://github.com/<owner>/<repo>/security/advisories/new)
   on this repository. This keeps the report private until a fix is published.
2. **Email** — <admin@majornutcracker.com> with `SECURITY` in the subject.

Please include the affected version, a description of the issue and its impact, and a
minimal reproduction if you have one.

You can expect an acknowledgement within **7 days** and a status update within
**30 days**. Once a fix ships, you will be credited in the advisory and the
[CHANGELOG](./CHANGELOG.md) unless you prefer to stay anonymous.

## Scope notes

<!-- TODO: what the project touches (permissions, network, storage, user data) and which reports are most welcome. -->
