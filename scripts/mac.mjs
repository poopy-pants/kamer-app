// Builds Kamer on this Mac. Shared by `npm run app` and `npm run dmg`.
import { execSync, spawnSync } from 'child_process'

const works = (c, ...a) => spawnSync(c, a, { stdio: 'ignore' }).status === 0
const stop = (m) => { console.error(`\n${m}\n`); process.exit(1) }

export function build(bundle) {
  if (process.platform !== 'darwin') stop('This only works on a Mac.')
  if (!works('xcode-select', '-p')) stop("Apple's command line tools are missing. Run this, then try again:\n\n  xcode-select --install")
  if (!works('cargo', '--version')) stop('Rust is missing. Install it with this, open a new Terminal window, and try again:\n\n  curl --proto "=https" --tlsv1.2 -sSf https://sh.rustup.rs | sh')
  execSync('npm install --no-fund --no-audit', { stdio: 'inherit' })
  // the update files need the signing key, and only releases on GitHub use them
  const r = spawnSync('npx', ['tauri', 'build', '--bundles', bundle, '--config', JSON.stringify({ bundle: { createUpdaterArtifacts: false } })], { stdio: 'inherit' })
  if (r.status !== 0) stop('The build stopped. The lines above say why.')
  return `src-tauri/target/release/bundle/${bundle === 'app' ? 'macos' : bundle}`
}
