/**
 * The editor's API: @majornutcracker/cms-cloudflare with the site's documents. Each file in
 * functions/api only exports the handler of its route.
 *
 * The documents and their schemas live in the site (examples/site/src/content): the API validates
 * with the same schemas the site is typed with, and its initial content is the site's build copy.
 */
import type { CmsConfig } from "@majornutcracker/cms/server";
import { createPagesCms } from "@majornutcracker/cms-cloudflare";
import { COLLECTIONS } from "../../../site/src/content/collections.ts";
import {
  DOCUMENTS,
  INITIAL,
  migrate,
  SCHEMA_VERSION,
} from "../../../site/src/content/documents.ts";
import { schemaOf } from "../../../site/src/content/schema.ts";

export const config: CmsConfig = {
  documents: DOCUMENTS.map((d) => ({
    ...d,
    schema: schemaOf(d.id),
    initial: INITIAL[d.id],
  })),
  schemaVersion: SCHEMA_VERSION,
  migrate,
  collections: COLLECTIONS,
};

export const cms = createPagesCms(config);
