/** Will it fit? Overlaps, blocked doors, gaps, and the magnet. */
import type { Item, Pt } from './types'
import { inside, add, clamp, cross, dist, dot, fromAngle, gapOf, perp, rotate, sub, unit } from './geometry'
import type { Geo, OpeningGeo, WallGeo } from './geometry'
import { armOf, ELL, ROUND } from './parts'
import { isStairs, stairPieces } from './stairs'

/** Things you walk under: only their legs or trunk touch the ground. */
const OVERHEAD = new Set(['umbrella', 'tree', 'pergola'])
const FLAT = 3, SEATS = new Set(['chair', 'office', 'stool', 'bench']), OVERSEAT = new Set(['table', 'round', 'glass', 'desk', 'ldesk', 'counter'])
/** Things that go on top of other things. */
export const PERCH = new Set(['tv', 'tlamp', 'dlamp', 'photo', 'plant'])
/** Stands on the floor when there's nothing under it. A TV can hang on the wall. */
export const STANDS = new Set(['tlamp', 'dlamp', 'photo', 'plant'])
/** Hangs from the ceiling, however high that is. Not in the list any more, but older plans can have them. */
export const CEILING = new Set(['pendant', 'pendants', 'dome', 'chandelier'])
const HOLDS = new Set(['table', 'round', 'glass', 'desk', 'ldesk', 'cabinet', 'drawers', 'counter', 'shelf', 'box', 'lbox', 'cdrawer', 'udish', 'uwash', 'piano', 'fireplace'])

const layerOf = (i: Item) => i.z + (SEATS.has(i.kind) ? Math.min(i.h, 50) : i.h) // a chair counts to its seat, so it tucks under a table
/** Furniture from the bottom up, keeping to what's been said about what goes under what. */
export function drawOrder(items: Item[]): Item[] {
  const list = items.filter((i) => i.h > FLAT).sort((a, b) => layerOf(a) - layerOf(b)), at = (id: string) => list.findIndex((q) => q.id === id)
  const move = (i: Item, to: number) => { list.splice(list.indexOf(i), 1); list.splice(to, 0, i) }
  for (const i of [...list]) {
    for (const id of i.under ?? []) { const k = at(id); if (k >= 0 && k < list.indexOf(i)) move(i, k) }
    for (const id of i.over ?? []) { const k = at(id); if (k > list.indexOf(i)) move(i, k) }
  }
  return list
}
const told = (items: Item[], a: string, b: string, how: 'under' | 'over') => items.map((i) => {
  if (i.id !== a && i.id !== b) return i
  const other = i.id === a ? b : a, n = { ...i, under: i.under?.filter((x) => x !== other), over: i.over?.filter((x) => x !== other) }
  if (i.id === a) n[how] = [...(n[how] ?? []), b]
  return n
})
export const putUnder = (items: Item[], a: string, b: string) => told(items, a, b, 'under')
export const putOver = (items: Item[], a: string, b: string) => told(items, a, b, 'over')
export const holds = (i: Item) => HOLDS.has(i.kind)
/** The other furniture on the same bit of floor, the most covered first. */
export function touchingItems(me: Item, items: Item[]): Item[] {
  const f = footprint(me)
  return items.filter((i) => i.id !== me.id && i.h > FLAT && me.h > FLAT).map((i) => ({ i, o: Math.max(...f.map((p) => Math.max(...footprint(i).map((q) => overlap(p, q))))) })).filter((x) => x.o > 0.6).sort((a, b) => b.o - a.o).map((x) => x.i)
}
/** Room to go under: a table, a desk. */
const fitsUnder = (low: Item, high: Item) => OVERSEAT.has(high.kind) && high.kind !== 'counter' && low.z + low.h <= high.z + high.h - 3.5

/** The floor an item covers, as shapes without dents. */
export function footprint(i: Item): Pt[][] {
  const put = (pts: Pt[]) => pts.map((p) => add(i, rotate({ x: i.flip ? -p.x : p.x, y: p.y }, i.rot)))
  const box = (x0: number, y0: number, x1: number, y1: number) => put([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }])
  const w = i.w / 2, d = i.d / 2
  if (ELL.has(i.kind)) { const a = armOf(i.kind, i.w, i.d); return [box(-w, -d, w, -d + a), box(w - a, -d + a, w, d)] }
  if (isStairs(i.kind)) return stairPieces(i).map(put)
  if (ROUND.has(i.kind)) return [put(Array.from({ length: 24 }, (_, k) => { const p = fromAngle(k * 15); return { x: p.x * w, y: p.y * d } }))]
  return [box(-w, -d, w, d)]
}
export function overlap(a: Pt[], b: Pt[]): number {
  let least = Infinity
  for (const poly of [a, b]) for (let k = 0; k < poly.length; k++) {
    const n = perp(unit(sub(poly[(k + 1) % poly.length], poly[k])))
    const A = a.map((p) => dot(p, n)), B = b.map((p) => dot(p, n))
    const o = Math.min(Math.max(...A), Math.max(...B)) - Math.max(Math.min(...A), Math.min(...B))
    if (o <= 0) return 0
    least = Math.min(least, o)
  }
  return least
}

export interface Leaf { hinge: Pt; closed: Pt; open: Pt; r: number }
/** Where a door's leaves hang and how far they swing. */
export function leaves(g: OpeningGeo): Leaf[] {
  const { o, w } = g
  if (o.kind !== 'door' && o.kind !== 'double') return []
  const into = o.swing ? { x: w.out.x, y: w.out.y } : { x: -w.out.x, y: -w.out.y }
  const base = add(g.c, w.out, o.swing ? g.far : g.near), r = o.kind === 'double' ? o.w / 2 : o.w
  const leaf = (s: number): Leaf => { const hinge = add(base, w.dir, (s * o.w) / 2); return { hinge, closed: add(hinge, w.dir, -s * r), open: add(hinge, into, r), r } }
  return o.kind === 'double' ? [leaf(-1), leaf(1)] : [leaf(o.hinge ? 1 : -1)]
}
export const sweep = (l: Leaf): Pt[] => [l.hinge, ...Array.from({ length: 7 }, (_, k) => {
  const a = ((k * 15) * Math.PI) / 180
  return add(add(l.hinge, sub(l.closed, l.hinge), Math.cos(a)), sub(l.open, l.hinge), Math.sin(a))
})]

/** bits: the same words, every second one standing out. zone: the space it needs, to show on the plan. */
export interface Issue { id: string; other?: string; text: string; bits: string[]; zone?: Pt[][]; need?: string }
/** Writes a message whose names and sizes stand out. */
const words = (t: TemplateStringsArray, ...v: string[]) => { const bits = t.flatMap((s, k) => (k < v.length ? [s, v[k]] : [s])); return { bits, text: bits.join('') } }
const ending = (w: ReturnType<typeof words>, end: string) => ({ bits: [...w.bits.slice(0, -1), w.bits[w.bits.length - 1] + end], text: w.text + end })
/** wells: the holes that stairs from the floor below come up through. */
/** Leaves out what you've said is fine as it is. on: whether to say anything at all. */
export const worth = (issues: Issue[], items: Item[], on = true) => { if (!on) return []; const fine = new Set(items.filter((i) => i.fine).map((i) => i.id)); return fine.size ? issues.filter((i) => !fine.has(i.id) && !(i.other && fine.has(i.other))) : issues }
export function findIssues(items: Item[], geo: Geo, wells: Pt[][] = [], size = (cm: number) => `${cm} cm`): Issue[] {
  const out: Issue[] = [], feet = new Map(items.map((i) => [i.id, footprint(i)]))
  const deep = (a: Pt[][], b: Pt[][]) => Math.max(...a.map((p) => Math.max(...b.map((q) => overlap(p, q)))))
  const solid = items.filter((i) => i.h > FLAT && !OVERHEAD.has(i.kind))
  const swings = geo.openings.flatMap((g) => leaves(g).map((l) => ({ g, poly: sweep(l) })))
  solid.forEach((i, n) => {
    const f = feet.get(i.id)!
    for (const j of solid.slice(n + 1)) {
      if (i.z + i.h <= j.z + 1 || j.z + j.h <= i.z + 1) continue
      if ((SEATS.has(i.kind) && OVERSEAT.has(j.kind)) || (SEATS.has(j.kind) && OVERSEAT.has(i.kind))) continue
      if (i.under?.includes(j.id) || j.under?.includes(i.id) || fitsUnder(i, j) || fitsUnder(j, i)) continue
      if (dist(i, j) > (Math.hypot(i.w, i.d) + Math.hypot(j.w, j.d)) / 2) continue
      const o = deep(f, feet.get(j.id)!)
      if (o > 0.6) out.push({ id: i.id, other: j.id, ...words`${i.name} and ${j.name} overlap by ${size(Math.ceil(o))}` })
    }
    const into = Math.max(0, ...geo.walls.map((w) => deep(f, [w.quad])))
    if (into > 0.6) out.push({ id: i.id, ...words`${i.name} goes ${size(Math.ceil(into))} into a wall` })
    if (!isStairs(i.kind) && i.z < 100 && wells.length && deep(f, wells) > 1) out.push({ id: i.id, ...words`${i.name} is over the stairs` })
    if (i.kind === 'art') { const q = geo.openings.find((g) => i.z < g.o.sill + g.o.h && i.z + i.h > g.o.sill && deep(f, [gapOf(g, g.o.w, 6)]) > 1); if (q) out.push({ id: i.id, ...words`${i.name} hangs over a ${q.o.kind === 'window' ? 'window' : 'door'}` }) }
    else if (i.z < 200 && swings.some((s) => i.z < s.g.o.h && deep(f, [s.poly]) > 1)) out.push({ id: i.id, ...words`${i.name} is in the way of a door` })
  })
  return out
}

/** The straight edges something can stop against. */
function edgesFor(geo: Geo, items: Item[], me: Item): [Pt, Pt][] {
  const ring = (p: Pt[]) => p.map((a, k) => [a, p[(k + 1) % p.length]] as [Pt, Pt])
  return [
    ...geo.walls.flatMap((w) => ring(w.quad)),
    ...items.filter((i) => i.id !== me.id && i.h > FLAT && !(i.z + i.h <= me.z + 1 || me.z + me.h <= i.z + 1)).flatMap((i) => footprint(i).flatMap(ring)),
  ]
}
export type Side = 'left' | 'right' | 'back' | 'front'
export interface Gap { side: Side; from: Pt; to: Pt; d: number; dir: Pt }
/** The clear space on each side, up to the first wall or piece of furniture. */
export function gaps(me: Item, geo: Geo, items: Item[]): Gap[] {
  const edges = edgesFor(geo, items, me), out: Gap[] = []
  const sides: [Side, Pt, number, number][] = [['left', { x: -1, y: 0 }, me.w / 2, me.d / 2], ['right', { x: 1, y: 0 }, me.w / 2, me.d / 2], ['back', { x: 0, y: -1 }, me.d / 2, me.w / 2], ['front', { x: 0, y: 1 }, me.d / 2, me.w / 2]]
  for (const [side, n0, reach, half] of sides) {
    const n = rotate(n0, me.rot), t = perp(n)
    let best: Gap | null = null
    for (const k of [0, -0.5, 0.5, -0.96, 0.96]) {
      const from = add(add(me, n, reach), t, half * k)
      for (const [a, b] of edges) {
        const e = sub(b, a), c = cross(n, e)
        if (Math.abs(c) < 1e-6) continue
        const q = sub(a, from), d = cross(q, e) / c, s = cross(q, n) / c
        if (d > -0.5 && s >= 0 && s <= 1 && (!best || d < best.d - 0.4)) best = { side, from, to: add(from, n, Math.max(0, d)), d: Math.max(0, d), dir: n }
      }
    }
    if (best && best.d < 2000) out.push(best)
  }
  return out
}

/** Pulls an item flush against walls and other furniture that run the same way as it does. */
export function magnet(me: Item, geo: Geo, items: Item[], reach: number): { x: number; y: number; lines: [Pt, Pt][] } {
  const lines: [Pt, Pt][] = []
  let at: Pt = { x: me.x, y: me.y }
  const others = items.filter((i) => i.id !== me.id && i.h > FLAT)
  for (const [axis, half, across] of [[{ x: 1, y: 0 }, me.w / 2, me.d / 2], [{ x: 0, y: 1 }, me.d / 2, me.w / 2]] as [Pt, number, number][]) {
    const n = rotate(axis, me.rot), t = perp(n), c = dot(at, n), ct = dot(at, t)
    let best = reach, move = 0, line: [Pt, Pt] | null = null
    const test = (a: Pt, b: Pt, edges: boolean) => {
      if (Math.abs(dot(unit(sub(b, a)), n)) > 0.012) return
      const p = dot(a, n), t0 = Math.min(dot(a, t), dot(b, t)), t1 = Math.max(dot(a, t), dot(b, t))
      const near = t1 > ct - across - 2 && t0 < ct + across + 2
      const goals = near ? [p - half, p + half] : edges ? [] : []
      // line up with a neighbour's edge, too
      if (edges && t1 > ct - across - 150 && t0 < ct + across + 150) goals.push(p - half, p + half)
      for (const g of goals) if (Math.abs(g - c) < best) { best = Math.abs(g - c); move = g - c; line = [a, b] }
    }
    for (const w of geo.walls) { test(w.quad[0], w.quad[1], false); test(w.quad[3], w.quad[2], false) }
    for (const i of others) { const f = footprint(i); if (ROUND.has(i.kind)) continue; for (const p of f) p.forEach((a, k) => test(a, p[(k + 1) % p.length], true)) }
    // the middle of a room's wall
    for (const r of geo.rooms) for (const e of r.edges) {
      if (e.curved) continue
      if (Math.abs(Math.abs(dot(unit(sub(e.q, e.p)), n)) - 1) > 0.0002) continue
      const mid = { x: (e.p.x + e.q.x) / 2, y: (e.p.y + e.q.y) / 2 }, dt = Math.abs(dot(mid, t) - ct)
      if (dt < across + 40 && Math.abs(dot(mid, n) - c) < Math.min(best, reach * 0.6)) { best = Math.abs(dot(mid, n) - c); move = dot(mid, n) - c; line = [add(mid, t, -30), add(mid, t, 30)] }
    }
    if (line) { at = add(at, n, move); lines.push(line) }
  }
  return { ...at, lines }
}

/** The nearest wall face to a point, seen from the side the point is on. */
export function nearestFace(p: Pt, geo: Geo) {
  let best: { w: WallGeo; d: number; n: Pt; at: Pt; s: number } | null = null
  for (const w of geo.walls) {
    const s = clamp(dot(sub(p, w.a), w.dir), 0, w.len), v = dot(sub(p, w.a), w.out), on = v > w.wall.t / 2
    const at = add(add(w.a, w.dir, s), w.out, on ? w.wall.t : 0), d = dist(p, at)
    if (!best || d < best.d) best = { w, d, at, s, n: on ? w.out : { x: -w.out.x, y: -w.out.y } }
  }
  return best
}
/** Turns an item so its back is against a wall, and pushes it up to it. */
export function backToWall(i: Item, geo: Geo, within = Infinity): Partial<Item> | null {
  const f = nearestFace(i, geo)
  if (!f || f.d > within) return null
  const rot = Math.round(((Math.atan2(f.n.y, f.n.x) * 180) / Math.PI - 90) * 100) / 100
  const at = add(f.at, f.n, i.d / 2)
  return { rot: ((rot % 360) + 360) % 360, x: at.x, y: at.y }
}
/** A lamp, plant or TV put over a table stands on it. Anything else that's off the floor is only lifted when it would be inside it. */
export function perchHeight(i: Item, items: Item[], any = false): number | null {
  const under = items.filter((j) => j.id !== i.id && HOLDS.has(j.kind) && j.h < 130 && footprint(j).some((p) => overlap(p, [{ x: i.x - 1, y: i.y - 1 }, { x: i.x + 1, y: i.y - 1 }, { x: i.x + 1, y: i.y + 1 }, { x: i.x - 1, y: i.y + 1 }]) > 0))
  if (!under.length) return null
  const top = Math.max(...under.map((j) => j.z + j.h))
  return any || PERCH.has(i.kind) || (i.z > 0.5 && i.kind !== 'art' && i.kind !== 'curtain' && under.some((j) => i.z > j.z && i.z < j.z + j.h - 0.05)) ? top : null
}
/** Puts right what's sunk into the thing it stands on, as in plans from before Kamer looked out for that. */
export const lift = (items: Item[]): Item[] => items.map((i) => { if (i.z <= 0.5) return i; const top = perchHeight(i, items, true); return top !== null && i.kind !== 'art' && i.kind !== 'curtain' && i.z < top - 0.05 && items.some((j) => j !== i && Math.abs(j.z + j.h - top) < 0.01 && i.z > j.z) ? { ...i, z: top } : i })

/** The clear space something needs in front to be used in comfort, in cm. */
const FRONT: Record<string, [need: number, why: string]> = { fridge: [75, 'to open the door'], fridge2: [60, 'to open the doors'], stove: [75, 'to cook'], washer: [75, 'to open the door'], sink: [65, 'to stand'], sink1: [65, 'to stand'], sink2: [65, 'to stand'], counter: [65, 'to work'], cdrawer: [75, 'to open the drawers'], udish: [75, 'to open the door'], uwash: [75, 'to open the door'], cabinet: [60, 'to open it'], drawers: [60, 'to open the drawers'], shelf: [40, 'to reach it'], desk: [60, 'to sit'], toilet: [50, 'to sit'], basin: [50, 'to stand'], bath: [50, 'to get in'], piano: [60, 'to sit'] }
/** Things that are moved or stepped around, so they don't count as being in the way. */
const SMALL = new Set([...SEATS, 'pouf', 'plant', 'lamp', 'tlamp', 'dlamp', 'tripod', 'arc', 'sconce', ...CEILING, 'cyl', 'curtain', 'person', 'tv', 'wallflat', 'art', 'photo'])
const bedside = (i: Item) => i.kind === 'drawers' && i.w < 60
/** The floor beside or in front of something, this deep. */
export function space(i: Item, side: Side, deep: number): Pt[] {
  const w = i.w / 2, d = i.d / 2, [x0, y0, x1, y1] = side === 'front' ? [-w, d, w, d + deep] : side === 'back' ? [-w, -d - deep, w, -d] : side === 'left' ? [-w - deep, -d, -w, d] : [w, -d, w + deep, d]
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => add(i, rotate({ x, y }, i.rot)))
}
/** Things that fit, but leave too little space to use them. */
export function findTight(items: Item[], geo: Geo, size = (cm: number) => `${cm} cm`): Issue[] {
  const out: Issue[] = [], big = items.filter((i) => i.h > FLAT && !SMALL.has(i.kind) && !bedside(i))
  for (const i of items) {
    if (i.kind === 'bed') {
      const g = gaps(i, geo, big), side = (s: Side) => g.find((q) => q.side === s)?.d ?? Infinity, most = Math.max(side('left'), side('right'))
      if (most < 49.5) out.push({ id: i.id, ...words`${i.name} has ${size(Math.floor(most))} beside it at most. You need about ${size(50)} to get in.`, zone: [space(i, 'left', 50), space(i, 'right', 50)], need: size(50) })
      continue
    }
    const need = isStairs(i.kind) ? ([70, 'to step on'] as const) : FRONT[i.kind]
    if (!need || bedside(i) || ((i.kind === 'cabinet' || i.kind === 'shelf') && i.h < 75)) continue
    const d = gaps(i, geo, big).find((q) => q.side === 'front')?.d ?? Infinity
    if (d < need[0] - 0.5) out.push({ id: i.id, ...ending(words`${i.name} has ${size(Math.floor(d))} in front. You need about ${size(need[0])}`, ` ${need[1]}.`), zone: [space(i, 'front', need[0])], need: size(need[0]) })
  }
  return out
}

/** Is one of these completely above the other, with neither inside it? */
const clear = (a: Item, b: Item) => a.z >= b.z + b.h - 1 || b.z >= a.z + a.h - 1
/** Things above one another at one spot, the top one first: a wall cupboard, what's on the counter, the counter. Empty when there's only one. */
export function stackAt(p: Pt, items: Item[]): Item[] {
  const at = drawOrder(items).reverse().filter((i) => footprint(i).some((f) => inside(p, f)))
  const l = at.filter((i) => at.some((j) => j !== i && clear(i, j))); return l.length > 1 ? l : []
}
/** What stands above and below this, with itself, from the top down. */
export function stackOf(i: Item, items: Item[]): Item[] {
  const mine = footprint(i), l = items.filter((j) => j !== i && j.h > FLAT && clear(i, j) && footprint(j).some((f) => mine.some((g) => overlap(f, g) > 2)))
  return l.length && i.h > FLAT ? [...l, i].sort((a, b) => b.z - a.z || b.h - a.h) : []
}
