/** The site's parts of the canvas (`CanvasConfig`), registered by `startCanvas`. */
import type { CanvasConfig } from "../config.ts";

let current: CanvasConfig | null = null;

export function setCanvasConfig(c: CanvasConfig) {
  current = c;
}

export function canvasConfig(): CanvasConfig {
  if (!current) throw new Error("startCanvas() was not called");
  return current;
}
