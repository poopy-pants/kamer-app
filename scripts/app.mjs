// Builds the newest Kamer and puts it in Applications. The copy it replaces goes to the Trash. Your plans are kept.
import { execFileSync, spawnSync } from 'child_process'
import { accessSync, constants, existsSync, mkdirSync, renameSync } from 'fs'
import { homedir, tmpdir } from 'os'
import { build } from './mac.mjs'

const from = `${build('app')}/Kamer.app`
let folder = process.env.KAMER_FOLDER ?? '/Applications'
try { accessSync(folder, constants.W_OK) } catch { folder = `${homedir()}/Applications`; mkdirSync(folder, { recursive: true }) }
const to = `${folder}/Kamer.app`

if (spawnSync('pkill', ['-x', 'kamer']).status === 0) await new Promise((r) => setTimeout(r, 1200)) // close the old one
if (existsSync(to)) {
  const old = `Kamer ${new Date().toISOString().replace(/[:.]/g, '-')}.app`
  try { renameSync(to, `${homedir()}/.Trash/${old}`) } catch { renameSync(to, `${tmpdir()}/${old}`) } // some Macs keep Terminal out of the Trash
}
execFileSync('ditto', [from, to])
execFileSync('open', [to])
console.log(`\nDone. Kamer is up to date in ${folder}.`)
