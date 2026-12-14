/**
 * Who makes the request, with Cloudflare Access. Access already protects the whole host, but the API
 * does not rely on that: on every request it verifies the JWT Access sets (Cf-Access-Jwt-Assertion
 * header) with the team's public keys, and that it is for this application (aud), from this team
 * (iss) and not expired.
 *
 * Locally (localhost, without ACCESS_*), DEV_EMAIL is used, and only if it is set. On any other host
 * without ACCESS_*, nobody gets in.
 */
import type { Identity } from "@majornutcracker/cms/server";

export interface AccessEnv {
  /** Cloudflare Access team, for example «my-team.cloudflareaccess.com» */
  ACCESS_TEAM_DOMAIN?: string;
  /** Application Audience (AUD) Tag of the editor's Access application */
  ACCESS_AUD?: string;
  /** Local only (.dev.vars): the email of whoever is testing */
  DEV_EMAIL?: string;
}

type Jwk = JsonWebKey & { kid: string };

let keys: { team: string; keys: Jwk[]; expires: number } | null = null;

const b64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
const part = <T>(s: string) =>
  JSON.parse(new TextDecoder().decode(b64url(s))) as T;

async function keysOf(team: string) {
  if (keys && keys.team === team && keys.expires > Date.now()) return keys.keys;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error(`Access certs: HTTP ${r.status}`);
  const body = (await r.json()) as { keys: Jwk[] };
  keys = { team, keys: body.keys, expires: Date.now() + 60 * 60 * 1000 };
  return body.keys;
}

async function verify(token: string, team: string, aud: string) {
  const [h, p, signature] = token.split(".");
  if (!h || !p || !signature) return null;
  const header = part<{ kid?: string; alg?: string }>(h);
  if (header.alg !== "RS256") return null;
  const jwk = (await keysOf(team)).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    b64url(signature),
    new TextEncoder().encode(`${h}.${p}`),
  );
  if (!ok) return null;
  const claims = part<{
    aud?: string | string[];
    iss?: string;
    exp?: number;
    nbf?: number;
    email?: string;
  }>(p);
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!auds.includes(aud)) return null;
  if (claims.iss !== `https://${team}`) return null;
  if (!claims.exp || claims.exp * 1000 < Date.now()) return null;
  // Not valid yet (a minute of leeway for clock skew)
  if (claims.nbf && claims.nbf * 1000 > Date.now() + 60_000) return null;
  return claims.email ?? null;
}

/** Email of whoever makes the request, or null if they are not allowed in. */
export async function whoIs(request: Request, env: AccessEnv) {
  const { hostname } = new URL(request.url);
  if (env.ACCESS_TEAM_DOMAIN && env.ACCESS_AUD) {
    const token = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token) return null;
    try {
      return await verify(token, env.ACCESS_TEAM_DOMAIN, env.ACCESS_AUD);
    } catch (e) {
      console.error("Access:", e);
      return null;
    }
  }
  // Local development only when asked for (DEV_EMAIL in .dev.vars) and on localhost
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  return local && env.DEV_EMAIL ? env.DEV_EMAIL : null;
}

/** The core's `Identity` with Cloudflare Access. */
export const accessIdentity = (env: AccessEnv): Identity => ({
  whoIs: (request) => whoIs(request, env),
});
