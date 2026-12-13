/** Responses of the API: JSON, never sniffed, and not cached unless a handler says so. */

export const NO_STORE = "no-store";

export const json = (status: number, body: unknown, cacheControl = NO_STORE) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
    },
  });
