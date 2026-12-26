import type { Pt } from './types'
import { add, dist, meet, perp, rotate, unit, sub } from './geometry'

/** Styles of stairs, with a comfortable size to start from. */
export const STAIRS: { kind: string; name: string; w: number; d: number; turns?: boolean }[] = [
  { kind: 'stairs', name: 'Straight stairs', w: 90, d: 400 },
  { kind: 'stairs-land', name: 'Straight with a landing', w: 90, d: 470 },
  { kind: 'stairs-l', name: 'L-shaped stairs', w: 275, d: 300, turns: true },
  { kind: 'stairs-u', name: 'U-shaped stairs', w: 200, d: 300, turns: true },
  { kind: 'stairs-w', name: 'Winding corner stairs', w: 250, d: 275, turns: true },
  { kind: 'stairs-spiral', name: 'Spiral stairs', w: 180, d: 180, turns: true },
  { kind: 'stairs-curve', name: 'Curved stairs', w: 320, d: 320, turns: true },
]
export const isStairs = (kind: string) => kind.startsWith('stairs')
export interface StairLike { kind: string; w: number; d: number; h: number; steps?: number; flip?: boolean }
/** One step: its shape from above, points for posts on its left and right, and its left and right edges, going up. */
interface Tread { poly: Pt[]; l: Pt[]; r: Pt[]; c: Pt; el: Pt[]; er: Pt[] }

export const stepsOf = (i: StairLike) => Math.max(3, Math.min(40, Math.round(i.steps || i.h / 18)))

/** Lays out the steps from the bottom up. You start at the front; the y axis points to the front, as for all furniture. */
export function stairPlan(i: StairLike): { treads: Tread[]; outline: Pt[]; going: number } {
  const { w, d } = i, W = w / 2, D = d / 2, n = stepsOf(i), treads: Tread[] = []
  const mid = (p: Pt[]) => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length })
  const P = (x: number, y: number): Pt => ({ x, y })
  const step = (poly: Pt[], l: Pt[], r: Pt[], el: Pt[], er: Pt[]) => treads.push({ poly, l, r, c: mid(poly), el, er })
  let going = Infinity
  /** A straight run of steps. o is its bottom left corner, u the way up. */
  const flight = (o: Pt, u: Pt, long: number, wide: number, count: number) => {
    const v = perp(u), g = long / count
    going = Math.min(going, g)
    for (let k = 0; k < count; k++) { const a = add(o, u, g * k), b = add(o, u, g * (k + 1)), m = add(o, u, g * (k + 0.5)); step([a, add(a, v, wide), add(b, v, wide), b], [m], [add(m, v, wide)], [a, b], [add(a, v, wide), add(b, v, wide)]) }
  }
  const up = P(0, -1), right = P(1, 0), down = P(0, 1), box = [P(-W, D), P(W, D), P(W, -D), P(-W, -D)]

  switch (i.kind) {
    case 'stairs-land': {
      const land = Math.min(w, d * 0.3), one = Math.ceil((n - 1) / 2), two = n - 1 - one, g = (d - land) / (n - 1), y = D - g * one
      flight(P(-W, D), up, g * one, w, one)
      step([P(-W, y), P(W, y), P(W, y - land), P(-W, y - land)], [P(-W, y - land / 2)], [P(W, y - land / 2)], [P(-W, y), P(-W, y - land)], [P(W, y), P(W, y - land)])
      flight(P(-W, y - land), up, g * two, w, two)
      return { treads, outline: box, going }
    }
    case 'stairs-l': case 'stairs-w': {
      const s = Math.min(100, w * 0.45, d * 0.45), turn = i.kind === 'stairs-w' ? 3 : 1, A = d - s, B = w - s
      const one = Math.max(1, Math.min(n - turn - 1, Math.round(((n - turn) * A) / (A + B)))), two = Math.max(1, n - turn - one), px = -W + s, py = -D + s, pivot = P(px, py)
      flight(P(-W, D), up, A, s, one)
      if (turn === 1) step([P(-W, py), pivot, P(px, -D), P(-W, -D)], [P(-W, py - s / 2), P(-W, -D), P(-W + s / 2, -D)], [pivot], [P(-W, py), P(-W, -D), P(px, -D)], [pivot])
      else {
        const t = s * Math.tan(Math.PI / 6)
        step([pivot, P(-W, py), P(-W, py - t)], [P(-W, py - t / 2)], [pivot], [P(-W, py), P(-W, py - t)], [pivot])
        step([pivot, P(-W, py - t), P(-W, -D), P(px - t, -D)], [P(-W, -D)], [pivot], [P(-W, py - t), P(-W, -D), P(px - t, -D)], [pivot])
        step([pivot, P(px - t, -D), P(px, -D)], [P(px - t / 2, -D)], [pivot], [P(px - t, -D), P(px, -D)], [pivot])
      }
      flight(P(px, -D), right, B, s, two)
      return { treads, outline: [P(-W, D), P(px, D), pivot, P(W, py), P(W, -D), P(-W, -D)], going }
    }
    case 'stairs-u': {
      const gap = Math.min(10, w * 0.06), s = (w - gap) / 2, land = Math.min(s, d * 0.35), one = Math.ceil((n - 1) / 2), two = Math.max(1, n - 1 - one), y = -D + land
      flight(P(-W, D), up, d - land, s, one)
      step([P(-W, y), P(W, y), P(W, -D), P(-W, -D)], [P(-W, y - land / 2), P(-W, -D), P(W, -D), P(W, y - land / 2)], [P(-gap / 2, y), P(gap / 2, y)], [P(-W, y), P(-W, -D), P(W, -D), P(W, y)], [P(-gap / 2, y), P(gap / 2, y)])
      flight(P(W, y), down, d - land, s, two)
      return { treads, outline: box, going }
    }
    case 'stairs-spiral': {
      const total = 330, at = (deg: number, k: number) => P(Math.cos((deg * Math.PI) / 180) * W * k, Math.sin((deg * Math.PI) / 180) * D * k), da = total / n
      for (let k = 0; k < n; k++) { const a = 90 + da * k, b = a + da; step([at(a, 0.08), at(a, 1), at(a + da / 3, 1), at(a + (da * 2) / 3, 1), at(b, 1), at(b, 0.08)], [at(a + da / 2, 0.97)], [at(a + da / 2, 0.08)], [at(a, 1), at(a + da / 3, 1), at(a + (da * 2) / 3, 1), at(b, 1)], []) }
      return { treads, outline: Array.from({ length: 32 }, (_, k) => at(k * 11.25, 1)), going: (((W + D) / 2) * 0.67 * da * Math.PI) / 180 }
    }
    case 'stairs-curve': {
      const s = Math.min(100, w * 0.45, d * 0.45), at = (deg: number, off: number) => P(W + Math.cos((deg * Math.PI) / 180) * (w - off), D + Math.sin((deg * Math.PI) / 180) * (d - off)), da = 90 / n
      for (let k = 0; k < n; k++) { const a = 180 + da * k, b = a + da, m = a + da / 2; step([at(a, 0), at(m, 0), at(b, 0), at(b, s), at(m, s), at(a, s)], [at(m, 0)], [at(m, s)], [at(a, 0), at(m, 0), at(b, 0)], [at(a, s), at(m, s), at(b, s)]) }
      const arc = Array.from({ length: 13 }, (_, k) => 180 + k * 7.5)
      return { treads, outline: [...arc.map((a) => at(a, 0)), ...arc.reverse().map((a) => at(a, s))], going: (((w + d) / 2 - s / 2) * da * Math.PI) / 180 }
    }
    default:
      flight(P(-W, D), up, d, w, n)
      return { treads, outline: box, going }
  }
}
/** The floor it covers, in pieces without dents. */
export function stairPieces(i: StairLike): Pt[][] {
  const { treads, outline } = stairPlan(i)
  if (i.kind === 'stairs-curve') return treads.map((t) => t.poly)
  if (i.kind !== 'stairs-l' && i.kind !== 'stairs-w') return [outline]
  const [a, b, pivot, c, e, f] = outline // the first run with the corner, then the second run
  return [[a, b, { x: b.x, y: f.y }, f], [{ x: pivot.x, y: pivot.y }, c, e, { x: pivot.x, y: e.y }]]
}
/** The line you walk, for the arrow that shows which way is up. */
export function walkLine(i: StairLike): Pt[] {
  const t = stairPlan(i).treads, l = t.map((x) => x.c)
  const first = unit(sub(l[1], l[0])), step = dist(l[0], l[1])
  return [add(l[0], first, -step * 0.4), ...l.slice(1)]
}

export const onSide = (v: 'left' | 'right' | 'both' | undefined, side: 'left' | 'right') => v === side || v === 'both'
export const STAIR_WALL = 8
/** The walls alongside a staircase, as straight lengths standing just outside its steps: near a, near b, far b, far a. */
export function stairWalls(i: StairLike & { wall?: 'left' | 'right' | 'both' }): Pt[][] {
  if (!i.wall) return []
  const { treads } = stairPlan(i), out: Pt[][] = []
  for (const side of ['l', 'r'] as const) {
    if (!onSide(i.wall, (side === 'l') !== !!i.flip ? 'left' : 'right')) continue
    if (side === 'r' && i.kind === 'stairs-u') { // one wall between the two flights
      const p = treads.flatMap((t) => t.er), x0 = Math.min(...p.map((q) => q.x)), x1 = Math.max(...p.map((q) => q.x)), y0 = Math.min(...p.map((q) => q.y)), y1 = Math.max(...p.map((q) => q.y))
      out.push([{ x: x0, y: y1 }, { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }]); continue
    }
    const all = treads.flatMap((t) => (side === 'l' ? t.el : t.er)), line = all.filter((p, k) => !k || dist(p, all[k - 1]) > 0.05)
    // straight runs only need their ends
    const pts = line.filter((p, k) => { if (!k || k === line.length - 1) return true; const a = unit(sub(p, line[k - 1])), b = unit(sub(line[k + 1], p)); return Math.abs(a.x * b.y - a.y * b.x) > 0.001 })
    if (pts.length < 2) continue
    const dirs = pts.slice(1).map((p, k) => unit(sub(p, pts[k]))), way = (d: Pt) => { const n = perp(d); return side === 'l' ? { x: -n.x, y: -n.y } : n }
    const far = pts.map((p, k) => { const d0 = dirs[Math.max(0, k - 1)], d1 = dirs[Math.min(k, dirs.length - 1)], q = add(p, way(d1), STAIR_WALL); return meet(add(p, way(d0), STAIR_WALL), d0, q, d1) ?? q })
    for (let k = 0; k + 1 < pts.length; k++) out.push([pts[k], pts[k + 1], far[k + 1], far[k]])
  }
  return i.flip ? out.map((q) => q.map((p) => ({ x: -p.x, y: p.y }))) : out
}
/** The same, where the stairs stand in the room. */
export const stairWallsAt = (i: StairLike & Pt & { rot: number; wall?: 'left' | 'right' | 'both' }) => stairWalls(i).map((q) => q.map((p) => add(i, rotate(p, i.rot))))
