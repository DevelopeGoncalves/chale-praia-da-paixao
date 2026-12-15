import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages não deixa configurar cabeçalhos (como o Netlify fazia), então a regra de segurança
// de conteúdo (CSP) vai dentro das páginas, só no build. (frame-ancestors só funciona por cabeçalho.)
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self'",
  "connect-src 'self' https://tceewbmvuguklvrofnjb.supabase.co wss://tceewbmvuguklvrofnjb.supabase.co",
  "frame-src https://www.google.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");
const cspNoHtml = () => ({
  name: "csp-no-html",
  apply: "build",
  transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`),
});

// Duas páginas: o site (/) e o painel instalável (/admin/)
export default defineConfig({
  plugins: [react(), cspNoHtml()],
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
