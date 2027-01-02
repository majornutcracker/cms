/**
 * The public API in Cloudflare's CDN cache (Cache API), for as long as each response's Cache-Control
 * says (s-maxage).
 */
import { NO_STORE } from "@majornutcracker/cms/server";

/** Publication date, the only shape a stamp has. */
const STAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

/** The parameters that change what a route answers, with the only values they can have. */
export type CachedParams = Record<string, RegExp>;

/**
 * The address a response is cached under: without made-up parameters, which would ask the database
 * every time. Only the stamp (`s`) of a document counts (its path ends in the version): if the database
 * is reset, it tells one «version 1» from another. A route can name others in `params`.
 */
export function cacheKey(address: string, params: CachedParams = {}) {
  const url = new URL(address);
  const stamp = url.searchParams.get("s") ?? "";
  const document = /\/\d+$/.test(url.pathname);
  const kept = new URLSearchParams(
    Object.entries(params).flatMap(([name, valid]) => {
      const value = url.searchParams.get(name) ?? "";
      return valid.test(value) ? [[name, value]] : [];
    }),
  );
  url.search = document && STAMP.test(stamp) ? `?s=${stamp}` : `${kept}`;
  return url.href;
}

/**
 * The response from the CDN cache, or it computes it and stores it if it can be cached. `compute` gets the
 * address it is stored under and must answer that one, not the request's: with a discarded parameter in it,
 * the answer would be served to everybody else.
 */
export async function withEdgeCache(
  request: Request,
  waitUntil: (task: Promise<unknown>) => void,
  compute: (address: string) => Promise<Response>,
  params?: CachedParams,
) {
  const cache = caches.default;
  const key = cacheKey(request.url, params);
  const cached = await cache.match(key);
  if (cached) return cached;
  const response = await compute(key);
  if (response.ok && response.headers.get("Cache-Control") !== NO_STORE)
    waitUntil(cache.put(key, response.clone()));
  return response;
}
