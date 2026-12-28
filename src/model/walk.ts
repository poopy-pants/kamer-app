import type { Plan, Pt } from './types'
import { add, dist, dot, gapOf, inside, rotate, solve, sub, toSegment } from './geometry'
import type { Geo } from './geometry'
import { elevation, itemsOf, stairwells, storeys } from './storeys'
import { guards } from './guard'
import { dropOf, outline, stepsDown, topOf } from './yard'
import { isStairs, stairPlan, stairWallsAt } from './stairs'

/** What you can stand on and what stops you, for every floor. Heights in cm above the ground. */
export interface Ground { level: number; id: string; y: number; geo: Geo; doors: Pt[][]; wells: Pt[][]; steps: { poly: Pt[]; top: number }[]; barriers: Pt[][]; /** railings around openings in the floor */ rails: Pt[][]; drop: number; patios: { poly: Pt[]; top: number }[] }
export function groundOf(plan: Plan): Ground[] {
  const all = storeys(plan)
  return all.map((s, n) => {
    const geo = solve(s), y = elevation(plan, s.level)
    return {
      level: s.level, id: s.id, y, geo, doors: geo.openings.filter((q) => q.o.sill < 1).map((q) => gapOf(q, q.o.w, 2)), wells: stairwells(all[n - 1]), drop: n ? 0 : dropOf(plan), patios: n ? [] : (plan.yard ?? []).filter((q) => q.raised).flatMap((q) => [{ poly: outline(q), top: topOf(q, dropOf(plan)) }, ...stepsDown(q, dropOf(plan))]),
      barriers: itemsOf(s).filter((i) => isStairs(i.kind)).flatMap(stairWallsAt),
      rails: guards(all[n - 1], geo, itemsOf(s)),
      steps: itemsOf(s).filter((i) => isStairs(i.kind)).flatMap((i) => { const { treads } = stairPlan(i); return treads.map((t, k) => ({ poly: t.poly.map((p) => add(i, rotate({ x: i.flip ? -p.x : p.x, y: p.y }, i.rot))), top: y + i.z + (i.h * (k + 1)) / treads.length })) }),
    }
  })
}
/** The height underfoot: the highest thing within a step up. Off an edge, it's whatever is below. */
export function footing(g: Ground[], p: Pt, from: number, stepUp = 45): number {
  let best = 0 - (g[0]?.drop ?? 0)
  for (const f of g) {
    const on = f.geo.rooms.some((r) => inside(p, r.poly)) || f.doors.some((d) => inside(p, d))
    if (on && f.y <= from + stepUp && f.y > best && !f.wells.some((w) => inside(p, w))) best = f.y
    for (const s of f.patios) if (s.top <= from + stepUp && s.top > best && inside(p, s.poly)) best = s.top
    for (const s of f.steps) if (s.top <= from + stepUp && s.top > best && inside(p, s.poly)) best = s.top
  }
  return best
}
/** Is there a wall in the way here? Doorways are clear. */
export function blocked(g: Ground[], p: Pt, height: number, body = 17): boolean {
  const near = (q: Pt[]) => inside(p, q) || q.some((a, k) => toSegment(p, a, q[(k + 1) % q.length]).d < body)
  for (const q of g) if (height > q.y - 5 && height < q.y + 262 && q.barriers.some(near)) return true // the walls beside stairs, all the way up them
  for (const q of g) if (Math.abs(height - q.y) < 60 && q.rails.some((l) => l.some((b, k) => k > 0 && toSegment(p, l[k - 1], b).d < 12))) return true
  const f = [...g].reverse().find((q) => q.y - q.drop <= height + 70); if (!f) return false
  for (const q of f.geo.openings) if (q.o.sill < 1) { const v = sub(p, q.c), s = Math.abs(dot(v, q.w.dir)), d = dot(v, q.w.out); if (s < q.o.w / 2 - 8 && d > q.near - 40 && d < q.far + 40) return false }
  return f.geo.walls.some((w) => near(w.quad))
}
/** Is this off an edge? Going down a step is fine, and hopping off something low outside. */
const falls = (g: Ground[], p: Pt, height: number) => height - footing(g, p, height) > (g.some((f) => f.geo.rooms.some((r) => inside(p, r.poly))) ? 50 : 110)
/** One step of walking: slides along walls and edges instead of stopping dead, and never falls. */
export function stride(g: Ground[], at: Pt, by: Pt, height: number): Pt {
  const stuck = blocked(g, at, height), falling = falls(g, at, height)
  for (const m of [by, { x: by.x, y: 0 }, { x: 0, y: by.y }]) { const to = add(at, m); if (dist(at, to) > 1e-6 && (stuck || !blocked(g, to, height)) && (falling || !falls(g, to, height))) return to }
  return at
}
