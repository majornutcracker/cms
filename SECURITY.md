# Security Policy

## Supported versions

Only the latest published minor release receives security fixes. Both packages share it:
`@majornutcracker/cms-cloudflare` 0.3.x goes with `@majornutcracker/cms` 0.3.x, and each one releases
its own patches.

| Version | Supported |
| ------- | --------- |
| 0.3.x   | ✅        |
| < 0.3   | ❌        |

The packages' only runtime dependencies are `@majornutcracker/design-system-react` (the panel's
components) and `@tabler/icons-react` (its icons); alerts on development tooling do not reach the people
who install them.

## Verifying a release

The first version of each package, 0.1.0, was published by hand by the maintainer, as npm requires
before it can trust a workflow; it has no provenance. Every later version is published only by this
repository's [`release.yml`](./.github/workflows/release.yml) workflow, through npm Trusted
Publishing (OIDC): the packages refuse publishes made with an access token, and each version carries a
provenance attestation linking it to the commit and workflow run that built it. To check the packages in your project:

```sh
npm audit signatures
```

On npmjs.com, a genuine version after 0.1.0 shows **GitHub Actions** as its publisher and a
provenance badge.

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report privately through either channel:

1. **GitHub Security Advisories** (preferred) — use
   [Report a vulnerability](https://github.com/majornutcracker/cms/security/advisories/new)
   on this repository. This keeps the report private until a fix is published.
2. **Email** — <support@majornutcracker.com> with `SECURITY` in the subject.

Please include the affected version, a description of the issue and its impact, and a
minimal reproduction if you have one.

You can expect an acknowledgement within **7 days** and a status update within
**30 days**. Once a fix ships, you will be credited in the advisory and the
package's changelog unless you prefer to stay anonymous.

## Scope notes

The packages run in three places, and reports about any of them are welcome:

- **The editor's API** (`/server`, mounted by `cms-cloudflare` as Pages Functions): it writes the
  site's content. It trusts the identity port (Cloudflare Access in the adapter) for who is signed in,
  checks that writes come from the panel itself (`Sec-Fetch-Site` / `Origin`), validates every document
  against the site's schema and limits request sizes. Most valuable: anything that lets someone write
  without a verified identity, bypass the origin check, store content that does not match its schema,
  or read another deployment's data.
- **The public read API**: serves published content, cached at the edge. Most valuable: anything that
  exposes unpublished content or poisons the cache.
- **The panel and the site SDK** in the browser: drafts live in `localStorage`; texts are rendered as
  React text (limited Markdown, no HTML). Most valuable: script injection through content.

Out of scope: the configuration of a deployment (Access policies, who is allowed in, D1 permissions),
which belongs to each site.
