import type { Item, Pt, Storey } from './types'
import { add, dist, inside, meet, perp, rotate, sub, toSegment, unit } from './geometry'
import type { Geo } from './geometry'
import { isStairs, stairPlan } from './stairs'

const itemsOf = (s: Storey) => (s.layouts.find((l) => l.id === s.active) ?? s.layouts[0]).items
const OUT = 4, STEP = 5
/**
 * Railings around the openings that stairs from the floor below make in this one, as lines on the floor. None where you
 * step off the stairs, where a wall is already in the way, or where another flight goes on up from the opening.
 */
export const guards = (lower: Storey | undefined, geo: Geo, items: Item[]): Pt[][] => railings(lower, geo, items).map((r) => r.line)
/** The same with the stairs each belongs to, and how far apart the posts on those stairs are, so that it can be made to match. */
export function railings(lower: Storey | undefined, geo: Geo, items: Item[]): { line: Pt[]; stairs: Item; gap: number }[] {
  if (!lower) return []
  const on = (i: Item, p: Pt) => add(i, rotate({ x: i.flip ? -p.x : p.x, y: p.y }, i.rot))
  const next = items.filter((i) => isStairs(i.kind)).flatMap((i) => stairPlan(i).treads.map((t) => t.poly.map((p) => on(i, p))))
  return itemsOf(lower).filter((i) => isStairs(i.kind)).flatMap((i) => {
    const { treads, outline } = stairPlan(i), between = treads.slice(1).map((t, k) => dist(t.c, treads[k].c)).sort((a, b) => a - b), gap = Math.max(12, between[between.length >> 1] ?? 25), last = treads[treads.length - 1], hole = outline.map((p) => on(i, p)), n = hole.length
    const mid = (k: number) => ({ x: (hole[k].x + hole[(k + 1) % n].x) / 2, y: (hole[k].y + hole[(k + 1) % n].y) / 2 })
    /** which way is off the opening, for each side */
    const away = hole.map((p, k) => { const v = perp(unit(sub(hole[(k + 1) % n], p))); return inside(add(mid(k), v, 0.5), hole) ? { x: -v.x, y: -v.y } : v })
    // where you step off: the front of the last step, or the outside of it on a spiral
    const off = (last.er.length ? [last.el[last.el.length - 1], last.er[last.er.length - 1]] : [...treads[treads.length - 2].el, ...last.el]).map((p) => on(i, p))
    const exit = (p: Pt) => off.some((q, k) => k > 0 && toSegment(p, off[k - 1], q).d < OUT + 1.5)
    const corner = hole.map((p, k) => { const b = (k + n - 1) % n, d0 = unit(sub(p, hole[b])), d1 = unit(sub(hole[(k + 1) % n], p)); return meet(add(p, away[b], OUT), d0, add(p, away[k], OUT), d1) ?? add(p, away[k], OUT) })
    const wanted = (p: Pt, k: number) => !exit(p) && geo.rooms.some((r) => inside(add(p, away[k], 8), r.poly)) && !next.some((t) => inside(add(p, away[k], -OUT - 8), t)) && !geo.walls.some((w) => !w.wall.low && (inside(p, w.quad) || w.quad.some((q, j) => toSegment(p, q, w.quad[(j + 1) % 4]).d < 14)))
    // all the way round in small pieces, then the pieces that are wanted joined up again
    const bits = corner.flatMap((a, k) => { const b = corner[(k + 1) % n], c = Math.max(1, Math.round(dist(a, b) / STEP)), at = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); return Array.from({ length: c }, (_, j) => ({ k, a: at(j / c), b: at((j + 1) / c), want: wanted(at((j + 0.5) / c), k) })) })
    const from = bits.findIndex((q, j) => q.want && !bits[(j + bits.length - 1) % bits.length].want), out: { k: number; pts: Pt[] }[] = []
    if (from < 0 && !bits[0]?.want) return []
    let open = false
    for (let j = 0; j < bits.length; j++) {
      const q = bits[(Math.max(0, from) + j) % bits.length]; if (!q.want) { open = false; continue }
      const run = out[out.length - 1]
      if (!open) out.push({ k: q.k, pts: [q.a, q.b] })
      else if (run.k === q.k) run.pts[run.pts.length - 1] = q.b
      else { run.k = q.k; run.pts.push(q.b) }
      open = true
    }
    return out.map((r) => r.pts).filter((l) => l.slice(1).reduce((s, p, k) => s + dist(p, l[k]), 0) > 12).map((line) => ({ line, stairs: i, gap }))
  })
}
