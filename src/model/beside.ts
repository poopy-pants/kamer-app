import type { WallGeo } from './geometry'
import type { Pt } from './types'

/** The four sides of a room being drawn, as the inside of its walls. t: how thick each one is. on: the wall it was caught by. */
export interface Fitted { x0: number; y0: number; x1: number; y1: number; t: { top: number; right: number; bottom: number; left: number }; on: string[] }

/**
 * A room pulled from corner to corner, made to fit the walls that are there. A side that comes anywhere near a wall that
 * runs the same way (either face of it, or in the wall itself) takes that wall for its own: next door to it the two
 * share it, and further along the two run in one line.
 */
export function fitRoom(from: Pt, to: Pt, walls: WallGeo[], tol: number, t: number, round: (v: number) => number, square = false): Fitted {
  const on: string[] = [], straight = walls.filter((w) => !w.curved)
  const side = (ax: 'x' | 'y', end: 'lo' | 'hi') => {
    const ay = ax === 'x' ? 'y' : 'x', raw = Math[end === 'lo' ? 'min' : 'max'](from[ax], to[ax]), u = Math.min(from[ay], to[ay]), v = Math.max(from[ay], to[ay])
    const bands = straight.filter((w) => Math.abs(w.dir[ax]) < 0.01).map((w) => {
      const p = w.quad[0][ax], q = w.quad[3][ax], lo = Math.min(p, q), hi = Math.max(p, q)
      return { w, lo, hi, far: Math.max(0, Math.min(w.a[ay], w.b[ay]) - v, u - Math.max(w.a[ay], w.b[ay])), off: Math.max(0, lo - raw, raw - hi) }
    })
    const best = bands.filter((b) => b.off < tol && b.far < 400).sort((a, b) => a.off + a.far * 0.02 - b.off - b.far * 0.02)[0]
    if (!best) return { at: round(raw), t, caught: false }
    // two rooms back to back have a wall each: take the one on this side
    let mine = best
    for (let n = 0; n < 4; n++) {
      const next = bands.find((b) => b.far < 1 && (end === 'lo' ? b.hi > mine.hi + 0.5 && b.lo <= mine.hi + 0.5 : b.lo < mine.lo - 0.5 && b.hi >= mine.lo - 0.5))
      if (!next) break
      mine = next
    }
    on.push(mine.w.wall.id)
    return { at: end === 'lo' ? mine.hi : mine.lo, t: mine.far < 60 && !mine.w.wall.low ? mine.w.wall.t : t, caught: true }
  }
  const l = side('x', 'lo'), r = side('x', 'hi'), a = side('y', 'lo'), b = side('y', 'hi')
  // with one side against a wall, it's the size that comes out round
  for (const [p, q] of [[l, r], [a, b]]) if (p.caught && !q.caught) q.at = p.at + round(q.at - p.at); else if (q.caught && !p.caught) p.at = q.at - round(q.at - p.at)
  if (square) {
    const m = Math.max(r.at - l.at, b.at - a.at)
    if (to.x < from.x) l.at = r.at - m; else r.at = l.at + m
    if (to.y < from.y) a.at = b.at - m; else b.at = a.at + m
  }
  return { x0: l.at, y0: a.at, x1: r.at, y1: b.at, t: { top: a.t, right: r.t, bottom: b.t, left: l.t }, on }
}
