import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The canvas paints the pages with the site's own code
    alias: { "@site": at("../site/src") },
    // One copy of React and of the router for the panel, the canvas and the site's code
    dedupe: ["react", "react-dom", "react-router-dom"],
  },
  build: {
    rollupOptions: {
      input: { panel: at("index.html"), canvas: at("lienzo.html") },
    },
  },
  // In development, /api/* goes to the Pages Functions that `yarn dev:api` serves on port 8789
  server: {
    proxy: { "/api": "http://localhost:8789" },
  },
});
