import { createHash } from 'crypto'
import { readdirSync, readFileSync, writeFileSync } from 'fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** GitHub lets a browser hold on to a file for ten minutes. So every link to a script or the styles says which version it wants, and a new one is fetched at once. */
const fresh = (): Plugin => ({
  name: 'fresh', writeBundle(o) {
    const dir = o.dir!, at = `${dir}/assets`, names = readdirSync(at).filter((f) => /\.(js|css)$/.test(f)), sum = createHash('sha1'); for (const f of names.sort()) sum.update(readFileSync(`${at}/${f}`))
    const v = sum.digest('hex').slice(0, 8), mark = (t: string) => names.reduce((s, f) => s.replace(new RegExp(`(["'\`/])${f.replace('.', '\\.')}(?=["'\`])`, 'g'), `$1${f}?v=${v}`), t)
    for (const f of [`${dir}/index.html`, ...names.filter((n) => n.endsWith('.js')).map((n) => `${at}/${n}`)]) writeFileSync(f, mark(readFileSync(f, 'utf8')))
  },
})
// The website: `site` goes to `docs`, and GitHub shows that. `npm run site` builds it and sends it there.
export default defineConfig({
  root: 'site', base: './', publicDir: 'public', clearScreen: false, plugins: [fresh()],
  build: { outDir: '../docs', emptyOutDir: false, chunkSizeWarningLimit: 1200, assetsInlineLimit: 0, modulePreload: { polyfill: false }, rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
})
