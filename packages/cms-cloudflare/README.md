# @majornutcracker/cms-cloudflare

Cloudflare adapter of `@majornutcracker/cms`.

- `d1Store(db)`: the `Store` on D1, over the `cms_*` tables (`src/tables.ts`), created with
  `CREATE TABLE IF NOT EXISTS` by the editor's requests.
- `accessIdentity(env)`: the `Identity` with Cloudflare Access (JWT in `Cf-Access-Jwt-Assertion`, checked
  against the team's keys, `aud`, `iss` and expiry). On localhost without `ACCESS_*`, `DEV_EMAIL` or
  `local@localhost`.
- `deployHook(url)`: the `Deployer` with a Pages deploy hook (`DEPLOY_HOOK_URL`).
- `withEdgeCache`: the public API in the CDN cache, as long as each response's `Cache-Control` says.
- `createPagesCms(config)` and `createPagesPublicApi(config)`: the core's handlers as Pages Functions
  that read `env` (`DB`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `DEV_EMAIL`, `DEPLOY_HOOK_URL`).

```ts
// functions/_lib/cms.ts
export const cms = createPagesCms(config);
// functions/api/_middleware.ts
export const onRequest = cms.middleware;
// functions/api/documentos.ts
export const onRequestGet = cms.documents.list;
```

Each route keeps its own file in `functions/`, so Pages routing (405 for other methods, static fallback for
unknown paths) stays as it is.
