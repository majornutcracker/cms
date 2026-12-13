/**
 * The public API in Cloudflare's CDN cache (Cache API), for as long as each response's Cache-Control
 * says (s-maxage).
 */
import { NO_STORE } from "@majornutcracker/cms/server";

/** Publication date, the only shape a stamp has. */
const STAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

/**
 * The address a response is cached under: without made-up parameters, which would ask the database
 * every time. Only the stamp (`s`) of a document counts (its path ends in the version): if the database
 * is reset, it tells one «version 1» from another.
 */
export function cacheKey(address: string) {
  const url = new URL(address);
  const stamp = url.searchParams.get("s") ?? "";
  const document = /\/\d+$/.test(url.pathname);
  url.search = document && STAMP.test(stamp) ? `?s=${stamp}` : "";
  return url.href;
}

/** The response from the CDN cache, or it computes it and stores it if it can be cached. */
export async function withEdgeCache(
  request: Request,
  waitUntil: (task: Promise<unknown>) => void,
  compute: () => Promise<Response>,
) {
  const cache = caches.default;
  const key = cacheKey(request.url);
  const cached = await cache.match(key);
  if (cached) return cached;
  const response = await compute();
  if (response.ok && response.headers.get("Cache-Control") !== NO_STORE)
    waitUntil(cache.put(key, response.clone()));
  return response;
}
