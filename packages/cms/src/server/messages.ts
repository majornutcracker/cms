/** Messages the API returns for the editor to show. Spanish by default; a site can replace them. */
export interface ServerMessages {
  imageGone: string;
  invalidImage: string;
  imageTooLarge: string;
  notAnImage: string;
  addressTaken: string;
}

export const SPANISH_SERVER_MESSAGES: ServerMessages = {
  imageGone: "Una imagen ya no existe",
  invalidImage: "Imagen no válida",
  imageTooLarge: "La imagen pesa más de 1 MB",
  notAnImage: "El archivo no es una imagen WebP, JPEG o PNG",
  addressTaken: "Ya hay otra con esta dirección",
};
