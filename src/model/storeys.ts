import type { Plan, Pt, Storey } from './types'
import { uid } from './types'
import { footprint } from './fit'
import { add, rotate } from './geometry'
import { settle } from './edit'
import { isStairs, stairPlan } from './stairs'

/*
 * The plan's own walls, rooms and layouts are those of the floor you're looking at; the other floors wait in `others`.
 * So everything that changes a plan works on the floor in view, and needn't know there are more.
 */
export const SLAB = 20 // what's between one floor's ceiling and the next one's floor
export const MOST = 4
const NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor']

export const here = (p: Plan): Storey => {
  const f = p.floor ?? { id: 'ground', level: 0, name: NAMES[0] }
  return { ...f, nodes: p.nodes, walls: p.walls, openings: p.openings, rooms: p.rooms, layouts: p.layouts, active: p.active, wallH: p.wallH, trace: p.trace, zones: p.zones }
}
export const storeys = (p: Plan): Storey[] => [here(p), ...(p.others ?? [])].sort((a, b) => a.level - b.level)
export const itemsOf = (s: Storey) => (s.layouts.find((l) => l.id === s.active) ?? s.layouts[0]).items
export const below = (p: Plan): Storey | undefined => storeys(p).filter((s) => s.level < here(p).level).pop()
/** How high a floor is above the ground. */
export const elevation = (p: Plan, level: number) => storeys(p).filter((s) => s.level < level).reduce((h, s) => h + s.wallH + SLAB, 0)
/** Where the stairs come up through this floor, in pieces without dents. */
export const stairwells = (s: Storey | undefined): Pt[][] => (s ? itemsOf(s).filter((i) => isStairs(i.kind)).flatMap(footprint) : [])
/** The same, as one outline for each staircase: a touch smaller, so stairs against a wall still get their opening. */
export const stairHoles = (s: Storey | undefined): Pt[][] => (s ? itemsOf(s).filter((i) => isStairs(i.kind)).map((i) => stairPlan(i).outline.map((p) => add(i, rotate({ x: (i.flip ? -p.x : p.x) * 0.985, y: p.y * 0.985 }, i.rot)))) : [])

function show(p: Plan, s: Storey) {
  const { id, level, name, ...rest } = s
  Object.assign(p, rest, { floor: { id, level, name }, trace: s.trace, zones: s.zones })
}
/* These change the plan they're given. */
export function goTo(p: Plan, id: string) {
  const next = p.others?.find((s) => s.id === id)
  if (!next) return
  p.others = [...p.others!.filter((s) => s.id !== id), here(p)]
  show(p, next)
}
export function addStorey(p: Plan, copyWalls: boolean) {
  const all = storeys(p), top = all[all.length - 1], l = { id: uid(), name: 'Layout 1', items: [] }
  const s: Storey = { id: uid(), level: top.level + 1, name: NAMES[top.level + 1] ?? `Floor ${top.level + 1}`, wallH: top.wallH, nodes: [], walls: [], openings: [], rooms: [], layouts: [l], active: l.id }
  if (copyWalls) { s.nodes = structuredClone(top.nodes); s.walls = structuredClone(top.walls.filter((w) => !w.low)); const on = new Set(s.walls.flatMap((w) => [w.a, w.b])), has = new Set(s.walls.map((w) => w.id)); s.nodes = s.nodes.filter((n) => on.has(n.id)); s.openings = structuredClone(top.openings.filter((o) => o.kind === 'window' && has.has(o.wall))) }
  p.others = [...(p.others ?? []), here(p)]
  show(p, s)
}
export function removeStorey(p: Plan) {
  const gone = here(p), rest = storeys(p).filter((s) => s.id !== gone.id)
  if (!rest.length) return
  for (const s of rest) if (s.level > gone.level) { const auto = s.name === NAMES[s.level]; s.level--; if (auto) s.name = NAMES[s.level] }
  const next = rest.find((s) => s.level === Math.max(0, gone.level - 1)) ?? rest[0]
  p.others = rest.filter((s) => s !== next)
  show(p, next)
}

/** For a plan typed in the wrong unit: brings the walls to size. Doors, windows and furniture have real sizes already, so those only move. */
export function rescale(p: Plan, k: number) {
  const move = (q: Pt) => { q.x *= k; q.y *= k }
  p.yard?.forEach((y) => y.pts.forEach(move))
  for (const s of [p, ...(p.others ?? [])]) {
    s.nodes.forEach(move); s.rooms.forEach(move); s.zones?.forEach((z) => z.pts.forEach(move)); s.openings.forEach((o) => { o.pos *= k }); s.layouts.forEach((l) => l.items.forEach(move))
    if (s.trace) { move(s.trace); s.trace.w *= k; s.trace.h *= k }
    settle(s as Plan)
  }
}
const autoName = (s: { name: string; level: number }) => s.name === NAMES[s.level]
/** Copies the floor in view, furniture and all, to a new one on top of the house. */
export function duplicateStorey(p: Plan) {
  const s = structuredClone(here(p)), all = storeys(p), level = all[all.length - 1].level + 1
  p.others = [...(p.others ?? []), here(p)]
  show(p, { ...s, id: uid(), level, name: NAMES[level] ?? `Floor ${level}` })
}
/** Swaps the floor in view with the one above (1) or below (-1). */
export function moveStorey(p: Plan, by: 1 | -1) {
  const me = here(p), other = p.others?.find((s) => s.level === me.level + by); if (!other) return
  const a = autoName(me), b = autoName(other), from = me.level
  p.floor = { id: me.id, level: other.level, name: a ? NAMES[other.level] : me.name }
  other.level = from; if (b) other.name = NAMES[from]
}
