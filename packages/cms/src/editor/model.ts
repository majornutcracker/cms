/**
 * The content as the editor sees it: loosely typed, it only knows the data contract (the keys every
 * site's documents share). Each site types its own documents with its schemas.
 */
import type { Section as SiteSection } from "../site/types.ts";

/** A section of a page, with whatever fields its type has. */
export type Section = SiteSection & Record<string, unknown>;

/** A page: a list of sections. */
export type Page = { secciones: Section[] } & Record<string, unknown>;
