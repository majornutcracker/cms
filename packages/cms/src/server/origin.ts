/**
 * The request must come from the editor itself. The session cookie also travels with what another site
 * sends to the editor (a form, for example), so having a session is not enough to change something
 * (CSRF). Everything that writes requires the editor's origin and, if it has a body, JSON.
 */
import { json } from "./http.ts";

const READ_ONLY = ["GET", "HEAD"];

/** The rejection response, or null if the request can go on. */
export function rejectCrossOrigin(request: Request) {
  if (READ_ONLY.includes(request.method)) return null;
  // The browser sets Sec-Fetch-Site and a page cannot change it. «same-site» is not enough: the public
  // site is same-site too. Browsers without it send Origin.
  const site = request.headers.get("Sec-Fetch-Site");
  const own = site
    ? site === "same-origin"
    : request.headers.get("Origin") === new URL(request.url).origin;
  if (!own) return json(403, { error: "origin" });
  const type = request.headers.get("Content-Type")?.split(";")[0].trim();
  if (request.method !== "DELETE" && type !== "application/json")
    return json(415, { error: "json" });
  return null;
}
