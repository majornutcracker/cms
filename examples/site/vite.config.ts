import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // In development, /api/* goes to the Pages Functions that `yarn dev:api` serves on port 8788
  server: {
    proxy: { "/api": "http://localhost:8788" },
  },
});
