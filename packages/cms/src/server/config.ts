import type { z } from "zod";
import type { Collection } from "../schema/collection-schema.ts";
import type { PromotionSchemas } from "../schema/promotion-schema.ts";
import type { ServerMessages } from "./messages.ts";

/** A content document of the site. */
export interface DocumentDefinition<Kind extends string = string> {
  /** Lowercase letters, digits and hyphens */
  id: string;
  /** Name in the editor */
  name: string;
  /** Kind of document (`pagina`, `layout`…): the editor groups and edits them by kind */
  kind: Kind;
  /** Page of the site where the document is seen and edited */
  route: string;
  /** Validates the document before it is published */
  schema: z.ZodType;
  /** Content in the repository: what the site shows until it is published, and the first draft */
  initial: unknown;
}

/** What each site gives the editor's API. */
export interface CmsConfig {
  documents: DocumentDefinition[];
  /** Current version of the documents' structure (see `createMigration`) */
  schemaVersion: number;
  /** Brings a document of an older version to `schemaVersion` (restoring an old version) */
  migrate: (id: string, doc: unknown) => unknown;
  /** Changes a document right before it is published (for example, the date of the legal pages) */
  beforePublish?: (id: string, doc: unknown) => unknown;
  /**
   * Schemas of the promotion module («Avisos»), built with the site's destinations
   * (`createPromotionSchemas`). Without them, its routes answer 404
   */
  promotion?: PromotionSchemas;
  /** The site's collections (news, a blog…), if it has any. Without them, their routes answer 404 */
  collections?: readonly Collection[];
  messages?: Partial<ServerMessages>;
}

/** What each site gives the public API. */
export interface PublicConfig {
  /** Time zone of the site: a promotion element shows until the end of its last day there */
  timeZone: string;
  /** The same collections as the editor's API, if the site has any */
  collections?: readonly Collection[];
}
