import { picOf } from './pics'
import type { Pt } from './types'
import { isStairs, stairPlan, stairWalls } from './stairs'
import { folds, ribbon } from './curtains'
/**
 * What each kind of furniture is made of. The same parts are drawn from above on the plan and stood up in 3D,
 * so the two always agree. Everything scales to the item's own size.
 * x runs left to right, y from the back (against the wall) to the front, z up from the floor. All in cm, from the middle.
 */
/** poly: a flat shape stood up from z. bar: a rod from here to `to`, r thick. */
export interface Part { /** a light that's on */ glow?: boolean; /** a picture, on the front of this */ pic?: string; /** letters for the plan only */ mark?: string; /** a wall beside stairs: 3D stands it up itself, to the ceiling */ tall?: boolean; s: 'box' | 'cyl' | 'ball' | 'poly' | 'bar'; pts?: Pt[]; to?: { x: number; y: number; z: number }; x: number; y: number; z: number; w: number; d: number; h: number; c: string; r: number; glass?: boolean }
/** What the railing on stairs is made of: the posts, and the handrail that goes with their colour. */
export const handrail = (c: string) => mix(c, '#000000', 0.2)
export const METAL = '#6f757d'
const WOOD = '#a97c50', DARK = '#2c2f34', WHITE = '#f4f5f5', STEEL = '#c3c8cc', LEAF = '#5f8f5a', LINEN = '#f1ede4'

export function mix(a: string, b: string, k: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16)
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0')).join('')
}
export const ROUND = new Set(['round', 'stool', 'rrug', 'plant', 'lamp', 'tlamp', 'tripod', 'pendant', 'dome', 'chandelier', 'column', 'cyl', 'umbrella', 'person', 'hottub', 'stairs-spiral', 'tree', 'shrub', 'firepit', 'tramp', 'washline', 'fountain', 'post', 'egg'])
export const ELL = new Set(['corner', 'ldesk', 'lbox'])
/** How deep each arm of an L is. */
export const armOf = (k: string, w: number, d: number) => Math.min(k === 'corner' ? 95 : 60, w * 0.6, d * 0.6)

/** Where something opens: a grip at the front of each door or drawer, seen from above. x: its middle, w: its length. */
export function grips(i: { kind: string; w: number; h: number }): { x: number; w: number }[] {
  const { w, kind } = i, wide = (f: number) => [{ x: 0, w: w * f }], doors = (n: number) => Array.from({ length: n }, (_, k) => ({ x: -w / 2 + (w / n) * (k + 0.5) + (n === 1 ? w / 2 - 9 : (k % 2 ? -1 : 1) * (w / n / 2 - 7)), w: 10 }))
  if (['counter', 'sink', 'sink1', 'sink2'].includes(kind)) return doors(Math.max(1, Math.round(w / 55)))
  if (kind === 'cabinet' || kind === 'wallcab') return doors(Math.max(1, Math.round(w / 50)))
  if (kind === 'fridge2') return [{ x: -6, w: 10 }, { x: 6, w: 10 }]
  if (kind === 'fridge') return [{ x: -w / 2 + 8, w: 10 }]
  if (['cdrawer', 'drawers'].includes(kind)) return wide(0.4)
  if (['stove', 'udish'].includes(kind)) return wide(0.7)
  if (['washer', 'uwash'].includes(kind)) return [{ x: w / 2 - 14, w: 8 }]
  return []
}
export function partsOf(i: { kind: string; w: number; d: number; h: number; color: string; flip?: boolean; steps?: number; open?: boolean; rail?: 'left' | 'right' | 'both'; wall?: 'left' | 'right' | 'both'; pic?: string }): Part[] {
  const { w, d, h, color: m } = i, L = mix(m, '#ffffff', 0.18), D = mix(m, '#000000', 0.2)
  const out: Part[] = []
  const b = (x: number, y: number, z: number, pw: number, pd: number, ph: number, c = m, r = 0) => { if (pw > 0 && pd > 0 && ph > 0) out.push({ s: 'box', x, y, z, w: pw, d: pd, h: ph, c, r }) }
  const c = (x: number, y: number, z: number, pw: number, pd: number, ph: number, col = m) => { out.push({ s: 'cyl', x, y, z, w: pw, d: pd, h: ph, c: col, r: 0 }) }
  const ball = (x: number, y: number, z: number, pw: number, pd: number, ph: number, col = m) => { out.push({ s: 'ball', x, y, z, w: pw, d: pd, h: ph, c: col, r: 0 }) }
  const lit = () => { out[out.length - 1].glow = true }, rod = (x: number, y: number, z: number, x2: number, y2: number, z2: number, r: number, col: string) => { out.push({ s: 'bar', x, y, z, to: { x: x2, y: y2, z: z2 }, w: 0, d: 0, h: 0, c: col, r }) }
  const legs = (lw: number, ld: number, lh: number, col = D, t = 5, ox = 0, oy = 0) => { for (const sx of [-1, 1]) for (const sy of [-1, 1]) b(ox + sx * (lw / 2 - t), oy + sy * (ld / 2 - t), 0, t, t, lh, col) }
  const T = -d / 2, F = d / 2, W2 = w / 2

  if (isStairs(i.kind)) {
    const { treads } = stairPlan(i), n = treads.length, top = (k: number) => (h * (k + 1)) / n
    const bar = (a: Pt, az: number, b: Pt, bz: number, r: number, c: string) => out.push({ s: 'bar', x: a.x, y: a.y, z: az, to: { ...b, z: bz }, w: 0, d: 0, h: 0, c, r })
    treads.forEach((t, k) => {
      const z = i.open ? Math.max(0, top(k) - 5) : 0
      out.push({ s: 'poly', pts: t.poly, x: t.c.x, y: t.c.y, z, w: 0, d: 0, h: top(k) - z, c: k % 2 ? L : m, r: 0 })
      if (i.open && k && i.kind !== 'stairs-spiral') bar(treads[k - 1].c, top(k - 1) - 9, t.c, top(k) - 9, 5, METAL)
    })
    if (i.kind === 'stairs-spiral') { c(0, 0, 0, w * 0.09, d * 0.09, h + 2, METAL) }
    const walls = stairWalls(i).map((pts): Part => ({ s: 'poly', tall: true, pts, x: 0, y: 0, z: 0, w: 0, d: 0, h: h + 1, c: '#7c828b', r: 0 }))
    // sides are named for someone walking up; a mirrored staircase swaps them over
    for (const side of ['l', 'r'] as const) {
      const name = (side === 'l') !== !!i.flip ? 'left' : 'right'
      if ((i.rail !== name && i.rail !== 'both') || (i.kind === 'stairs-spiral' && side === 'r')) continue
      const line = treads.flatMap((t, k) => t[side].map((p) => ({ p: { x: p.x + (t.c.x - p.x) * 0.04, y: p.y + (t.c.y - p.y) * 0.04 }, z: top(k) })))
      line.forEach((q, k) => { bar(q.p, q.z, q.p, q.z + 90, 1, METAL); if (k) bar(line[k - 1].p, line[k - 1].z + 90, q.p, q.z + 90, 2.5, D) })
    }
    return [...(i.flip ? out.map((p) => ({ ...p, x: -p.x, pts: p.pts?.map((q) => ({ x: -q.x, y: q.y })), to: p.to && { ...p.to, x: -p.to.x } })) : out), ...walls]
  }

  switch (i.kind) {
    case 'sofa': {
      const arm = Math.min(18, w * 0.16), back = Math.min(22, d * 0.26), seat = Math.min(44, h * 0.52), iw = w - arm * 2
      const n = Math.max(1, Math.round(iw / 72))
      b(0, 0, 5.5, w - 3, d - 3, seat - 17, D, 4)
      b(0, T + back / 2, 5, w, back, h - 5, m, 6)
      for (const s of [-1, 1]) b(s * (W2 - arm / 2), back / 4, 5, arm, d - back / 2, h * 0.72 - 5, m, 6)
      for (let k = 0; k < n; k++) {
        const cw = iw / n, x = -iw / 2 + cw * (k + 0.5)
        b(x, back / 2, seat - 14, cw - 1.5, d - back - 1, 14, L, 5)
        b(x, T + back + 6, seat, cw - 4, 13, Math.max(8, h - seat - 4), L, 5)
      }
      break
    }
    case 'corner': {
      const a = armOf('corner', w, d), back = 20, seat = Math.min(44, h * 0.52), n = Math.max(1, Math.round((w - a) / 78))
      b(0, T + a / 2, 5.5, w - 3, a - 3, seat - 17, D, 4)
      b(W2 - a / 2, 0, 5.5, a - 3, d - 3, seat - 17, D, 4)
      b(0, T + back / 2, 5, w, back, h - 5, m, 6)
      b(W2 - back / 2, 0, 5, back, d, h - 5, m, 6)
      b(-W2 + 9, T + a / 2, 5, 18, a, h * 0.72 - 5, m, 6)
      const cw = (w - a - 18) / n
      for (let k = 0; k < n; k++) b(-W2 + 18 + cw * (k + 0.5), T + (a + back) / 2, seat - 14, cw - 1.5, a - back - 1, 14, L, 5)
      b(W2 - (a + back) / 2, T + (a + back) / 2, seat - 14, a - back - 1, a - back - 1, 14, L, 5)
      b(W2 - (a + back) / 2, a / 2, seat - 14, a - back - 1, d - a - 2, 14, L, 5)
      break
    }
    case 'chair': {
      const s = Math.min(46, h * 0.52)
      legs(w * 0.94, d * 0.94, s - 4, D, 3.5); b(0, 1, s - 4, w * 0.96, d - 2, 5, m, 4); b(0, T + 2.5, s + 4, w * 0.92, 4, h - s - 4, D, 1.5); break
    }
    case 'office': {
      const s = Math.min(48, h * 0.45)
      for (const a of [0, 60, 120]) { const r = (a * Math.PI) / 180; c(Math.cos(r) * w * 0.3, Math.sin(r) * d * 0.3, 0, 7, 7, 6, DARK); c(-Math.cos(r) * w * 0.3, -Math.sin(r) * d * 0.3, 0, 7, 7, 6, DARK) }
      c(0, 0, 5, 6, 6, s - 12, METAL); b(0, 2, s - 7, w * 0.76, d * 0.76, 8, m, 6); b(0, T + d * 0.12, s + 6, w * 0.7, 7, h - s - 6, m, 3)
      for (const q of [-1, 1]) b(q * w * 0.44, 2, s + 14, 5, d * 0.45, 3, DARK, 1.5)
      break
    }
    case 'highchair': {
      // the child sits against the back, facing the tray in front
      const s = h * 0.5, sw = w * 0.68, sd = d * 0.44, sy = T + d * 0.08 + sd / 2, wood = '#c49a6c', front = sy + sd / 2
      legs(w, d, s, wood, 4); for (const x of [-1, 1]) b(x * (W2 - 4), 0, h * 0.14, 3, d - 8, 3, wood, 1); b(0, F - 4, h * 0.14, w - 8, 3, 3, wood, 1)
      for (const x of [-1, 1]) b(x * (W2 - 4), 0, s - 4, 4, d - 4, 4, wood, 1); for (const y of [T + 5, front - 3]) b(0, y, s - 4, w - 6, 4, 4, wood, 1); b(0, front + 6, h * 0.27, sw * 0.8, 12, 2.5, wood, 2)
      b(0, sy, s, sw, sd, 6, m, 5); b(0, sy - sd / 2 + 1, s + 4, sw, 7, h - s - 4, m, 3); for (const x of [-1, 1]) b(x * (sw / 2 + 1), sy, s + 4, 4, sd, h * 0.17, m, 2)
      b(0, sy + 1, s + 6, sw * 0.62, sd * 0.6, 1.5, L, 4); for (const x of [-1, 1]) b(x * sw * 0.16, sy - sd * 0.2, s + 7.5, 2.4, sd * 0.36, 0.8, DARK, 0.8)
      const tz = s + 4 + h * 0.17, td = d * 0.36, ty = Math.min(F - td / 2, front + td / 2 - 5)
      b(0, ty, tz, w, td, 2.5, WHITE, 8); b(0, ty, tz + 2.5, w - 7, td - 7, 0.4, '#dfe5e8', 6); c(w * 0.3, ty, tz + 2.9, 9, 9, 0.3, '#c3ccd1'); break
    }
    case 'stool': c(0, 0, 0, w * 0.5, d * 0.5, 2, D); c(0, 0, 0, 5, 5, h - 5, METAL); c(0, 0, h - 6, w, d, 6, m); break
    case 'bench': legs(w * 0.96, d * 0.9, h - 5, D, 5); b(0, 0, h - 6, w, d, 6, m, 2); break
    case 'pouf': b(0, 0, 3, w, d, h - 3, m, 7); b(0, 0, h - 2, w * 0.86, d * 0.8, 1.5, L, 6); break
    case 'bed': {
      const mt = Math.min(55, h * 0.6), n = w > 125 ? 2 : 1, hb = 6
      b(0, T + hb / 2, 0, w, hb, h, D, 2)
      b(0, hb / 2, 8, w, d - hb, mt - 30, D, 3)
      b(0, hb / 2, mt - 22, w - 2, d - hb - 2, 20, LINEN, 5)
      b(0, d * 0.17, mt - 14, w + 0, d * 0.66 - 2, 15, m, 5)
      b(0, -d * 0.13, mt - 13, w + 0, 16, 16, L, 5)
      for (let k = 0; k < n; k++) b((k - (n - 1) / 2) * (w / n) * 0.96, T + hb + 22, mt - 2, Math.min(70, (w / n) * 0.84), 36, 11, WHITE, 5)
      break
    }
    case 'bunk': case 'bunkw': case 'loft': {
      // the ladder is on the long side at the right, near the foot. Below, it can be wider, or a desk
      const top = h - 42, up = i.kind === 'bunkw' ? Math.min(w, w * 0.66) : w, x0 = -W2 + up / 2, R = x0 + up / 2
      const bed = (x: number, bw: number, z: number) => { b(x, 0, z, bw, d, 8, m, 1); b(x, 0, z + 8, bw - 8, d - 8, 14, LINEN, 4); b(x, T + 24, z + 20, bw * 0.72, 32, 8, WHITE, 4); b(x, d * 0.16, z + 12, bw - 6, d * 0.6, 12, L, 4) }
      for (const y of [-1, 1]) for (const x of [x0 - up / 2 + 3, R - 3]) b(x, y * (d / 2 - 3), 0, 6, 6, h, D)
      if (i.kind === 'loft') { b(x0 - up / 2 + 27, 0, 72, 54, d - 14, 3.5, D, 1); b(x0 - up / 2 + 12, 0, 104, 22, d - 14, 2.5, D) } else bed(i.kind === 'bunkw' ? 0 : x0, i.kind === 'bunkw' ? w : up, 20)
      bed(x0, up, top)
      // a rail all round the top one, with a gap at the ladder
      for (const z of [top + 26, h - 5]) { b(x0 - up / 2 + 1.5, 0, z, 3, d - 6, 5, m); for (const y of [-1, 1]) b(x0, y * (d / 2 - 1.5), z, up - 6, 3, 5, m); b(R - 1.5, -d * 0.12, z, 3, d * 0.72, 5, m) }
      const y0 = d / 2 - 40, y1 = d / 2 - 8; for (const y of [y0, y1]) rod(R + 1, y, 0, R + 1, y, h - 4, 1.8, D); for (let z = 24; z < top; z += 26) rod(R + 1, y0, z, R + 1, y1, z, 1.5, D)
      break
    }
    case 'cot':
      b(0, 0, 30, w - 4, d - 4, 10, LINEN, 2); b(0, T + 16, 40, w * 0.6, 22, 5, WHITE, 3)
      for (const s of [-1, 1]) { b(0, s * (d / 2 - 1.5), 0, w, 3, h, m, 1); b(s * (W2 - 1.5), 0, h - 5, 3, d, 5, m, 1); b(s * (W2 - 1.5), 0, 24, 3, d, 4, m, 1); for (let k = 1; k < 9; k++) b(s * (W2 - 1.5), T + (d * k) / 9, 26, 1.6, 1.6, h - 28, m) }
      break
    case 'table': legs(w * 0.96, d * 0.94, h - 4, D, Math.min(7, w * 0.08)); b(0, 0, h - 4, w, d, 4, m, 1.5); b(0, 0, h, w * 0.9, d * 0.86, 0.3, L, 1); break
    case 'glass': legs(w * 0.96, d * 0.94, h - 2, METAL, 4); out.push({ s: 'box', x: 0, y: 0, z: h - 2, w, d, h: 2, c: '#b9d3d6', r: 1.5, glass: true }); break
    case 'round': c(0, 0, 0, w * 0.5, d * 0.5, 3, D); c(0, 0, 3, 9, 9, h - 7, D); c(0, 0, h - 4, w, d, 4, m); c(0, 0, h, w * 0.88, d * 0.88, 0.3, L); break
    case 'desk': legs(w * 0.98, d * 0.96, h - 4, D, 5); b(W2 - 22, 2, h - 38, 36, d - 10, 34, D, 1); b(0, 0, h - 4, w, d, 4, m, 1); break
    case 'ldesk': {
      const a = armOf('ldesk', w, d)
      b(0, T + a / 2, h - 4, w, a, 4, m, 1); b(W2 - a / 2, a / 2, h - 4, a, d - a, 4, m, 1)
      for (const [x, y] of [[-W2 + 4, T + 4], [-W2 + 4, T + a - 4], [W2 - 4, T + 4], [W2 - 4, F - 4], [W2 - a + 4, F - 4]]) b(x, y, 0, 5, 5, h - 4, D)
      break
    }
    case 'cabinet': case 'wallcab': {
      const n = Math.max(1, Math.round(w / 50)), base = i.kind === 'cabinet' ? 6 : 0
      b(0, 0, 0, w - 6, d - 6, base, DARK); b(0, -1, base, w, d - 2, h - base, m, 0.8)
      for (let k = 0; k < n; k++) { const x = -W2 + (w / n) * (k + 0.5); b(x, F - 1.2, base + 1.5, w / n - 1.2, 2, h - base - 3, L, 0.4); b(x + (k % 2 ? -1 : 1) * (w / n / 2 - 5), F - 0.2, h * 0.45, 1.4, 1.4, Math.min(16, h * 0.2), METAL) }
      break
    }
    case 'drawers': {
      const n = Math.max(2, Math.round(h / 24)); b(0, -1, 0, w, d - 2, h, m, 0.8)
      for (let k = 0; k < n; k++) { b(0, F - 1.2, 2 + ((h - 3) / n) * k, w - 3, 2, (h - 3) / n - 1.5, L, 0.4); b(0, F - 0.2, 2 + ((h - 3) / n) * (k + 0.5), Math.min(18, w * 0.3), 1.4, 1.4, METAL) }
      break
    }
    case 'shelf': {
      const n = Math.max(2, Math.round(h / 36)), books = ['#b5533c', '#3f6b8a', '#d3a73f', '#5b7f5b', '#e7e1d3', '#6d5677']
      for (const s of [-1, 1]) b(s * (W2 - 1.2), 0, 0, 2.4, d, h, m); b(0, T + 0.8, 0, w, 1.6, h, D)
      for (let k = 0; k <= n; k++) b(0, 0, ((h - 2.4) * k) / n, w, d, 2.4, m)
      for (let k = 0; k < n; k++) for (let x = -W2 + 4, q = k * 3; x < W2 * (k % 2 ? 0.2 : 0.7) - 4; q++) { const t = 3 + ((q * 7) % 4); b(x + t / 2, -1, ((h - 2.4) * k) / n + 2.4, t - 0.4, d * 0.7, Math.min(28, h / n - 6) - ((q * 5) % 6), books[q % 6]); x += t }
      break
    }
    case 'tv': b(0, T + d * 0.35, 0, w * 0.4, d * 0.7, 1.5, DARK, 1); b(0, T + d * 0.35, 1, 8, 4, 6, DARK); b(0, T + d * 0.35, 5, w, Math.min(5, d * 0.5), h - 5, '#17191c', 1); b(0, T + d * 0.35 + Math.min(5, d * 0.5) / 2, 7, w - 3, 0.4, h - 9, '#33404d'); break
    // a frame, a white edge, the picture. The ones that stand lean back a little, on a foot
    case 'art': case 'photo': {
      const s = Math.min(w, h), f = Math.min(3.2, s * 0.055), e = s > 34 ? s * 0.07 : 0, t = i.kind === 'art' ? d : Math.min(2, d * 0.3), y = i.kind === 'art' ? 0 : d * 0.12
      if (i.kind === 'photo') { b(0, (T + y) / 2, 0, w * 0.22, d / 2 + y, 0.8, D); b(0, y - d * 0.24, 0.8, w * 0.16, 1, h * 0.62, D) }
      b(0, y, 0, w, t, h, m, 0.4); if (e) b(0, y + t / 2, f, w - f * 2, 0.3, h - f * 2, '#f7f5ef')
      out.push({ s: 'box', x: 0, y: y + t / 2 + 0.2, z: f + e, w: w - (f + e) * 2, d: 0.3, h: h - (f + e) * 2, c: '#d8cfbf', r: 0, pic: picOf(i.pic).id }); break
    }
    case 'wallflat': b(0, 0, 0, w, d, h, m, 1); b(0, F, 3, w - 6, 0.4, h - 6, L); break
    case 'fridge': b(0, -2, 0, w, d - 4, h, m, 2); b(0, F - 3, 2, w - 1, 5, h * 0.36, L, 1.5); b(0, F - 3, h * 0.37 + 2, w - 1, 5, h * 0.62 - 2, L, 1.5); b(-W2 + 7, F, h * 0.42, 2, 3, h * 0.35, METAL); b(-W2 + 7, F, h * 0.16, 2, 3, h * 0.17, METAL); break
    case 'stove': b(0, -1, 0, w, d - 2, h - 2, m, 1); b(0, 0, h - 2, w, d, 2, DARK, 1); b(0, F - 0.6, h * 0.12, w * 0.86, 1.6, h * 0.58, DARK, 0.5); b(0, F + 0.4, h * 0.74, w * 0.8, 2, 2, STEEL)
      { const cols = w > 75 ? 3 : 2; for (let k = 0; k < cols; k++) for (const y of [-1, 1]) { const x = (k - (cols - 1) / 2) * (w / cols) * 0.95; c(x, y * d * 0.22, h, w / cols * 0.62, w / cols * 0.62, 0.8, METAL); c(x, y * d * 0.22, h + 0.8, w / cols * 0.4, w / cols * 0.4, 0.3, DARK) } } break
    case 'counter': b(0, -2, 0, w - 1, d - 8, 10, DARK); b(0, -2, 10, w, d - 4, h - 14, m, 0.5); { const n = Math.max(1, Math.round(w / 55)); for (let k = 0; k < n; k++) b(-W2 + (w / n) * (k + 0.5), F - 4, 11, w / n - 1, 2, h - 17, L, 0.4) } b(0, 0, h - 4, w, d, 4, '#d9d6d0', 0.6); break
    case 'cdrawer': b(0, -2, 0, w - 1, d - 8, 10, DARK); b(0, -2, 10, w, d - 4, h - 14, m, 0.5); for (let k = 0; k < 3; k++) { const z = 11 + ((h - 17) / 3) * k; b(0, F - 4, z, w - 1, 2, (h - 17) / 3 - 1, L, 0.4); b(0, F - 2.6, z + (h - 17) / 3 - 6, w * 0.4, 1.4, 1.4, METAL) } b(0, 0, h - 4, w, d, 4, '#d9d6d0', 0.6); break
    case 'udish': case 'uwash': b(0, -2, 0, w - 1, d - 8, 10, DARK); b(0, -2, 5, w - 1, d - 4, h - 9, i.kind === 'udish' ? STEEL : WHITE, 1); if (i.kind === 'udish') b(0, F - 3, h - 18, w * 0.7, 1.6, 2, METAL); else { b(0, F - 3.4, h * 0.2, w * 0.62, 1.6, w * 0.62, DARK, 0.7); b(0, F - 3.2, h * 0.26, w * 0.48, 1.8, w * 0.48, '#7d8f99', 0.7) } b(0, F - 3.2, h - 13, w - 4, 1.6, 6, '#8b939c', 0.4)
      b(0, 0, h - 4, w, d, 4, '#d9d6d0', 0.6); out.push({ s: 'box', mark: i.kind === 'udish' ? 'DW' : 'WM', x: 0, y: F - 13, z: h, w: 0, d: 0, h: 0, c: '#4b5058', r: 0 }); break
    case 'fridge2': b(0, -2, 0, w, d - 4, h, m, 2); for (const s of [-1, 1]) { b(s * w / 4, F - 3, h * 0.34, w / 2 - 1, 5, h * 0.65, L, 1.5); b(s * 4.5, F, h * 0.42, 2, 3, h * 0.42, METAL) } b(0, F - 3, 2, w - 1, 5, h * 0.31, L, 1.5); b(0, F, h * 0.28, w * 0.5, 3, 2, METAL); break
    case 'picnic': { const t = d * 0.44, n = 4; for (let k = 0; k < n; k++) b(0, -t / 2 + (t / n) * (k + 0.5), h - 4, w, t / n - 1.5, 4, k % 2 ? L : m, 1); for (const s of [-1, 1]) { b(0, s * (F - d * 0.08), h * 0.58, w, d * 0.15, 4, m, 1); b(s * w * 0.34, 0, h * 0.5, 6, d * 0.84, 6, D); for (const q of [-1, 1]) out.push({ s: 'bar', x: s * w * 0.34, y: q * d * 0.38, z: 0, to: { x: s * w * 0.34, y: q * d * 0.12, z: h - 4 }, w: 0, d: 0, h: 0, c: D, r: 4 }) } break }
    case 'hammock': for (const s of [-1, 1]) { b(s * (W2 - 6), 0, 0, 8, d * 0.9, 6, D); out.push({ s: 'bar', x: s * (W2 - 6), y: 0, z: 0, to: { x: s * (W2 - 3), y: 0, z: h }, w: 0, d: 0, h: 0, c: D, r: 4 }) } b(0, 0, 3, w - 20, 7, 6, D); for (let k = 0; k < 9; k++) { const u = (k - 4) / 4.5, wide = (1 - u * u * 0.7) * d * 0.8; b(u * w * 0.4, 0, h * (0.34 + u * u * 0.52), w * 0.095, wide, 3, k % 2 ? L : m, 1) } break
    case 'pergola': for (const x of [-1, 1]) for (const y of [-1, 1]) b(x * (W2 - 8), y * (F - 8), 0, 12, 12, h - 14, D); for (const y of [-1, 1]) b(0, y * (F - 8), h - 14, w, 7, 9, m); for (let k = 0, n = Math.max(3, Math.round(w / 40)); k < n; k++) b(-W2 + (w / n) * (k + 0.5), 0, h - 5, 6, d, 5, k % 2 ? L : m); break
    case 'swing': for (const s of [-1, 1]) for (const q of [-1, 1]) out.push({ s: 'bar', x: s * (W2 - 5), y: q * (F - 4), z: 0, to: { x: s * (W2 - 18), y: 0, z: h - 4 }, w: 0, d: 0, h: 0, c: D, r: 4 }); b(0, 0, h - 8, w - 26, 8, 8, D); for (const x of w > 190 ? [-w * 0.2, w * 0.2] : [0]) { for (const q of [-1, 1]) out.push({ s: 'bar', x: x + q * 20, y: 0, z: 46, to: { x: x + q * 20, y: 0, z: h - 8 }, w: 0, d: 0, h: 0, c: METAL, r: 0.8 }); b(x, 0, 42, 46, 20, 4, m, 1) } break
    case 'planter': b(0, 0, 0, w, d, h * 0.55, m, 1.5); b(0, 0, h * 0.55, w - 6, d - 6, 1, '#54402f'); for (let k = 0, n = Math.max(2, Math.round(w / 26)); k < n; k++) ball(-W2 + (w / n) * (k + 0.5), (k % 2 ? 1 : -1) * d * 0.06, h * 0.5, Math.min(w / n, d) * 0.95, d * 0.86, h * 0.5, k % 2 ? LEAF : mix(LEAF, '#ffffff', 0.16)); break
    case 'fountain': c(0, 0, 0, w, d, h * 0.22, m); c(0, 0, h * 0.22, w * 0.88, d * 0.88, 0.6, '#8fbcc4'); c(0, 0, 0, w * 0.16, d * 0.16, h * 0.7, D); c(0, 0, h * 0.7, w * 0.5, d * 0.5, h * 0.08, m); c(0, 0, h * 0.78, w * 0.42, d * 0.42, 0.6, '#8fbcc4'); ball(0, 0, h * 0.78, w * 0.12, d * 0.12, h * 0.22, '#cfe6ea'); break
    case 'pizza': b(0, 0, 0, w, d, h * 0.42, D, 1); b(0, 0, h * 0.42, w, d, 5, '#b9bab8', 1); ball(0, -d * 0.03, h * 0.16, w * 0.92, d * 0.9, h * 0.68, m); b(0, F - d * 0.1, h * 0.46, w * 0.36, d * 0.12, h * 0.16, DARK, 4); c(0, -d * 0.22, h * 0.72, w * 0.16, w * 0.16, h * 0.28, METAL); break
    case 'drum': for (const x of [-1, 1]) for (const y of [-1, 1]) out.push({ s: 'bar', x: x * w * 0.4, y: y * d * 0.42, z: 0, to: { x: x * w * 0.34, y: y * d * 0.2, z: h * 0.7 }, w: 0, d: 0, h: 0, c: METAL, r: 1.6 }); b(0, 0, h * 0.55, w * 0.9, d * 0.86, h * 0.36, m, 12); b(0, 0, h * 0.91, w * 0.84, d * 0.74, 1, DARK, 2); for (let k = 0; k < 9; k++) b(-w * 0.38 + w * 0.095 * k, 0, h * 0.92, 1.2, d * 0.72, 1, STEEL); b(W2 - w * 0.03, 0, h * 0.8, w * 0.06, d * 0.4, 2, WOOD); break
    case 'egg': c(0, 0, 0, w * 0.8, d * 0.8, 4, METAL); out.push({ s: 'bar', x: 0, y: T + 6, z: 3, to: { x: 0, y: T + 6, z: h - 4 }, w: 0, d: 0, h: 0, c: METAL, r: 3 }, { s: 'bar', x: 0, y: T + 6, z: h - 4, to: { x: 0, y: 0, z: h - 4 }, w: 0, d: 0, h: 0, c: METAL, r: 3 }); ball(0, 0, h * 0.18, w * 0.94, d * 0.86, h * 0.68, m); ball(0, d * 0.12, h * 0.24, w * 0.7, d * 0.66, h * 0.42, LINEN); break
    case 'bin': b(0, 0, 4, w, d - 4, h - 12, m, 2); b(0, 1, h - 8, w + 0, d, 8, D, 2); for (const s of [-1, 1]) b(s * (W2 - 5), T + 6, 0, 5, 14, 14, DARK, 3); break
    case 'post': c(0, 0, 0, w, d, h * 0.82, m); c(0, 0, h * 0.82, w * 0.86, d * 0.86, h * 0.12, '#f6e3ad'); c(0, 0, h * 0.94, w, d, h * 0.06, m); break
    case 'tree': { c(0, 0, 0, w * 0.09, w * 0.09, h * 0.45, '#6b4a35'); for (const [x, y, z, s, k] of [[0, 0, 0.42, 1, 0], [0.16, 0.1, 0.55, 0.66, 0.1], [-0.17, 0.12, 0.5, 0.64, -0.1], [0.04, -0.19, 0.52, 0.6, 0.05], [0, 0, 0.7, 0.5, 0.18]]) ball(x * w, y * d, z * h, w * s, d * s, h * Math.min(1 - z, 0.58 * Math.max(0.5, s)), k > 0 ? mix(m, '#ffffff', k) : mix(m, '#000000', -k)); break }
    case 'shrub': for (const [x, y, s, k] of [[-0.18, 0.05, 0.62, -0.08], [0.2, 0.08, 0.58, 0.08], [0, -0.16, 0.62, 0], [0, 0.04, 0.5, 0.16]]) ball(x * w, y * d, 0, w * s, d * s, h * (0.7 + Math.abs(k)), k > 0 ? mix(m, '#ffffff', k) : mix(m, '#000000', -k)); break
    case 'hedge': b(0, 0, 0, w, d, h, m, Math.min(8, d * 0.25)); for (let k = 0, n = Math.max(2, Math.round(w / 28)); k < n; k++) ball(-W2 + (w / n) * (k + 0.5), (k % 2 ? 1 : -1) * d * 0.12, h - 6, w / n * 0.9, d * 0.62, 9, k % 2 ? L : D); break
    case 'fence': { const n = Math.max(1, Math.round(w / 180)); for (let k = 0; k <= n; k++) b(-W2 + 4 + ((w - 8) / n) * k, 0, 0, 8, Math.max(6, d), h, D); for (let k = 0, q = Math.max(2, Math.round(w / 15)); k < q; k++) b(-W2 + (w / q) * (k + 0.5), 0, 6, w / q - 2, 2, h - 12, m); break }
    case 'gate': for (const s of [-1, 1]) b(s * (W2 - 5), 0, 0, 10, Math.max(8, d), h, D); b(0, 0, 12, w - 22, 4, 5, m); b(0, 0, h - 22, w - 22, 4, 5, m); for (let k = 0, q = Math.max(3, Math.round((w - 22) / 13)); k < q; k++) b(-W2 + 11 + ((w - 22) / q) * (k + 0.5), 0, 12, 2.5, 2.5, h - 16, m); break
    case 'shed': b(0, 0, 0, w - 8, d - 8, h * 0.78, m); b(0, F - 3.4, 2, Math.min(80, w * 0.45), 2, h * 0.68, D); out.push({ s: 'poly', pts: [{ x: -W2, y: T }, { x: W2, y: T }, { x: W2, y: F }, { x: -W2, y: F }], x: 0, y: 0, z: h * 0.78, w: 0, d: 0, h: 5, c: mix(m, '#23262c', 0.45), r: 0 }); b(0, 0, h * 0.78 + 5, w * 0.98, d * 0.5, h * 0.22 - 5, mix(m, '#23262c', 0.38)); break
    case 'firepit': c(0, 0, 0, w, d, h, m); c(0, 0, h, w * 0.78, d * 0.78, 0.6, DARK); for (const a of [0.3, 1.4, 2.4]) { const x = Math.cos(a) * w * 0.24, y = Math.sin(a) * d * 0.24; out.push({ s: 'bar', x: -x, y: -y, z: h + 3, to: { x, y, z: h + 5 }, w: 0, d: 0, h: 0, c: WOOD, r: 3.5 }) } break
    case 'tramp': for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b(x * w * 0.32, y * d * 0.32, 0, 4, 4, h - 4, METAL); c(0, 0, h - 6, w, d, 6, m); c(0, 0, h, w * 0.84, d * 0.84, 0.8, DARK); break
    case 'washline': c(0, 0, 0, 6, 6, h, METAL); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4, x = Math.cos(a) * W2, y = Math.sin(a) * F; out.push({ s: 'bar', x: 0, y: 0, z: h - 4, to: { x, y, z: h - 2 }, w: 0, d: 0, h: 0, c: METAL, r: 2.2 }); for (const s of [0.45, 0.72, 1]) out.push({ s: 'bar', x: x * s, y: y * s, z: h - 2, to: { x: -y * s * (w / d), y: x * s * (d / w), z: h - 2 }, w: 0, d: 0, h: 0, c: STEEL, r: 0.7 }) } break
    case 'sink1': case 'sink2': {
      b(0, -2, 0, w - 1, d - 4, h - 4, m, 0.5); b(0, 0, h - 4, w, d, 4, '#d9d6d0', 0.6)
      const two = i.kind === 'sink2', bw = two ? Math.min(46, w / 2 - 5) : Math.min(56, w - 10)
      for (const x of two ? [-bw / 2 - 1.5, bw / 2 + 1.5] : [0]) { b(x, 3, h, bw, d * 0.66, 0.5, STEEL, 4); b(x, 3, h + 0.5, bw - 5, d * 0.66 - 5, 0.3, METAL, 4); c(x, 3, h + 0.8, 5, 5, 0.2, '#5d646c') }
      c(0, T + 6, h, 4, 4, 24, STEEL); b(0, T + 14, h + 22, 3, 17, 3, STEEL, 1.4); break
    }
    case 'sink': b(0, -2, 0, w - 1, d - 4, h - 4, m, 0.5); b(0, 0, h - 4, w, d, 4, '#d9d6d0', 0.6); b(-w * 0.16, 2, h, w * 0.5, d * 0.62, 0.5, STEEL, 4); b(-w * 0.16, 2, h + 0.5, w * 0.42, d * 0.5, 0.3, METAL, 4); b(w * 0.3, 2, h, w * 0.26, d * 0.62, 0.5, STEEL, 2); c(-w * 0.16, T + 7, h, 4, 4, 22, STEEL); b(-w * 0.16, T + 14, h + 20, 3, 16, 3, STEEL, 1.4); break
    case 'washer': b(0, -1, 0, w, d - 2, h, m, 1.5); b(0, F - 0.6, h * 0.18, w * 0.66, 1.6, h * 0.55, DARK, 0.7); b(0, F - 0.6, h * 0.84, w * 0.9, 1.4, h * 0.11, STEEL, 0.5); break
    case 'toilet': b(0, T + 9, 36, w, 18, h - 36, m, 3); b(0, T + d * 0.4, 0, w * 0.55, d * 0.55, 34, m, 5); c(0, T + 18 + (d - 18) / 2, 26, w * 0.94, d - 18, 15, m); c(0, T + 18 + (d - 18) / 2 + 1, 41, w * 0.66, (d - 18) * 0.7, 0.6, '#cfd8dc'); break
    case 'basin': b(0, T + d * 0.35, 0, w * 0.32, d * 0.4, h - 14, m, 4); b(0, 0, h - 15, w, d, 15, m, 7); b(0, 3, h, w * 0.76, d * 0.6, 0.4, '#cfd8dc', 7); c(0, T + 6, h, 4, 4, 12, STEEL); break
    case 'bath': b(0, 0, 0, w, d, h, m, 6); b(0, 0, h, w - 14, d - 14, 0.5, '#cfd8dc', 16); c(-W2 + 24, 0, h + 0.5, 6, 6, 0.4, METAL); c(-W2 + 8, 0, h, 5, 5, 14, STEEL); break
    case 'hottub': c(0, 0, 0, w, d, h, m); c(0, 0, h, w * 0.86, d * 0.86, 0.6, '#8fbcc4'); break
    case 'shower': b(0, 0, 0, w, d, 6, m, 1); c(0, 0, 6, 9, 9, 0.6, METAL); c(-W2 + 9, T + 9, 6, 3, 3, h - 10, STEEL); c(-W2 + 16, T + 16, h - 8, 22, 22, 2, STEEL)
      out.push({ s: 'box', x: 0, y: F - 0.6, z: 6, w, d: 1.2, h: h - 6, c: '#b9d3d6', r: 0, glass: true }, { s: 'box', x: W2 - 0.6, y: 0, z: 6, w: 1.2, d, h: h - 6, c: '#b9d3d6', r: 0, glass: true }); break
    case 'curtain': { const line = [{ x: -W2 + 1, y: 0 }, { x: W2 - 1, y: 0 }], deep = Math.max(1, d / 2 - 2); out.push({ s: 'poly', pts: ribbon(folds(line, 0, w - 2, 11, deep), 0.7), x: 0, y: 0, z: 1, w: 0, d: 0, h: h - 5, c: m, r: 0 }, { s: 'bar', x: -W2, y: 0, z: h - 2, to: { x: W2, y: 0, z: h - 2 }, w: 0, d: 0, h: 0, c: METAL, r: 1.5 }); break }
    case 'rug': b(0, 0, 0, w, d, h, m, 1); b(0, 0, h, w - 16, d - 16, 0.15, L); b(0, 0, h + 0.15, w - 26, d - 26, 0.15, m); break
    case 'rrug': c(0, 0, 0, w, d, h, m); c(0, 0, h, w * 0.84, d * 0.84, 0.15, L); c(0, 0, h + 0.15, w * 0.72, d * 0.72, 0.15, m); break
    case 'plant': {
      const pot = Math.min(35, h * 0.3); c(0, 0, 0, w * 0.5, d * 0.5, pot, m); c(0, 0, pot, 3, 3, h * 0.3, WOOD)
      ball(0, 0, h * 0.4, w * 0.72, d * 0.72, h * 0.6, LEAF)
      for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; ball(Math.cos(a) * w * 0.27, Math.sin(a) * d * 0.27, h * (0.32 + (k % 3) * 0.11), w * 0.44, d * 0.44, h * 0.34, k % 2 ? mix(LEAF, '#ffffff', 0.14) : mix(LEAF, '#000000', 0.12)) }
      break
    }
    case 'lamp': case 'tlamp': { const sh = Math.min(32, h * 0.4); c(0, 0, 0, w * 0.62, d * 0.62, 2.5, DARK); c(0, 0, 2, 2.5, 2.5, h - sh, METAL); c(0, 0, h - sh, w, d, sh, m); lit(); c(0, 0, h, w * 0.3, d * 0.3, 0.3, L); break }
    case 'tripod': { const sh = Math.min(36, h * 0.26), z = h - sh; for (const a of [90, 210, 330]) rod(0, 0, z + 2, Math.cos((a * Math.PI) / 180) * w * 0.46, Math.sin((a * Math.PI) / 180) * d * 0.46, 0, 1.6, WOOD); c(0, 0, z - 4, 9, 9, 6, DARK); c(0, 0, z, w * 0.9, d * 0.9, sh, m); lit(); c(0, 0, h, w * 0.26, d * 0.26, 0.3, L); break }
    case 'arc': { const x0 = -W2 + d / 2, x1 = W2 - d / 2, n = 10, at = (k: number) => { const t = (Math.PI * k) / n; return { x: (x0 + x1) / 2 - (Math.cos(t) * (x1 - x0)) / 2, z: h * 0.62 + Math.sin(t) * h * 0.36 } }; c(x0, 0, 0, d, d, 5, DARK); rod(x0, 0, 5, x0, 0, h * 0.62, 1.4, METAL); for (let k = 0; k < n; k++) rod(at(k).x, 0, at(k).z, at(k + 1).x, 0, at(k + 1).z, 1.4, METAL); c(x1, 0, h * 0.62 - 18, d, d, 18, m); lit(); break }
    case 'dlamp': c(0, T + d * 0.24, 0, Math.min(w, 16), Math.min(d, 16), 2, DARK); rod(0, T + d * 0.24, 2, 0, T + d * 0.1, h * 0.62, 1, METAL); rod(0, T + d * 0.1, h * 0.62, 0, F - d * 0.24, h - 6, 1, METAL); c(0, F - d * 0.22, h - 12, Math.min(w, 14), Math.min(d, 14), 11, m); lit(); break
    case 'pendant': { const sh = Math.min(h * 0.5, Math.max(16, w * 0.62)); c(0, 0, h - 3, 11, 11, 3, DARK); rod(0, 0, sh, 0, 0, h - 3, 0.6, DARK); c(0, 0, 0, w, d, sh * 0.72, m); lit(); c(0, 0, sh * 0.72, w * 0.6, d * 0.6, sh * 0.28, D); break }
    case 'pendants': { const n = Math.max(2, Math.round(w / 45)), s = Math.min(d, (w / n) * 0.7); b(0, 0, h - 4, w * 0.86, 7, 4, DARK, 1); for (let k = 0; k < n; k++) { const x = -W2 + (w / n) * (k + 0.5); rod(x, 0, s * 0.8, x, 0, h - 4, 0.6, DARK); c(x, 0, 0, s, s, s * 0.6, m); lit(); c(x, 0, s * 0.6, s * 0.5, s * 0.5, s * 0.22, D) } break }
    case 'dome': c(0, 0, h - 3, w, d, 3, STEEL); c(0, 0, 0, w * 0.92, d * 0.92, h - 3, m); lit(); break
    case 'chandelier': { c(0, 0, h - 3, 13, 13, 3, DARK); rod(0, 0, 16, 0, 0, h - 3, 1, m); c(0, 0, 10, 9, 9, 9, m); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3, x = Math.cos(a) * w * 0.4, y = Math.sin(a) * d * 0.4; rod(0, 0, 14, x, y, 10, 1, m); c(x, y, 9, 7, 7, 2, m); c(x, y, 11, w * 0.16, d * 0.16, 12, '#f3e7cb'); lit() } break }
    case 'sconce': b(0, T + 1, h * 0.2, Math.min(w, 9), 2, h * 0.5, DARK, 1); rod(0, T + 2, h * 0.4, 0, 1, h * 0.4, 0.9, METAL); c(0, F - Math.min(w, d * 0.8) / 2, h * 0.25, Math.min(w, d * 0.8), Math.min(w, d * 0.8), h * 0.72, m); lit(); break
    case 'umbrella': c(0, 0, 0, 50, 50, 8, DARK); c(0, 0, 8, 5, 5, h - 10, WOOD); c(0, 0, h - 22, w, d, 6, m); c(0, 0, h - 16, w * 0.62, d * 0.62, 8, L); c(0, 0, h - 8, w * 0.25, d * 0.25, 8, m); break
    case 'piano': b(0, T + d * 0.28, 0, w, d * 0.56, h, m, 1); b(0, F - d * 0.22, 58, w, d * 0.44, 14, m, 1); b(0, F - d * 0.17, 72, w - 10, d * 0.26, 1, WHITE); for (let k = 0; k < 20; k++) if (k % 7 !== 2 && k % 7 !== 6) b(-W2 + 8 + ((w - 16) * k) / 19, F - d * 0.22, 73, 2, d * 0.15, 0.8, DARK); for (const s of [-1, 1]) b(s * (W2 - 4), F - 6, 0, 6, 6, 58, m); break
    case 'fireplace': b(0, 0, 0, w, d, h, m, 0.5); b(0, F, 6, w * 0.6, 0.8, h * 0.6, DARK); b(0, 1, h - 6, w * 1, d, 6, D, 0.6); b(0, F + 0.3, 7, w * 0.36, 1, 10, '#d9793a'); break
    case 'braai': legs(w * 0.9, d * 0.9, h * 0.7, DARK, 4); b(0, 0, h * 0.62, w, d, h * 0.3, m, 2); b(0, 0, h * 0.92, w * 0.92, d * 0.86, 1, '#4a4038', 1); for (let k = 0; k < 9; k++) b(-w * 0.42 + (w * 0.84 * k) / 8, 0, h - 3, 1, d * 0.86, 1, STEEL); break
    case 'column': case 'cyl': c(0, 0, 0, w, d, h, m); break
    case 'car': { for (const x of [-1, 1]) for (const y of [-0.3, 0.3]) c(x * (W2 - 12), y * d, 0, 26, 60, 55, DARK); b(0, 0, 25, w, d, h * 0.38, m, 14); b(0, d * 0.05, 25 + h * 0.36, w * 0.84, d * 0.52, h - 25 - h * 0.36, '#3b4650', 14); b(0, d * 0.06, h - 6, w * 0.72, d * 0.34, 6.5, m, 10); break }
    case 'bike': c(0, -d * 0.32, 0, 5, d * 0.36, 66, DARK); c(0, d * 0.32, 0, 5, d * 0.36, 66, DARK); b(0, 0, 45, 5, d * 0.5, 8, m, 2); b(0, -d * 0.2, h - 6, w, 4, 4, DARK, 1.5); b(0, d * 0.16, h - 12, 14, 26, 6, DARK, 3); break
    case 'treadmill': b(0, 4, 0, w, d - 8, 16, m, 3); b(0, 8, 16, w * 0.66, d - 34, 0.8, DARK); for (const s of [-1, 1]) b(s * (W2 - 4), T + 14, 14, 5, 8, h - 20, METAL, 1); b(0, T + 14, h - 14, w, 14, 12, DARK, 3); break
    case 'pool': legs(w * 0.86, d * 0.86, h - 20, D, 14); b(0, 0, h - 22, w, d, 20, WOOD, 4); b(0, 0, h - 2, w - 22, d - 22, 0.6, m, 1); { const lx = w > d; for (const s of [-1, 1]) for (const q of [-1, 0, 1]) c(lx ? q * (W2 - 11) : s * (W2 - 11), lx ? s * (d / 2 - 11) : q * (d / 2 - 11), h - 1.6, 11, 11, 0.6, DARK) } break
    case 'pingpong': legs(w * 0.8, d * 0.8, h - 3, METAL, 5); b(0, 0, h - 3, w, d, 3, m); if (d > w) { b(0, 0, h, 1.5, d, 0.2, WHITE); b(0, 0, h, w + 0, 1.5, 15, WHITE) } else { b(0, 0, h, w, 1.5, 0.2, WHITE); b(0, 0, h, 1.5, d, 15, WHITE) } break
    case 'person': c(0, 0, 0, w * 0.5, d * 0.8, h * 0.46, '#46505c'); ball(0, 0, h * 0.4, w, d, h * 0.46, m); ball(0, 0, h * 0.85, w * 0.42, d * 0.76, h * 0.15, '#c99c7a'); break
    case 'lbox': { const a = armOf('lbox', w, d); b(0, T + a / 2, 0, w, a, h, m, 1); b(W2 - a / 2, a / 2, 0, a, d - a, h, m, 1); break }
    default: b(0, 0, 0, w, d, h, m, 1.5); b(0, 0, h, w * 0.9, d * 0.9, 0.2, L, 1)
  }
  return i.flip ? out.map((p) => ({ ...p, x: -p.x })) : out
}
