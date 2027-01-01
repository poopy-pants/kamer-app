import { defineConfig } from 'vite'

// The website: `site` goes to `docs`, and GitHub shows that. `npm run site` builds it and sends it there.
export default defineConfig({
  root: 'site', base: './', publicDir: 'public', clearScreen: false,
  build: { outDir: '../docs', emptyOutDir: false, chunkSizeWarningLimit: 1200, assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
})
