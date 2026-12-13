/**
 * Widgets of the header and the footer: the ribbon, each menu button, the header's button, each legal
 * link, the contact… The site marks them with useWidget (`data-ed-widget="doc|path"`, with its
 * type); the panel selects them one by one and shows only their settings. Which ones there are and
 * their names come from the site's configuration (`widgets`).
 */
import { config } from "./config.ts";

/** Name of each widget type. */
export const widgetName = (type: string): string | undefined =>
  config().widgets.names[type];

/** If the widget is an element of a list: «menu.2» → { lista: "menu", indice: 2 } */
export function listOf(path: string) {
  const lists = config().widgets.lists;
  const m = /^(.+)\.(\d+)$/.exec(path);
  if (!m || !(m[1] in lists)) return null;
  return { list: m[1], index: Number(m[2]), type: lists[m[1]] };
}

/** A new button for a list, with example text. */
export const newListItem = (list: string, docs: Record<string, unknown>) =>
  config().widgets.newInList(list, docs);

/** The region a widget belongs to: the contact belongs to the shared info, but it is in the footer. */
export function widgetRegion(
  docId: string,
  type: string,
): { docId: string; region: "header" | "footer" } {
  const { widgets, sharedInfo } = config();
  return {
    docId: docId === sharedInfo.docId ? (widgets.hosts[type] ?? docId) : docId,
    region: widgets.footerTypes.includes(type) ? "footer" : "header",
  };
}
