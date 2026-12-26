// Makes a DMG on this Mac, to pass on to someone. Releases for everyone come from `npm run release`.
import { execFileSync } from 'child_process'
import { build } from './mac.mjs'

const dir = build('dmg')
console.log(`\nDone. It's in ${dir}`)
execFileSync('open', [dir])
