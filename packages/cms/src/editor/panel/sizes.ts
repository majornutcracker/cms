/** Screen sizes of the canvas («Cómo lo veo»). */
export type DeviceSize = "computadora" | "tablet" | "celular";
/**
 * Width of each size: computer 1280; tablet 834 (an 11" iPad Pro upright: inside the site's tablet
 * design, from 768 to 1023, with a little more room than 768); phone 390 (iPhone).
 */
export const WIDTH: Record<DeviceSize, number> = {
  computadora: 1280,
  tablet: 834,
  celular: 390,
};

/**
 * Height of each device's screen (the computer's is whatever space there is): tablet 1194 (11" iPad
 * Pro upright) and phone 844 (iPhone). The canvas simulates that window, shrunk if it does not fit.
 */
export const HEIGHT: Record<DeviceSize, number | null> = {
  computadora: null,
  tablet: 1194,
  celular: 844,
};
