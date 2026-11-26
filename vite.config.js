import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Duas páginas: o site (/) e o painel instalável (/admin/)
export default defineConfig({
  plugins: [react()],
  envPrefix: "VITE_", // só variáveis VITE_ vão para o navegador (as chaves secretas do .env nunca)
  build: {
    rollupOptions: {
      input: {
        site: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin/index.html"),
      },
    },
  },
});
