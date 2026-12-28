import type { Item, Pt } from './types'
import { uid } from './types'
import { add, dist, dot, gapOf, inside, rotate, sub, toSegment, unit } from './geometry'
import type { Geo, RoomGeo } from './geometry'
import { footprint, leaves, overlap, sweep } from './fit'

/*
 * Kitchens. Units stand side by side along a wall. Cupboards, drawers and sinks come in any width, so they take up
 * what the appliances leave: that's how a row fits its wall exactly.
 */
export interface Unit { id: string; name: string; kind: string; w: number; d: number; h: number; min: number; max: number; color?: string }
export const UNITS: Unit[] = [
  { id: 'cupboard', name: 'Cupboard', kind: 'counter', w: 60, d: 60, h: 90, min: 15, max: 120 },
  { id: 'drawers', name: 'Drawers', kind: 'cdrawer', w: 60, d: 60, h: 90, min: 30, max: 120 },
  { id: 'sink', name: 'Sink with drainer', kind: 'sink', w: 90, d: 60, h: 90, min: 50, max: 120 },
  { id: 'single', name: 'Single sink', kind: 'sink1', w: 60, d: 60, h: 90, min: 45, max: 90 },
  { id: 'twin', name: 'Double sink', kind: 'sink2', w: 90, d: 60, h: 90, min: 80, max: 140 },
  { id: 'stove', name: 'Stove', kind: 'stove', w: 60, d: 60, h: 90, min: 60, max: 60, color: '#8b939c' },
  { id: 'wide', name: 'Wide stove', kind: 'stove', w: 90, d: 60, h: 90, min: 90, max: 90, color: '#8b939c' },
  { id: 'dish', name: 'Dishwasher', kind: 'udish', w: 60, d: 60, h: 90, min: 60, max: 60 },
  { id: 'wash', name: 'Washing machine', kind: 'uwash', w: 60, d: 60, h: 90, min: 60, max: 60 },
  { id: 'fridge', name: 'Fridge', kind: 'fridge', w: 70, d: 66, h: 185, min: 70, max: 70, color: '#8b939c' },
  { id: 'double', name: 'Double-door fridge', kind: 'fridge2', w: 91, d: 74, h: 179, min: 91, max: 91, color: '#8b939c' },
  { id: 'tall', name: 'Tall cupboard', kind: 'cabinet', w: 60, d: 60, h: 215, min: 40, max: 120 },
]
const U = (id: string) => UNITS.find((u) => u.id === id)!
const FLEX = new Set(['counter', 'cdrawer', 'sink', 'sink1', 'sink2']), PLAIN = new Set(['counter', 'cdrawer'])
/** Can this be changed for another kitchen unit? */
export const isUnit = (i: Pick<Item, 'kind' | 'name' | 'w' | 'd' | 'h'>) => ['counter', 'cdrawer', 'stove', 'udish', 'uwash', 'washer', 'fridge', 'fridge2'].includes(i.kind) && i.d <= 76 || (/^sink/.test(i.kind) && i.d >= 55) || (i.kind === 'cabinet' && i.h >= 180 && i.d >= 55 && i.w <= 120)
export const unitOf = (i: Pick<Item, 'kind' | 'w' | 'name'>) => (i.kind === 'washer' ? (/dish/i.test(i.name) ? 'dish' : 'wash') : i.kind === 'stove' && i.w > 75 ? 'wide' : UNITS.find((u) => u.kind === i.kind)?.id)
const TALL = new Set(['fridge', 'double', 'tall'])
const EDGE = 20 // the narrowest cupboard worth keeping

const make = (u: Unit, w: number, at: Pt, rot: number, color: string): Item => ({ id: uid(), kind: u.kind, name: u.name, w, d: u.d, h: u.h, z: 0, rot, color: u.color ?? color, x: at.x, y: at.y })

/** Changes one unit for another where it stands. The cupboards beside it make up the difference. free: is there nothing in the way of this? */
export function swapUnit(items: Item[], id: string, to: string, free: (i: Item, but: string[]) => boolean): { items: Item[]; id: string } | string {
  const i = items.find((q) => q.id === id), u = U(to); if (!i || !u) return 'That isn’t there any more.'
  // measured along the row: across from left to right, back from the wall
  const t = rotate({ x: 1, y: 0 }, i.rot), n = rotate({ x: 0, y: 1 }, i.rot), s0 = dot(i, t) - i.w / 2, back = dot(i, n) - i.d / 2
  const beside = (left: boolean) => items.find((q) => q.id !== id && !q.locked && PLAIN.has(q.kind) && Math.abs(((q.rot - i.rot + 540) % 360) - 180) < 0.5 && Math.abs(dot(q, n) - q.d / 2 - back) < 2 && Math.abs(left ? dot(q, t) + q.w / 2 - s0 : dot(q, t) - q.w / 2 - s0 - i.w) < 1.5)
  const L = beside(true), R = beside(false), lw = L?.w ?? 0, rw = R?.w ?? 0, w = Math.max(u.min, Math.min(u.max, i.w)), color = PLAIN.has(i.kind) || /^sink/.test(i.kind) || i.kind === 'cabinet' ? i.color : (L ?? R)?.color ?? '#f1f1ee'
  const place = (x: Unit, from: number, wide: number) => make(x, Math.round(wide * 100) / 100, add({ x: t.x * (from + wide / 2), y: t.y * (from + wide / 2) }, n, back + x.d / 2), i.rot, color)
  const over = i.w - w
  const put = (l: number, r: number, extra = 0) => {
    const from = s0 - lw + l, fresh = { ...place(u, from, w), id: i.id }, out = items.flatMap((q) => {
      if (q === i) return extra ? [fresh, place(U('cupboard'), from + w, extra)] : [fresh]
      const now = q === L ? l : q === R ? r : null; if (now === null) return [q]
      if (now <= 0) return []
      const a = q === L ? s0 - lw : s0 + i.w + rw - r; return [{ ...q, w: Math.round(now * 100) / 100, x: q.x + t.x * (a + now / 2 - dot(q, t)), y: q.y + t.y * (a + now / 2 - dot(q, t)) }]
    })
    return { items: out, id: i.id }
  }
  if (Math.abs(over) < 0.5) return put(lw, rw)
  // a cupboard fills what's left where there was one, or in the middle of a row. Something standing on its own just gets narrower
  const next = (left: boolean) => items.some((q) => q !== i && isUnit(q) && Math.abs(((q.rot - i.rot + 540) % 360) - 180) < 0.5 && Math.abs(dot(q, n) - q.d / 2 - back) < 12 && Math.abs(left ? dot(q, t) + q.w / 2 - s0 : dot(q, t) - q.w / 2 - s0 - i.w) < 1.5)
  const a = next(true), b = next(false), fill = PLAIN.has(i.kind) || (a && b)
  const narrower = () => ({ items: items.map((q) => (q === i ? { ...place(u, b ? s0 + over : s0, w), id: i.id } : q)), id: i.id })
  if (over > 0 && !fill && (over >= EDGE || (!L && !R))) return narrower()
  if (over >= EDGE) return put(lw, rw, over)
  // the neighbours grow into what's left, or give some up
  const spare = lw + rw + over, fine = (x: number, was: number) => (was ? (x >= EDGE && x <= 150) || Math.abs(x) < 0.01 : Math.abs(x) < 0.01)
  for (const [l, r] of [[lw, spare - lw], [spare - rw, rw], [spare / 2, spare / 2], [EDGE, spare - EDGE], [spare - EDGE, EDGE], [0, spare], [spare, 0]]) if (fine(l, lw) && fine(r, rw)) return put(l, r)
  if (over > 0) return fill ? put(lw, rw, over) : narrower()
  // no cupboards to take it from: into the open floor on either side
  for (const from of [s0, s0 + over]) { const q = place(u, from, w); if (free(q, [i.id])) return { items: items.map((x) => (x === i ? { ...q, id: i.id } : x)), id: i.id } }
  return `A ${u.name.toLowerCase()} needs ${-Math.round(over)} cm more than there is. Make some space beside it first.`
}

/** One straight side of a room. a to b runs left to right for someone facing the wall; in points into the room. */
export interface Side { a: Pt; b: Pt; len: number; t: Pt; in: Pt; rot: number }
export function sidesOf(r: RoomGeo): Side[] {
  const p = r.poly.filter((q, k) => dist(q, r.poly[(k + 1) % r.poly.length]) > 0.1), pts = p.filter((q, k) => { const u = unit(sub(q, p[(k - 1 + p.length) % p.length])), v = unit(sub(p[(k + 1) % p.length], q)); return Math.abs(u.x * v.y - u.y * v.x) > 0.002 })
  return pts.map((a0, k) => {
    let a = a0, b = pts[(k + 1) % pts.length], t = unit(sub(b, a)), n = { x: -t.y, y: t.x }
    if (!inside(add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, n, 0.5), r.poly)) n = { x: -n.x, y: -n.y }
    // an item's left is on the left when its back is to the wall: x across, y into the room
    if (t.x * n.y - t.y * n.x < 0) { [a, b] = [b, a]; t = { x: -t.x, y: -t.y } }
    return { a, b, t, in: n, len: dist(a, b), rot: Math.round((((Math.atan2(t.y, t.x) * 180) / Math.PI + 360) % 360) * 100) / 100 }
  })
}
/** The side of a room nearest a point, and the room. */
export function sideAt(geo: Geo, p: Pt, near: number): { room: RoomGeo; n: number; side: Side } | null {
  let best: { room: RoomGeo; n: number; side: Side; d: number } | null = null
  for (const room of geo.rooms) { const here = inside(p, room.poly); sidesOf(room).forEach((side, n) => { const d = toSegment(p, side.a, side.b).d + (here ? 0 : 6); if (side.len >= 90 && d < near && (!best || d < best.d)) best = { room, n, side, d } }) }
  return best
}

export interface Wishes { sink: boolean; stove: boolean; dish: boolean; wash: boolean; fridge: boolean; double?: boolean; tall: boolean; drawers: boolean; wallcabs: boolean; left: boolean; right: boolean; flip: boolean; color: string }
export const WISHES: Wishes = { sink: true, stove: true, dish: true, wash: false, fridge: true, tall: false, drawers: true, wallcabs: false, left: false, right: false, flip: false, color: '#f1f1ee' }
export const DEEP = 60
interface Span { side: Side; s0: number; s1: number; /** kept for a corner cupboard at either end */ c0: number; c1: number }

/** Fits a kitchen along one side of a room, and round its corners if asked. What had no space is in `left`. */
export function fitKitchen(geo: Geo, room: RoomGeo, n: number, items: Item[], want: Wishes, range?: [number, number]): { items: Item[]; left: string[]; free: number } {
  const sides = sidesOf(room), main = sides[n]; if (!main) return { items: [], left: [], free: 0 }
  // the room's outline may run either way round, so find the neighbours by the corner they share
  const meets = (p: Pt, but: Side) => sides.find((s) => s !== but && Math.abs(dot(s.t, but.t)) < 0.35 && (dist(s.a, p) < 1 || dist(s.b, p) < 1) && dot(but.in, sub(dist(s.a, p) < 1 ? s.b : s.a, p)) > 0)
  const L = want.left ? meets(main.a, main) : undefined, R = want.right ? meets(main.b, main) : undefined
  // what a row can't stand in front of: doors, where they swing, low windows, and things already there
  const keep: Pt[][] = []
  for (const g of geo.openings) {
    const at = (s: number, v: number) => add(add(g.c, g.w.dir, (s * g.o.w) / 2), g.w.out, v)
    if (g.o.kind !== 'window') { keep.push([at(-1.04, g.near - 62), at(1.04, g.near - 62), at(1.04, g.far + 62), at(-1.04, g.far + 62)]); for (const l of leaves(g)) keep.push(sweep(l)) } else if (g.o.sill < 88) keep.push(gapOf(g, g.o.w, 15))
  }
  for (const i of items) if (i.h > 3 && i.z < 90 && !['chair', 'stool', 'highchair', 'person', 'cyl'].includes(i.kind)) keep.push(...footprint(i))
  const rect = (s: Side, s0: number, s1: number, d0: number, d1: number) => [add(add(s.a, s.t, s0), s.in, d0), add(add(s.a, s.t, s1), s.in, d0), add(add(s.a, s.t, s1), s.in, d1), add(add(s.a, s.t, s0), s.in, d1)]
  const spansOf = (side: Side, more: Pt[][]): Span[] => {
    const out: Span[] = [], stop = [...keep, ...more], ok = (s: number, e: number) => { const q = rect(side, s + 0.05, e - 0.05, 1, DEEP); return q.every((p) => inside(p, room.poly)) && !stop.some((k) => overlap(q, k) > 0.3) && !geo.walls.some((w) => overlap(q, w.quad) > 0.3) }
    for (let s = 0; s < side.len - 0.01; s++) { const e = Math.min(side.len, s + 1); if (!ok(s, e)) continue; const last = out[out.length - 1]; if (last && last.s1 > s - 0.01) last.s1 = e; else out.push({ side, s0: s, s1: e, c0: 0, c1: 0 }) }
    return out.filter((q) => q.s1 - q.s0 >= 40)
  }
  const cutTo = ([lo, hi]: [number, number]) => spansOf(main, []).map((s) => ({ ...s, s0: Math.max(s.s0, lo), s1: Math.min(s.s1, hi) })).filter((s) => s.s1 - s.s0 >= 40), spans = range ? cutTo(range) : spansOf(main, [])
  const first = spans.find((s) => s.s0 < 1), end = spans.find((s) => s.s1 > main.len - 1)
  const strips = spans.map((s) => rect(main, s.s0, s.s1, 0, DEEP + 0.5))
  // round the corner, the side row starts where the main one's front is
  if (L && first && first.s1 - first.s0 >= DEEP) { first.c0 = DEEP; spans.push(...spansOf(L, strips)) }
  if (R && end && end.s1 - end.s0 - end.c0 >= DEEP) { end.c1 = DEEP; spans.push(...spansOf(R, strips)) }
  const windows = (s: Side) => geo.openings.filter((g) => g.o.kind === 'window' && toSegment(g.c, s.a, s.b).d < 40 && Math.abs(dot(g.w.dir, s.t)) > 0.99).map((g) => { const c = dot(sub(g.c, s.a), s.t); return [c - g.o.w / 2, c + g.o.w / 2] as const })
  const room4 = new Map(spans.map((s) => [s, s.s1 - s.s0 - s.c0 - s.c1])), hold = new Map<Span, string[]>(spans.map((s) => [s, []])), left: string[] = []
  const most = (l: Span[]) => [...l].sort((a, b) => room4.get(b)! - room4.get(a)!)[0], take = (s: Span | undefined, id: string, w: number) => { if (!s || room4.get(s)! < w - 0.01) { left.push(U(id).name); return false } hold.get(s)!.push(id); room4.set(s, room4.get(s)! - w); return true }
  const lit = spans.filter((s) => windows(s.side).some(([a, b]) => (a + b) / 2 > s.s0 + s.c0 + 25 && (a + b) / 2 < s.s1 - s.c1 - 25)), all = spans
  let wet: Span | undefined
  if (want.sink) { const s = most(lit.filter((q) => room4.get(q)! >= 60)) ?? most(all), w = s ? Math.min(90, room4.get(s)!) : 0; if (s && w >= 50) { take(s, 'sink', 60); wet = s } else left.push('Sink') }
  for (const id of ['stove', 'dish', ...(want.double ? ['double'] as const : []), 'fridge', 'wash', 'tall'] as const) if (want[id]) { const w = U(id).w, by = (id === 'dish' || id === 'wash') && wet && room4.get(wet)! >= w ? wet : most(all); take(by, id, w) }
  const out: Item[] = []; let free = 0
  for (const s of spans) {
    const ids = hold.get(s)!, a = s.s0 + s.c0, len = s.s1 - s.c1 - a, has = (x: string) => ids.includes(x), glass = windows(s.side), at0 = add(s.side.a, s.side.t, s.s0), at1 = add(s.side.a, s.side.t, s.s1), tight = s.side === main ? 0 : dist(at0, s.side === L ? main.a : main.b) < dist(at1, s.side === L ? main.a : main.b) ? -1 : 1 // which end is in the corner
    const rest = len - ids.reduce((t, id) => t + (id === 'sink' ? 0 : U(id).w), 0), sinkW = has('sink') ? Math.max(50, Math.min(90, rest)) : 0; let spare = rest - sinkW
    free += Math.max(0, spare)
    const tall = [...(has('fridge') ? ['fridge'] : []), ...(has('double') ? ['double'] : []), ...(has('tall') ? ['tall'] : [])]
    // tall things at one end, then the stove, then the sink with the machines beside it; the gaps between are cupboards
    type Cell = { id: string; w: number }
    const arrange = (mirror: boolean, x: number, y: number): Cell[] => {
      const g1 = has('stove') ? Math.min(spare, Math.max(0, spare * x)) : 0, left2 = spare - g1, wetGap = has('stove') && has('sink') ? left2 * y : has('sink') ? left2 * x : 0
      const cells: Cell[] = [...tall.map((id) => ({ id, w: U(id).w })), { id: 'gap', w: g1 }, ...(has('stove') ? [{ id: 'stove', w: 60 }] : []), { id: 'gap', w: wetGap }, ...(has('sink') ? [{ id: 'sink', w: sinkW }] : []), ...(has('dish') ? [{ id: 'dish', w: 60 }] : []), ...(has('wash') ? [{ id: 'wash', w: 60 }] : []), { id: 'gap', w: left2 - wetGap }]
      return mirror ? cells.reverse() : cells
    }
    let best: Cell[] = [], score = Infinity
    for (const mirror of [want.flip, !want.flip]) for (let k = 0; k <= 16; k++) for (const y of has('stove') && has('sink') ? [0, 0.15, 0.3, 0.45, 0.55, 0.7, 0.85, 1] : [0.55]) {
      const cells = arrange(mirror, k / 16, y); let at = a, c = (mirror === want.flip ? 0 : 6) + Math.abs(k / 16 - 0.3) * 12 + Math.abs(y - 0.55) * 8
      for (const q of cells) {
        const mid = at + q.w / 2, dark = glass.some(([g0, g1]) => Math.min(at + q.w, g1) - Math.max(at, g0) > 1)
        if (q.id === 'sink' && glass.length && lit.includes(s)) c += Math.min(...glass.map(([g0, g1]) => Math.abs((g0 + g1) / 2 - mid)))
        if (TALL.has(q.id) && dark) c += 4000
        if (q.id === 'stove' && dark) c += 40
        if (TALL.has(q.id) && tight && (mid < a + len / 2 ? -1 : 1) === tight) c += 60
        if (q.id === 'gap' && q.w > 0.5 && q.w < 15) c += 60
        if (q.id === 'stove' && (mid - 30 < a + 1 || mid + 30 > a + len - 1)) c += 8
        at += q.w
      }
      // nobody wants the stove right up against the sink or the fridge
      cells.forEach((q, k2) => { if (q.id !== 'stove') return; for (const step of [-1, 1]) { let j = k2 + step, gap = 0; while (cells[j]?.id === 'gap') { gap += cells[j].w; j += step } if (cells[j] && gap < 30) c += 30 - gap } })
      if (c < score) { score = c; best = cells }
    }
    // slivers too thin for a cupboard go to the sink, or to the next gap along
    const gaps = best.filter((q) => q.id === 'gap'), wide = [...gaps].sort((x, y) => y.w - x.w)[0]
    for (const q of gaps) if (q !== wide && q.w > 0 && q.w < 15) { wide.w += q.w; q.w = 0 }
    if (wide && wide.w > 0 && wide.w < 15) { const sink = best.find((q) => q.id === 'sink'); if (sink) { sink.w += wide.w; wide.w = 0 } }
    const cells: Cell[] = []
    if (s.c0) cells.push({ id: 'corner', w: s.c0 })
    let drawers = want.drawers
    for (const q of best) {
      if (q.w < 0.5) continue
      if (q.id !== 'gap') { cells.push(q); continue }
      const k = Math.max(1, Math.ceil((q.w - 0.01) / 90))
      for (let j = 0; j < k; j++) { const w = q.w / k; cells.push({ id: drawers && w >= 30 ? 'drawers' : 'cupboard', w }); if (drawers && w >= 30) drawers = false }
    }
    if (s.c1) cells.push({ id: 'corner', w: s.c1 })
    let at = s.s0; const high: [number, number][] = [...glass.map(([x, y]) => [x - 2, y + 2] as [number, number])]
    for (const q of cells) {
      const u = U(q.id === 'corner' ? 'cupboard' : q.id), i = make(u, Math.round(q.w * 100) / 100, add(add(s.side.a, s.side.t, at + q.w / 2), s.side.in, u.d / 2), s.side.rot, want.color)
      if (q.id === 'corner') i.name = 'Corner cupboard'
      if (u.h > 100 || q.id === 'stove') high.push([at, at + q.w])
      out.push(i); at += q.w
    }
    if (want.wallcabs) {
      high.sort((x, y) => x[0] - y[0]); let from = s.s0
      for (const [x, y] of [...high, [s.s1, s.s1] as const]) {
        const w = Math.min(x, s.s1) - from
        if (w >= 30) { const k = Math.ceil((w - 0.01) / 90); for (let j = 0; j < k; j++) out.push({ id: uid(), kind: 'wallcab', name: 'Wall cupboard', w: Math.round((w / k) * 100) / 100, d: 33, h: 70, z: 145, rot: s.side.rot, color: want.color, ...add(add(s.side.a, s.side.t, from + (w / k) * (j + 0.5)), s.side.in, 16.5) }) }
        from = Math.max(from, y)
      }
    }
  }
  return { items: out, left, free }
}
