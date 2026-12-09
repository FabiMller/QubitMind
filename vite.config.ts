import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // Offline-First-App: mathjs + KaTeX bewusst im Bundle
    chunkSizeWarningLimit: 1600,
  },
});
