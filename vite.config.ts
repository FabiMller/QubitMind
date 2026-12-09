import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Node-Umgebung (ohne @types/node)
declare const process: { env: Record<string, string | undefined> };

// Versionskennung = Commit, aus dem gebaut wurde (Cloudflare Pages bzw. Workers Builds setzen das automatisch)
const commit = process.env.CF_PAGES_COMMIT_SHA || process.env.WORKERS_CI_COMMIT_SHA || '';
const build = `${commit ? commit.slice(0, 7) : 'lokal'} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_BUILD__: JSON.stringify(build),
  },
  build: {
    // Offline-First-App: mathjs + KaTeX bewusst im Bundle
    chunkSizeWarningLimit: 1600,
  },
});
