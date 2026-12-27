import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the site works under https://<user>.github.io/<repo>/.
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1000 },
});
