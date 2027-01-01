// The website: `npm run site` builds it into docs/ and sends it to GitHub, which shows it at the address below.
// `npm run site look` only builds it and opens it here, without sending anything.
import { execFileSync, spawnSync } from 'child_process'
import { cpSync, mkdirSync } from 'fs'
import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { extname, join, normalize } from 'path'

const PAGE = 'https://poopy-pants.github.io/kamer-app/', SETTINGS = 'https://github.com/poopy-pants/kamer-app/settings/pages', TRY = 'docs/try'
const run = (c, ...a) => { const r = spawnSync(c, a, { stdio: 'inherit', shell: process.platform === 'win32' }); if (r.status !== 0) process.exit(r.status ?? 1) }
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim(), show = (url) => spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore' }).status === 0 || console.log(`  Open ${url}`)

run('npx', 'vite', 'build', '-c', 'vite.site.config.ts')
// Kamer itself, to try in the browser
run('npx', 'vite', 'build', '--mode', 'web'); mkdirSync(TRY, { recursive: true }); cpSync('dist-web', TRY, { recursive: true })

if (process.argv[2] === 'look') {
  const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' }
  createServer(async (q, r) => { const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)), f = join('docs', path.endsWith('/') ? join(path, 'index.html') : path); try { const b = await readFile(f); r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(b) } catch { r.writeHead(404).end('Not there') } })
    .listen(4170, '127.0.0.1', () => { console.log('\nThe website, here only: http://localhost:4170\nPress Ctrl C to stop.\n'); show('http://localhost:4170') })
} else {
  git('add', '-A'); if (git('ls-files', 'keys', '*.key')) { console.error('\nThe signing key was about to go along. Nothing was sent. Check that .gitignore has keys/ in it.\n'); process.exit(1) }
  if (git('status', '--porcelain')) run('git', 'commit', '-q', '-m', 'Update the website')
  run('git', 'push')
  let up = false; try { up = (await fetch(PAGE)).ok } catch { /* offline, or not there yet */ }
  if (up) console.log(`\n✓ Sent. In a minute or two it's at ${PAGE}\n`)
  else { console.log(`\n✓ Sent. One thing left, only this first time, on the page that opens now:\n\n  • Source: Deploy from a branch\n  • Branch: main, and the folder next to it: /docs\n  • Save\n\nA minute or two later it's at ${PAGE}\n`); show(SETTINGS) }
}
