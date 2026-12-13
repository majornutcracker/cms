/**
 * The minimum shape the core knows of a site's content. Each site types its own documents and sections
 * with its schemas; these keys are the stored data contract (Spanish, as the first site stored them).
 */

/** A section of a page. */
export interface Section {
  /** Unique in its page; it is also its anchor (#id) */
  id: string;
  /** Type of section: picks the component that paints it */
  tipo: string;
  /** Hidden sections stay in the document, but the site does not paint them */
  visible: boolean;
  /** Optional parts hidden on the site (field names) */
  ocultos?: string[];
}

/** A page: a list of sections. */
export interface Page {
  secciones: Section[];
}
