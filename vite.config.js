import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// SINGLE=1 npm run build -> one self-contained HTML file (double-click to play)
const single = !!process.env.SINGLE;

export default defineConfig({
  base: './',
  plugins: single ? [viteSingleFile()] : [],
  build: {
    target: 'es2020',
    assetsInlineLimit: single ? 100000000 : 4096,
    chunkSizeWarningLimit: 4000,
    outDir: single ? 'dist-single' : 'dist',
  },
  server: { port: 5173 },
});
