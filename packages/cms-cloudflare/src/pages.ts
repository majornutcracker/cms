/**
 * The core's APIs as Cloudflare Pages Functions: each handler becomes a `PagesFunction` that builds
 * the ports from `env` (D1, Access, deploy hook) and `waitUntil`. The site keeps its routes as files
 * in `functions/` and exports these handlers from them.
 */
import {
  createCmsApi,
  createPublicApi,
  type CmsConfig,
  type Handler,
  type PublicConfig,
  type PublicHandler,
} from "@majornutcracker/cms/server";
import { accessIdentity, type AccessEnv } from "./access.ts";
import { withEdgeCache, type CachedParams } from "./cache.ts";
import { d1Store } from "./d1-store.ts";
import { deployHook } from "./deploy-hook.ts";

/** Variables and bindings of the editor's Pages project. */
export interface CmsEnv extends AccessEnv {
  /** The D1 database with the cms_ tables (shared with the site) */
  DB?: D1Database;
  /** Optional: the R2 bucket of the promotion's images (without it, they are kept in D1) */
  BUCKET?: R2Bucket;
  /** Deploy hook of the site's production branch: called after each publication */
  DEPLOY_HOOK_URL?: string;
}

/** Bindings of the site's Pages project that the public API uses. */
export interface PublicEnv {
  DB?: D1Database;
  /** The editor's bucket, if it has one */
  BUCKET?: R2Bucket;
}

/** What the middleware leaves for the handlers. */
export type CmsData = { user?: string };

const paramsOf = (params: Record<string, string | string[]>) =>
  Object.fromEntries(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ) as Record<string, string>;

/**
 * The editor's API as Pages Functions. `middleware` goes in `functions/api/_middleware.ts`, so every
 * route needs a verified user; each handler goes in its route's file.
 */
export function createPagesCms(config: CmsConfig) {
  const api = createCmsApi(config);

  // Fails closed: without the middleware in front (no verified user), no handler runs
  const mount =
    (handler: Handler): PagesFunction<CmsEnv, string, CmsData> =>
    ({ request, env, data, params, waitUntil }) =>
      !data.user
        ? Response.json({ error: "unauthorized" }, { status: 401 })
        : handler(request, {
            store: env.DB ? d1Store(env.DB, env.BUCKET) : null,
            deployer: env.DEPLOY_HOOK_URL
              ? deployHook(env.DEPLOY_HOOK_URL)
              : null,
            background: (task) => waitUntil(task),
            user: data.user,
            params: paramsOf(params),
          });

  const middleware: PagesFunction<CmsEnv, string, CmsData> = async ({
    request,
    env,
    data,
    next,
  }) => {
    const result = await api.guard(request, accessIdentity(env));
    if (typeof result !== "string") return result;
    data.user = result;
    return next();
  };

  return {
    middleware,
    me: mount(api.me),
    documents: {
      list: mount(api.documents.list),
      get: mount(api.documents.get),
      publish: mount(api.documents.publish),
      history: mount(api.documents.history),
      version: mount(api.documents.version),
      restore: mount(api.documents.restore),
    },
    promotion: {
      get: mount(api.promotion.get),
      save: mount(api.promotion.save),
      remove: mount(api.promotion.remove),
    },
    entries: {
      list: mount(api.entries.list),
      create: mount(api.entries.create),
      get: mount(api.entries.get),
      save: mount(api.entries.save),
      publish: mount(api.entries.publish),
      withdraw: mount(api.entries.withdraw),
      discard: mount(api.entries.discard),
      remove: mount(api.entries.remove),
      history: mount(api.entries.history),
      version: mount(api.entries.version),
    },
  };
}

/** The site's public API as Pages Functions, behind the CDN cache. */
export function createPagesPublicApi(config: PublicConfig) {
  const api = createPublicApi(config);

  const mount =
    (handler: PublicHandler, cached?: CachedParams): PagesFunction<PublicEnv> =>
    ({ request, env, params, waitUntil }) =>
      withEdgeCache(
        request,
        waitUntil,
        (address) =>
          handler(new Request(address), {
            store: env.DB ? d1Store(env.DB, env.BUCKET) : null,
            params: paramsOf(params),
          }),
        cached,
      );

  return {
    versions: mount(api.versions),
    document: mount(api.document),
    promotion: mount(api.promotion),
    image: mount(api.image),
    entries: {
      list: mount(api.entries.list, { pagina: /^[1-9]\d{0,3}$/ }),
      entry: mount(api.entries.entry),
    },
  };
}
