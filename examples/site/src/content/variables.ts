/**
 * Shared information as variables: a text says «Escríbenos a {correo}» and the site shows the value
 * from the `general` document. No zod: the site uses it too.
 */
import type { General } from "./schema.ts";

export const VARIABLES = [
  {
    key: "telefono",
    name: "Teléfono",
    field: "contacto.telefono",
    help: "Como se muestra en el sitio",
  },
  {
    key: "correo",
    name: "Correo",
    field: "contacto.correo",
    help: "El correo de contacto",
  },
];

/** The value of each variable, from the shared information. */
export function valuesOf(g: General | undefined): Record<string, string> {
  return {
    telefono: g?.contacto.telefono ?? "",
    correo: g?.contacto.correo ?? "",
  };
}
