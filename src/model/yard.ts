import type { FloorLook, Plan, Pt, Yard } from './types'
import { uid } from './types'
import { add, dist, dot, inside, sub, unit } from './geometry'

/** The ground outside: what it can be, and what each starts out as. */
export const GROUND: { id: string; name: string; look: FloorLook; kerb?: string; round?: number; raised?: boolean }[] = [
  { id: 'lawn', name: 'Lawn', look: { floor: 'grass' } },
  { id: 'brick', name: 'Brick driveway', look: { floor: 'paver' }, kerb: '#8a8d8f' },
  { id: 'gravel', name: 'Gravel driveway', look: { floor: 'gravel' }, kerb: '#8a8d8f' },
  { id: 'concrete', name: 'Concrete driveway', look: { floor: 'concrete' } },
  { id: 'tar', name: 'Tar driveway', look: { floor: 'tar' }, kerb: '#b9bab8' },
  { id: 'patio', name: 'Patio', look: { floor: 'stone' } },
  { id: 'stoep', name: 'Patio with steps', look: { floor: 'stone', color: '#c9b495' }, raised: true },
  { id: 'deck', name: 'Deck', look: { floor: 'deck' } },
  { id: 'cobble', name: 'Cobbled path', look: { floor: 'cobble' } },
  { id: 'bed', name: 'Flower bed', look: { floor: 'soil' }, kerb: '#a4573f', round: 40 },
  { id: 'sand', name: 'Sand', look: { floor: 'sand' } },
  { id: 'pool', name: 'Pool', look: { floor: 'water' }, kerb: '#d8d2c6', round: 30 },
]
export const KERBS = ['#8a8d8f', '#b9bab8', '#d8d2c6', '#a4573f', '#6b4a35', '#33373c']
export const newYard = (g: (typeof GROUND)[number], pts: Pt[]): Yard => ({ id: uid(), name: g.name, pts, ...g.look, ...(g.kerb ? { kerb: g.kerb } : {}), ...(g.round ? { round: g.round } : {}), ...(g.raised ? { raised: true, steps: [] } : {}) })

/** The outline with its corners rounded off. */
export function outline(y: Pick<Yard, 'pts' | 'round'>): Pt[] {
  const p = y.pts, r = y.round ?? 0; if (r < 1 || p.length < 3) return p
  return p.flatMap((v, k) => {
    const a = p[(k - 1 + p.length) % p.length], b = p[(k + 1) % p.length], t = Math.min(r, dist(a, v) / 2, dist(b, v) / 2), s = add(v, unit(sub(a, v)), t), e = add(v, unit(sub(b, v)), t)
    return Array.from({ length: 9 }, (_, j) => { const q = j / 8, u = 1 - q; return { x: u * u * s.x + 2 * u * q * v.x + q * q * e.x, y: u * u * s.y + 2 * u * q * v.y + q * q * e.y } })
  })
}
export const areaOf = (p: Pt[]) => Math.abs(p.reduce((s, a, k) => { const b = p[(k + 1) % p.length]; return s + a.x * b.y - b.x * a.y }, 0)) / 2
/** Is this a rectangle? Then it has a width and a length to type in. */
export function boxOf(p: Pt[]): { w: number; h: number } | null {
  if (p.length !== 4) return null
  const e = p.map((a, k) => sub(p[(k + 1) % 4], a))
  return e.every((v, k) => Math.abs(dot(unit(v), unit(e[(k + 1) % 4]))) < 0.003) ? { w: Math.hypot(e[0].x, e[0].y), h: Math.hypot(e[1].x, e[1].y) } : null
}
/** Makes a rectangle's sides these long, its first corner staying put. */
export function resizeBox(p: Pt[], w: number, h: number): Pt[] { const u = unit(sub(p[1], p[0])), v = unit(sub(p[2], p[1])), b = add(p[0], u, w); return [p[0], b, add(b, v, h), add(p[0], v, h)] }
/** A spot well inside, for its name. */
export function heart(p: Pt[]): Pt {
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
  if (inside(c, p)) return c
  let best = p[0], far = -1
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const q = { x: x0 + ((x1 - x0) * i) / 12, y: y0 + ((y1 - y0) * j) / 12 }; if (!inside(q, p)) continue; const d = Math.min(...p.map((a, k) => { const b = p[(k + 1) % p.length], l = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(q, a), l) / (dot(l, l) || 1))); return dist(q, add(a, l, t)) })); if (d > far) { far = d; best = q } }
  return best
}
/** Its corners, for working out how much space the whole plan takes. */
export const corners = (l: Yard[]) => l.flatMap((y) => y.pts.map((p) => ({ x: p.x, y: p.y, w: 0, d: 0 })))
/** Lies on the ground, so it's only seen from the lowest floor. */
export const yardsOf = (p: Plan): Yard[] => ((p.floor?.level ?? 0) === 0 ? p.yard ?? [] : [])

export const RISE = 15, TREAD = 30
/** How far the garden lies below the floor of the house: only when there's a raised patio to step down from. */
export const dropOf = (p: Pick<Plan, 'yard' | 'raise'>) => (p.yard?.some((y) => y.raised) ? Math.max(0, Math.min(300, p.raise ?? RISE * 3)) : 0)
/** How high a raised patio is above the garden, and how high its top is measured from the floor of the house. */
export const highOf = (y: Pick<Yard, 'high'>, drop: number) => (y.high === undefined ? drop : Math.max(1, Math.min(300, y.high)))
export const topOf = (y: Pick<Yard, 'raised' | 'high'>, drop: number) => (y.raised ? highOf(y, drop) : 0) - drop
/** As many steps as make each about 15 cm high, unless a number was chosen. */
export const stepCount = (y: Pick<Yard, 'high' | 'count'>, drop: number) => y.count ?? Math.max(0, Math.round(highOf(y, drop) / RISE) - 1)
/** The steps down from a raised patio, the highest first on each side. top is measured from the floor of the house, so it's below zero. */
export function stepsDown(y: Yard, drop: number): { poly: Pt[]; top: number }[] {
  const H = highOf(y, drop); if (!y.raised || H <= 0) return []
  const n = stepCount(y, drop), way = y.pts.reduce((s, a, k) => { const b = y.pts[(k + 1) % y.pts.length]; return s + a.x * b.y - b.x * a.y }, 0) > 0 ? -1 : 1
  return (y.steps ?? []).filter((e) => e >= 0 && e < y.pts.length).flatMap((e) => {
    const a = y.pts[e], b = y.pts[(e + 1) % y.pts.length], d = unit(sub(b, a)), out = { x: -d.y * way, y: d.x * way }
    return Array.from({ length: n }, (_, k) => ({ poly: [add(a, out, k * TREAD), add(b, out, k * TREAD), add(b, out, (k + 1) * TREAD), add(a, out, (k + 1) * TREAD)], top: topOf(y, drop) - (H * (k + 1)) / (n + 1) }))
  })
}
/** The side furthest from the house: where steps down make the most sense. */
export function farSide(pts: Pt[], house: Pt[]): number {
  if (!house.length) return 0
  const far = pts.map((a, k) => { const b = pts[(k + 1) % pts.length], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return Math.min(...house.map((h) => dist(h, m))) }); return far.indexOf(Math.max(...far))
}
