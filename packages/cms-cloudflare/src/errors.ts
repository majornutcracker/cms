/** A database where nothing was ever published has no tables yet. */
export const noTables = (e: unknown) => String(e).includes("no such table");
