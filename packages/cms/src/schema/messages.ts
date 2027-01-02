/**
 * Validation messages the editor shows next to a field. They are read when a value is validated, not
 * when a schema is built, so a site can replace them at any time with `setSchemaMessages`. The default
 * is Spanish, the language of the first site that uses this package.
 */
export interface SchemaMessages {
  required: string;
  maxCharacters: (max: number) => string;
  key: string;
  invalidDestination: string;
  invalidMessage: string;
  emptyCustomMessage: string;
  invalidDate: string;
  emptyPublishedPromotion: string;
  imageTooLarge: string;
  invalidImage: string;
  missingImageFormat: string;
  maxElements: (max: number) => string;
  invalidAddress: string;
}

export const SPANISH_SCHEMA_MESSAGES: SchemaMessages = {
  required: "Es obligatorio",
  maxCharacters: (max) => `Máximo ${max} caracteres`,
  key: "Solo minúsculas, números y guiones",
  invalidDestination: "Destino no válido",
  invalidMessage: "Mensaje no válido",
  emptyCustomMessage: "Escribe el mensaje",
  invalidDate: "Fecha no válida (AAAA-MM-DD)",
  emptyPublishedPromotion:
    "Agrega al menos una imagen o un aviso para publicarlo",
  imageTooLarge: "La imagen pesa más de 1 MB",
  invalidImage: "Imagen no válida",
  missingImageFormat: "Falta el formato de la imagen",
  maxElements: (max) => `Máximo ${max} elementos`,
  invalidAddress: "Solo minúsculas, números y guiones entre palabras",
};

let current = SPANISH_SCHEMA_MESSAGES;

/** Replaces some or all of the validation messages. */
export function setSchemaMessages(messages: Partial<SchemaMessages>) {
  current = { ...current, ...messages };
}

/** The messages in use. */
export const schemaMessages = () => current;
