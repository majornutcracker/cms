// Builds the package's stylesheets into dist/:
//   styles.css               the panel, precompiled (Tailwind, panel-* tokens and the editor's utilities)
//   theme.css                the panel-* tokens and base as Tailwind 4 source, for a client that styles
//                            its own settings components with Tailwind
//   editor/canvas/canvas.css imported by the canvas entry (dist/editor/canvas/start.js)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => join(root, ...p);
const watch = process.argv.includes("--watch");

mkdirSync(at("dist/editor/canvas"), { recursive: true });
copyFileSync(at("src/editor/styles.css"), at("dist/theme.css"));
copyFileSync(
  at("src/editor/canvas/canvas.css"),
  at("dist/editor/canvas/canvas.css"),
);

// The Tailwind CLI (@tailwindcss/cli), from node_modules/.bin: run this script through `yarn build`
execFileSync(
  "tailwindcss",
  [
    "-i",
    at("css/panel.css"),
    "-o",
    at("dist/styles.css"),
    ...(watch ? ["--watch"] : ["--minify"]),
  ],
  { stdio: "inherit", cwd: root },
);
