/**
 * Shared information as variables: a text says «Write to us at {email}» and each site decides which
 * variables exist and where their values come from. Only the mechanism lives here; the list of
 * variables is the site's.
 */

const VARIABLE = /\{(\w+)\}/g;

/** Replaces each `{variable}` with its value; an unknown variable stays as it is. */
export const withVariables = (text: string, values: Record<string, string>) =>
  text.replace(VARIABLE, (m, name: string) => values[name] ?? m);

/** Variables a text uses («Write to us at {email}» → ["email"]). */
export const variablesIn = (text: string) =>
  [...text.matchAll(VARIABLE)].map((m) => m[1]);
