import type { Background, Deployer, Store } from "./ports.ts";

/** What a handler of the editor's API gets besides the request. */
export interface HandlerContext {
  /** null: the store is not configured (the API answers 500) */
  store: Store | null;
  /** null: publishing does not rebuild the site (for example, locally) */
  deployer: Deployer | null;
  background: Background;
  /** Verified email of whoever makes the request (see `guard`) */
  user: string;
  /** Route parameters (`id`, `version`) */
  params: Record<string, string>;
}

export type Handler = (
  request: Request,
  context: HandlerContext,
) => Promise<Response>;

/** What a handler of the site's public API gets besides the request. */
export interface PublicContext {
  /** null: the store is not configured */
  store: Store | null;
  params: Record<string, string>;
}

export type PublicHandler = (
  request: Request,
  context: PublicContext,
) => Promise<Response>;
