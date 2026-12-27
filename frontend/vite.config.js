// #############################################
// Datei: frontend/vite.config.js
// Konfiguration für Vite + React
// #############################################

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        Mannschaftskader: fileURLToPath(new URL("./Mannschaftskader/index.html", import.meta.url)),
      },
    },
  },
  server: {
    port: 5173, // Standard‐Port für dev
  }
});
