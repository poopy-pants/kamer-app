import type { Floor, FloorLook } from './types'
import { mix } from './parts'

/**
 * Floor materials. Each draws one repeating piece, in cm, as shapes and lines.
 * The plan and the 3D view both use it, so a floor is the same in either.
 */
export type Ink = { d: string; fill?: string; line?: string; w?: number }
export interface Piece { w: number; h: number; base: string; ink: Ink[] }
export interface Finish { kind: Floor; c: string; size: number; turn: number; g: string }
interface Material { name: string; group: string; colours: string[]; size?: number; sizeName?: string; turn?: number; second?: string; g?: string; shine?: number; draw: (f: Finish) => Piece }

const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`
const tone = (c: string, k: number) => (k < 0 ? mix(c, '#000000', -k) : mix(c, '#ffffff', k))
/** Always the same "random" numbers, so a floor doesn't change each time it's drawn. */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const SHADES = [0, 0.07, -0.05, 0.03, -0.08, 0.1, -0.02, 0.05]

function boards(f: Finish, long: number, grain: boolean, gap: number): Piece {
  const s = f.size, ink: Ink[] = [], cuts = [0.22, 0.68, 0.45, 0.9], r = dice(7)
  for (let k = 0; k < 4; k++) {
    const y = k * s, a = cuts[k] * long, b = a - long / 2 < 0 ? a + long / 2 : a - long / 2, [x0, x1] = [Math.min(a, b), Math.max(a, b)]
    ink.push({ d: box(0, y, long, s), fill: tone(f.c, SHADES[k * 2]) }, { d: box(x0, y, x1 - x0, s), fill: tone(f.c, SHADES[k * 2 + 1]) })
    if (grain) for (let g = 0; g < 5; g++) { const gx = r() * long * 0.7, gy = y + s * (0.15 + r() * 0.7), gl = long * (0.12 + r() * 0.18); ink.push({ d: `M${gx} ${gy}q${gl / 2} ${s * 0.07} ${gl} 0`, line: tone(f.c, -0.13), w: 0.35 }) }
    ink.push({ d: `M0 ${y}h${long}M${x0} ${y}v${s}M${x1} ${y}v${s}`, line: tone(f.c, -0.3), w: gap })
  }
  return { w: long, h: s * 4, base: f.c, ink }
}
function specks(f: Finish, size: number, n: number, colours: string[], big: [number, number], seed: number): Piece {
  const r = dice(seed), ink: Ink[] = []
  for (let k = 0; k < n; k++) {
    const m = big[0] + r() * (big[1] - big[0]), x = m + r() * (size - 2 * m), y = m + r() * (size - 2 * m), a = r() * 6.28, sides = 4 + Math.floor(r() * 3)
    ink.push({ d: 'M' + Array.from({ length: sides }, (_, i) => { const t = a + (i / sides) * 6.28, q = m * (0.6 + r() * 0.4); return `${(x + Math.cos(t) * q).toFixed(2)} ${(y + Math.sin(t) * q).toFixed(2)}` }).join('L') + 'Z', fill: colours[k % colours.length] })
  }
  return { w: size, h: size, base: f.c, ink }
}

const WOODS = ['#dcc7a6', '#c79f6d', '#a97c50', '#937053', '#6b4a35', '#4a3a31', '#b9b2a6', '#ece2d0']
const TILES = ['#f1f1ee', '#d9dcdc', '#b9bcbc', '#6f7479', '#33373c', '#e4d8c3', '#c98f6b', '#9fb7ae', '#8fa9c0', '#d8b4a8']
const STONES = ['#f0eeea', '#dcd6cc', '#b7b2a8', '#8b8f92', '#4a4e52', '#c9b495']

export const MATERIALS: Record<Exclude<Floor, 'walnut'>, Material> = {
  oak: { name: 'Wood planks', group: 'Wood', colours: WOODS, size: 14, sizeName: 'Plank width', draw: (f) => boards(f, 240, true, 0.6) },
  herringbone: { name: 'Herringbone', group: 'Wood', colours: WOODS, size: 9, sizeName: 'Block width', turn: 45, draw: (f) => {
    const a = f.size, L = a * 4, T = L * 2, ink: Ink[] = []
    for (let k = -8; k < 16; k++) for (const s of [-T, 0, T]) {
      const add = (x: number, y: number, w: number, h: number, n: number) => { if (x + w > 0 && x < T && y + h > 0 && y < T) ink.push({ d: box(x, y, w, h), fill: tone(f.c, SHADES[((n % 8) + 8) % 8]), line: tone(f.c, -0.3), w: 0.5 }) }
      add(k * a, k * a + s, L, a, k * 3); add(k * a, (k + 1) * a + s, a, L, k * 3 + 1)
    }
    return { w: T, h: T, base: f.c, ink }
  } },
  parquet: { name: 'Parquet', group: 'Wood', colours: WOODS, size: 7, sizeName: 'Block width', draw: (f) => {
    const a = f.size, S = a * 4, ink: Ink[] = []
    for (const [X, Y, up] of [[0, 0, 0], [S, 0, 1], [0, S, 1], [S, S, 0]]) for (let k = 0; k < 4; k++) ink.push({ d: up ? box(X + k * a, Y, a, S) : box(X, Y + k * a, S, a), fill: tone(f.c, SHADES[(k * 3 + X + up) % 8] ?? 0), line: tone(f.c, -0.28), w: 0.45 })
    return { w: S * 2, h: S * 2, base: f.c, ink }
  } },
  laminate: { name: 'Laminate', group: 'Wood', colours: ['#cdbfa9', '#b9b2a6', '#a3978a', '#8a7a69', '#d9d2c5', '#6e6257', '#c4a27a', '#55504c'], size: 19, sizeName: 'Board width', draw: (f) => { const p = boards(f, 256, true, 1); for (let k = 0; k < 4; k++) p.ink.push({ d: `M0 ${k * f.size + 1}h256`, line: tone(f.c, 0.25), w: 0.5 }); return p } },
  deck: { name: 'Decking', group: 'Outside', colours: ['#a97c50', '#8a6a4c', '#6b4a35', '#9a9791', '#c79f6d', '#5b5f63'], size: 14, sizeName: 'Board width', draw: (f) => { const s = f.size, ink: Ink[] = []; for (let k = 0; k < 4; k++) { ink.push({ d: box(0, k * s, 200, s), fill: tone(f.c, SHADES[k]) }); for (let g = 1; g < 5; g++) ink.push({ d: `M0 ${k * s + (s * g) / 5}h200`, line: tone(f.c, -0.12), w: 0.4 }); ink.push({ d: `M0 ${k * s}h200`, line: tone(f.c, -0.65), w: 1.6 }) } return { w: 200, h: s * 4, base: f.c, ink } } },
  tile: { name: 'Square tiles', group: 'Tiles', colours: TILES, size: 60, sizeName: 'Tile size', second: 'Grout', shine: 0.35, draw: (f) => { const s = f.size, ink: Ink[] = []; for (let k = 0; k < 4; k++) ink.push({ d: box((k % 2) * s, (k >> 1) * s, s, s), fill: tone(f.c, SHADES[k] * 0.3), line: f.g, w: Math.min(1, s * 0.05) }); return { w: s * 2, h: s * 2, base: f.c, ink } } },
  brick: { name: 'Brick tiles', group: 'Tiles', colours: TILES, size: 30, sizeName: 'Tile length', second: 'Grout', shine: 0.35, draw: (f) => { const s = f.size, h = s / 2, w = Math.min(0.9, s * 0.05), ink: Ink[] = []; for (const [x, y, k] of [[0, 0, 0], [s, 0, 1], [-s / 2, h, 2], [s / 2, h, 3], [s * 1.5, h, 2]]) ink.push({ d: box(x, y, s, h), fill: tone(f.c, SHADES[k] * 0.4), line: f.g, w }); return { w: s * 2, h: s, base: f.c, ink } } },
  hex: { name: 'Hexagon tiles', group: 'Tiles', colours: TILES, size: 20, sizeName: 'Tile width', second: 'Grout', shine: 0.35, draw: (f) => { const s = f.size, R = s / Math.sqrt(3), H = R * 3, ink: Ink[] = []; for (const [x, y, k] of [[0, 0, 0], [s, 0, 0], [0, H, 0], [s, H, 0], [s / 2, H / 2, 1]]) ink.push({ d: 'M' + Array.from({ length: 6 }, (_, i) => `${(x + R * Math.sin((i * Math.PI) / 3)).toFixed(3)} ${(y - R * Math.cos((i * Math.PI) / 3)).toFixed(3)}`).join('L') + 'Z', fill: tone(f.c, k * 0.04), line: f.g, w: Math.min(0.9, s * 0.06) }); return { w: s, h: H, base: f.c, ink } } },
  checker: { name: 'Checked tiles', group: 'Tiles', colours: ['#33373c', '#6f7479', '#7a5439', '#5c7a6a', '#4f6f8f', '#b5654a'], size: 40, sizeName: 'Tile size', second: 'Second colour', g: '#f1f1ee', shine: 0.35, draw: (f) => { const s = f.size; return { w: s * 2, h: s * 2, base: mix(f.c, f.g, 0.5), ink: [0, 1, 2, 3].map((k) => ({ d: box((k % 2) * s, (k >> 1) * s, s, s), fill: k === 0 || k === 3 ? f.c : f.g, line: mix(f.c, f.g, 0.5), w: 0.5 })) } } },
  marble: { name: 'Marble', group: 'Stone', colours: STONES, size: 80, sizeName: 'Slab size', shine: 0.2, draw: (f) => {
    const s = f.size, ink: Ink[] = [], r = dice(11), vein = tone(f.c, parseInt(f.c.slice(1, 3), 16) < 110 ? 0.35 : -0.22)
    for (let k = 0; k < 4; k++) {
      const X = (k % 2) * s, Y = (k >> 1) * s
      ink.push({ d: box(X, Y, s, s), fill: tone(f.c, SHADES[k] * 0.25) })
      for (let v = 0; v < 5; v++) { let x = X + s * r() * 0.5, y = Y + s * r(), d = `M${x.toFixed(1)} ${y.toFixed(1)}`; for (let q = 0; q < 6; q++) { x = Math.min(X + s, x + s * (0.06 + r() * 0.13)); y = Math.min(Y + s, Math.max(Y, y + s * (r() - 0.5) * 0.24)); d += `L${x.toFixed(1)} ${y.toFixed(1)}` } ink.push({ d, line: mix(f.c, vein, v < 2 ? 0.75 : 0.4), w: v < 2 ? s * 0.009 : s * 0.004 }) }
      ink.push({ d: box(X, Y, s, s), line: tone(f.c, -0.16), w: 0.4 })
    }
    return { w: s * 2, h: s * 2, base: f.c, ink }
  } },
  stone: { name: 'Stone paving', group: 'Outside', colours: ['#a9a294', '#8b8f92', '#c9b495', '#6c6f70', '#b58d70'], size: 60, sizeName: 'Stone size', second: 'Joints', g: '#7c776c', draw: (f) => { const s = f.size, h = s / 2, w = 1.8; return { w: s * 2, h: s * 2, base: f.c, ink: ([[0, 0, s, s], [s, 0, s, h], [s, h, h, h], [s + h, h, h, s], [0, s, h, h], [h, s, s, h], [0, s + h, s, h], [s, s + h, s, h]] as const).map(([x, y, a, b], k) => ({ d: box(x, y, a, b), fill: tone(f.c, SHADES[k]), line: f.g, w })) } } },
  terrazzo: { name: 'Terrazzo', group: 'Stone', colours: ['#e9e5dd', '#d6cfc4', '#b9bab8', '#4a4e52', '#e6cfc4', '#c5d2c9'], shine: 0.3, draw: (f) => specks(f, 60, 95, ['#b5654a', '#6f7479', '#d8b277', '#f7f5f0', '#7d8f86', tone(f.c, -0.3)], [0.5, 1.9], 5) },
  concrete: { name: 'Concrete', group: 'Stone', colours: ['#b9bab8', '#d2d2cf', '#94979a', '#6c7074', '#c4bbad'], shine: 0.55, draw: (f) => specks(f, 200, 70, [tone(f.c, 0.035), tone(f.c, -0.03)], [6, 24], 3) },
  carpet: { name: 'Carpet', group: 'Soft', colours: ['#c4bdb6', '#8b939c', '#4b5058', '#cdb99a', '#4f6f8f', '#6f8a72', '#b5654a', '#7d6480'], shine: 1, draw: (f) => specks(f, 40, 220, [tone(f.c, 0.09), tone(f.c, -0.09), tone(f.c, -0.05)], [0.4, 0.9], 9) },
  vinyl: { name: 'Vinyl', group: 'Soft', colours: ['#d9d2c5', '#b9bcbc', '#8fa9c0', '#9fb7ae', '#6f7479', '#e4d8c3'], shine: 0.45, draw: (f) => specks(f, 50, 60, [tone(f.c, 0.12), tone(f.c, -0.08)], [0.3, 0.8], 13) },
  grass: { name: 'Grass', group: 'Outside', colours: ['#a5bb8c', '#86a56c', '#6d8c57', '#c2b98a'], shine: 1, draw: (f) => { const r = dice(17), ink: Ink[] = []; for (let k = 0; k < 90; k++) { const x = 1 + r() * 56, y = 6 + r() * 53; ink.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)}l${((r() - 0.5) * 3).toFixed(1)} ${(-2 - r() * 3).toFixed(1)}`, line: tone(f.c, k % 3 ? -0.14 : 0.14), w: 0.7 }) } return { w: 60, h: 60, base: f.c, ink } } },
  paver: { name: 'Brick paving', group: 'Outside', colours: ['#a8624a', '#8d5442', '#b98a6a', '#8b8f92', '#5f6366', '#c4a78c'], size: 22, sizeName: 'Brick length', turn: 45, second: 'Joints', g: '#6f5a4c', draw: (f) => {
    const a = f.size / 2, L = a * 2, T = L * 2, ink: Ink[] = []
    for (let k = -4; k < 8; k++) for (const s of [-T, 0, T]) {
      const put = (x: number, y: number, w: number, h: number, n: number) => { if (x + w > 0 && x < T && y + h > 0 && y < T) ink.push({ d: box(x, y, w, h), fill: tone(f.c, SHADES[((n % 4) + 4) % 4]), line: f.g, w: 0.8 }) }
      put(k * a, k * a + s, L, a, k); put(k * a, (k + 1) * a + s, a, L, k + 2)
    }
    return { w: T, h: T, base: f.c, ink }
  } },
  cobble: { name: 'Cobbles', group: 'Outside', colours: ['#8b8f92', '#6c6f70', '#a9a294', '#a07c66', '#4a4e52'], size: 11, sizeName: 'Stone size', second: 'Joints', g: '#57544d', draw: (f) => { const s = f.size, r = dice(23), ink: Ink[] = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const m = s * 0.07, w = s - m * 2, q = s * 0.28; ink.push({ d: `M${x * s + m + q} ${y * s + m}h${w - 2 * q}q${q} 0 ${q} ${q}v${w - 2 * q}q0 ${q} ${-q} ${q}h${2 * q - w}q${-q} 0 ${-q} ${-q}v${2 * q - w}q0 ${-q} ${q} ${-q}Z`, fill: tone(f.c, (r() - 0.5) * 0.3) }) } return { w: s * 4, h: s * 4, base: f.g, ink } } },
  gravel: { name: 'Gravel', group: 'Outside', colours: ['#b8b0a2', '#9a9791', '#cbb894', '#8a7f74', '#dedad2'], shine: 1, draw: (f) => specks(f, 60, 420, [tone(f.c, 0.2), tone(f.c, -0.16), tone(f.c, 0.08), tone(f.c, -0.28), tone(f.c, -0.06)], [0.9, 2], 29) },
  tar: { name: 'Tar', group: 'Garden', colours: ['#4a4d50', '#3a3d40', '#65686b'], shine: 1, draw: (f) => specks(f, 60, 200, [tone(f.c, 0.1), tone(f.c, -0.16), tone(f.c, 0.05)], [0.3, 0.8], 31) },
  soil: { name: 'Soil', group: 'Garden', colours: ['#6b4f3c', '#54402f', '#7d5f48', '#8a4f38'], shine: 1, draw: (f) => specks(f, 60, 190, [tone(f.c, 0.12), tone(f.c, -0.2), tone(f.c, -0.1)], [0.5, 1.7], 37) },
  bark: { name: 'Bark chips', group: 'Garden', colours: ['#8a5a3c', '#6f4a33', '#a3714e'], shine: 1, draw: (f) => { const r = dice(41), ink: Ink[] = []; for (let k = 0; k < 170; k++) { const x = 4 + r() * 52, y = 4 + r() * 52, a = r() * 3.14, l = 1.4 + r() * 2.4; ink.push({ d: `M${(x - Math.cos(a) * l).toFixed(1)} ${(y - Math.sin(a) * l).toFixed(1)}L${(x + Math.cos(a) * l).toFixed(1)} ${(y + Math.sin(a) * l).toFixed(1)}`, line: tone(f.c, (r() - 0.5) * 0.6), w: 1.7 }) } return { w: 60, h: 60, base: f.c, ink } } },
  sand: { name: 'Sand', group: 'Garden', colours: ['#dcc59a', '#e8d9b8', '#cbb083'], shine: 1, draw: (f) => specks(f, 40, 130, [tone(f.c, 0.14), tone(f.c, -0.1)], [0.25, 0.6], 43) },
  water: { name: 'Water', group: 'Garden', colours: ['#6fb3c4', '#4f97b5', '#8ccbd0', '#3f7f8f'], shine: 0.08, draw: (f) => { const r = dice(47), ink: Ink[] = []; for (let k = 0; k < 16; k++) { const x = r() * 90, y = 5 + r() * 110, l = 16 + r() * 14; ink.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)}q${l / 4} -3 ${l / 2} 0t${l / 2} 0`, line: tone(f.c, k % 3 ? 0.28 : -0.1), w: 1.1 }) } return { w: 120, h: 120, base: f.c, ink } } },
}
export const GROUPS = ['Wood', 'Tiles', 'Stone', 'Soft', 'Outside']
/** For the ground around the house. */
export const GROUND_KINDS: Floor[] = ['grass', 'paver', 'cobble', 'gravel', 'concrete', 'tar', 'stone', 'deck', 'soil', 'bark', 'sand', 'water']
const HEX = /^#[0-9a-f]{6}$/i

/** Fills in what hasn't been chosen, and passes over anything that isn't a floor. */
export function finishOf(r: FloorLook): Finish {
  const old = r.floor === 'walnut', kind = old || !(r.floor in MATERIALS) ? 'oak' : (r.floor as Exclude<Floor, 'walnut'>), m = MATERIALS[kind]
  const c = r.color && HEX.test(r.color) ? r.color : old ? '#937053' : m.colours[0]
  return { kind, c, size: Math.max(2, Math.min(300, r.size || m.size || 60)), turn: (m.turn ?? 0) + (r.turn || 0), g: r.grout && HEX.test(r.grout) ? r.grout : m.g ?? tone(c, parseInt(c.slice(1, 3), 16) < 90 ? 0.2 : -0.16) }
}
export const materialOf = (f: Finish) => MATERIALS[f.kind as Exclude<Floor, 'walnut'>]
export const pieceOf = (f: Finish) => materialOf(f).draw(f)
export const finishId = (f: Finish) => `f-${f.kind}-${f.c.slice(1)}-${Math.round(f.size * 10)}-${f.turn}-${f.g.slice(1)}`
