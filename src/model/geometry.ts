import { enclosed } from './spaces'
import type { FloorLook, Opening, Plan, PlanNode, Pt, Wall } from './types'

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y })
export const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k })
export const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y
export const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x
export const len = (a: Pt) => Math.hypot(a.x, a.y)
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
export const unit = (a: Pt): Pt => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l } }
/** a quarter turn */
export const perp = (a: Pt): Pt => ({ x: -a.y, y: a.x })
export const rotate = (p: Pt, deg: number): Pt => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c } }
export const fromAngle = (deg: number): Pt => rotate({ x: 1, y: 0 }, deg)
export const angleOf = (p: Pt) => (Math.atan2(p.y, p.x) * 180) / Math.PI
export const norm360 = (d: number) => ((d % 360) + 360) % 360
export const area = (p: Pt[]) => p.reduce((s, a, i) => s + cross(a, p[(i + 1) % p.length]), 0) / 2
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export function meet(p: Pt, d: Pt, q: Pt, e: Pt): Pt | null {
  const c = cross(d, e)
  if (Math.abs(c) < 0.02) return null
  return add(p, d, cross(sub(q, p), e) / c)
}
export function inside(p: Pt, poly: Pt[]): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}
export function toSegment(p: Pt, a: Pt, b: Pt) {
  const ab = sub(b, a), l2 = dot(ab, ab) || 1
  const t = clamp(dot(sub(p, a), ab) / l2, 0, 1), at = add(a, ab, t)
  return { t, at, d: dist(p, at) }
}

/** The points along a curved wall, ends included. */
export function arcPoints(a: Pt, b: Pt, bend: number): Pt[] {
  const L = dist(a, b), s = clamp(bend, -0.5, 0.5) * L, d = unit(sub(b, a)), n = perp(d), R = (L * L / 4 + s * s) / (2 * Math.abs(s))
  const c = add(add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, n, s), n, -Math.sign(s) * R), sweep = (4 * Math.atan(2 * Math.abs(s) / L) * 180) / Math.PI, way = s > 0 ? -1 : 1
  const N = Math.round(clamp(Math.ceil(sweep / 6), 4, 40))
  return Array.from({ length: N + 1 }, (_, k) => (k === 0 ? { x: a.x, y: a.y } : k === N ? { x: b.x, y: b.y } : add(c, rotate(sub(a, c), (way * sweep * k) / N))))
}
export const isBent = (w: Wall) => typeof w.bend === 'number' && Math.abs(w.bend) >= 0.01
export const lineLength = (p: Pt[]) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0)

/** A straight wall, or one short piece of a curved one. */
export interface WallGeo {
  /** how far along the whole wall this piece starts, and how long the whole wall is */
  start: number; total: number; curved?: boolean
  wall: Wall; a: Pt; b: Pt; dir: Pt; len: number
  /** which way the thickness goes from the line, as a direction */
  out: Pt; side: 1 | -1
  /** where the far face starts and ends, measured along dir from a (corners are mitred) */
  o0: number; o1: number
  /** a, b, then the far face back again */
  quad: Pt[]
  between: boolean
  /** how many of its sides have a room joined up to them */
  rooms: number
}
/** One wall of a room, seen from inside. at: the middle of it, and which way it runs there. */
export interface RoomEdge { curved?: boolean; at: Pt; run: Pt; wall: string; forward: boolean; p: Pt; q: Pt; len: number }
export interface RoomGeo {
  key: string; edges: RoomEdge[]; poly: Pt[]; area: number; label: Pt; nodes: string[]
  metaId?: string; name: string; look: FloorLook; paint?: string
  /** enclosed by other rooms' walls, so it can't be moved on its own */
  found?: boolean
}
/** w is the wall where the opening is. On a curved wall that's a straight line touching the curve; host is the piece it's on. */
export interface OpeningGeo { /** the room is on the side the thickness is on, so curtains go there */ turned?: boolean; o: Opening; w: WallGeo; host: WallGeo; c: Pt; near: number; far: number; band?: { inner: Pt[]; outer: Pt[] } }
/** walls: every straight piece. byId: whole walls, a curved one with its full outline. */
export interface Geo { walls: WallGeo[]; byId: Map<string, WallGeo>; rooms: RoomGeo[]; openings: OpeningGeo[]; nodes: Map<string, PlanNode> }

/** Curved walls are worked out as a row of short straight ones. */
interface Piece extends Wall { src: Wall; start: number; total: number; curved?: boolean }
interface Half { w: Piece; from: string; to: string; fwd: boolean; ang: number }

/** Works out everything that follows from the walls: rooms, which side each wall's thickness is on, corners, and clear inside sizes. */
export function solve(plan: Pick<Plan, 'nodes' | 'walls' | 'openings' | 'rooms'>): Geo {
  const real = new Map(plan.nodes.map((n) => [n.id, n])), nodes = new Map(real)
  const walls = plan.walls.filter((w) => nodes.has(w.a) && nodes.has(w.b) && dist(nodes.get(w.a)!, nodes.get(w.b)!) > 0.01).flatMap((w): Piece[] => {
    const a = nodes.get(w.a)!, b = nodes.get(w.b)!
    if (!isBent(w)) return [{ ...w, src: w, start: 0, total: dist(a, b) }]
    const p = arcPoints(a, b, w.bend!), total = lineLength(p), name = (k: number) => (k === 0 ? w.a : k === p.length - 1 ? w.b : `${w.id}~${k}`)
    p.forEach((q, k) => { if (k && k < p.length - 1) nodes.set(name(k), { id: name(k), ...q }) })
    let start = 0
    return p.slice(1).map((q, k) => { const piece = { ...w, id: `${w.id}~${k}`, a: name(k), b: name(k + 1), src: w, start, total, curved: true }; start += dist(p[k], q); return piece })
  })
  const outOf = new Map<string, Half[]>()
  for (const w of walls) {
    const a = nodes.get(w.a)!, b = nodes.get(w.b)!
    const put = (h: Half) => outOf.set(h.from, [...(outOf.get(h.from) ?? []), h])
    put({ w, from: w.a, to: w.b, fwd: true, ang: angleOf(sub(b, a)) })
    put({ w, from: w.b, to: w.a, fwd: false, ang: angleOf(sub(a, b)) })
  }
  for (const l of outOf.values()) l.sort((p, q) => p.ang - q.ang)

  // Walk round every face. Turning to the previous wall at each corner goes round rooms clockwise (positive area, y down).
  const seen = new Set<string>(), hk = (h: Half) => h.w.id + (h.fwd ? '+' : '-')
  const loops: Half[][] = []
  for (const l of outOf.values()) for (const start of l) {
    if (seen.has(hk(start))) continue
    const loop: Half[] = []
    let h = start
    while (!seen.has(hk(h))) {
      seen.add(hk(h)); loop.push(h)
      const at = outOf.get(h.to)!, i = at.findIndex((x) => x.w.id === h.w.id && x.fwd !== h.fwd)
      h = at[(i - 1 + at.length) % at.length]
    }
    // a wall that sticks into the room is passed on both sides: leave it out of the outline
    const count = new Map<string, number>()
    loop.forEach((x) => count.set(x.w.id, (count.get(x.w.id) ?? 0) + 1))
    const clean = loop.filter((x) => count.get(x.w.id) === 1)
    if (clean.length >= 3 && !clean.some((x) => x.w.src.low) && area(clean.map((x) => nodes.get(x.from)!)) > 100) loops.push(clean)
  }

  // going round clockwise, the room is on the perp() side of each wall
  const roomSides = new Map<string, Set<1 | -1>>()
  for (const loop of loops) for (const h of loop) {
    const s = roomSides.get(h.w.id) ?? new Set(); s.add(h.fwd ? 1 : -1); roomSides.set(h.w.id, s)
  }
  const sideOf = (w: Wall): 1 | -1 => {
    const s = roomSides.get(w.id)
    if (s?.size === 1 && !w.held) return s.has(1) ? -1 : 1
    return w.flip ? 1 : -1
  }

  const geos: WallGeo[] = walls.map((w) => {
    const a = nodes.get(w.a)!, b = nodes.get(w.b)!, dir = unit(sub(b, a)), L = dist(a, b), side = sideOf(w)
    const out = { x: perp(dir).x * side, y: perp(dir).y * side }
    /** How far along the far face runs at this end: mitred with the next wall round on the thick side. */
    const end = (nodeId: string, at: Pt, away: Pt): number => {
      const others = outOf.get(nodeId)!.filter((h) => h.w.id !== w.id)
      if (!others.length) return 0
      const turn = Math.sign(cross(away, out)) // the way round from this wall to its thick side
      const gap = (h: Half) => norm360(turn * (h.ang - angleOf(away)))
      const next = others.reduce((p, q) => (gap(q) < gap(p) ? q : p)), g = gap(next)
      if (Math.abs(g - 180) < 1.3 || g < 8 || g > 352) return 0
      const nd = fromAngle(next.ang), nout = perp(sub(nodes.get(next.w.b)!, nodes.get(next.w.a)!))
      const ns = sideOf(next.w), no = unit({ x: nout.x * ns, y: nout.y * ns })
      const facing = Math.sign(cross(nd, no)) === -turn
      const hit = meet(add(at, out, w.t), away, facing ? add(at, no, next.w.t) : at, nd)
      // two walls nearly in one line meet far away, if at all: there they just end, instead of growing a spike
      const e = hit ? dot(sub(hit, at), away) : 0; return Math.abs(g - 180) < 25 && Math.abs(e) > Math.max(w.t, next.w.t) ? 0 : clamp(e, -4 * w.t, L)
    }
    const o0 = end(w.a, a, dir), o1 = L - end(w.b, b, { x: -dir.x, y: -dir.y })
    return {
      start: w.start, total: w.total, curved: w.curved, wall: w.src, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, dir, len: L, out, side, o0, o1, between: (roomSides.get(w.id)?.size ?? 0) !== 1, rooms: roomSides.get(w.id)?.size ?? 0,
      quad: [a, b, add(add(a, dir, o1), out, w.t), add(add(a, dir, o0), out, w.t)].map((p) => ({ x: p.x, y: p.y })),
    }
  })
  const piece = new Map(walls.map((w, i) => [w.id, geos[i]])), byId = new Map<string, WallGeo>()
  for (const g of geos) {
    if (!g.curved) { byId.set(g.wall.id, g); continue }
    if (byId.has(g.wall.id)) continue
    const all = geos.filter((q) => q.wall === g.wall), last = all[all.length - 1], dir = unit(sub(last.b, g.a)), n = perp(dir)
    byId.set(g.wall.id, { ...g, b: last.b, dir, len: dist(g.a, last.b), start: 0, out: { x: n.x * g.side, y: n.y * g.side }, quad: [...all.map((q) => q.quad[0]), last.quad[1], ...all.map((q) => q.quad[2]).reverse(), g.quad[3]] })
  }

  const rooms: RoomGeo[] = loops.map((loop) => {
    const lines = loop.map((h) => {
      const g = piece.get(h.w.id)!, from = nodes.get(h.from)!, to = nodes.get(h.to)!, d = unit(sub(to, from)), n = perp(d)
      return { h, d, p: add(from, n, dot(g.out, n) > 0 ? h.w.t : 0), q: add(to, n, dot(g.out, n) > 0 ? h.w.t : 0) }
    })
    const poly: Pt[] = [], starts: Pt[] = [], ends: Pt[] = []
    lines.forEach((l, i) => {
      const prev = lines[(i - 1 + lines.length) % lines.length]
      const cross2 = meet(prev.p, prev.d, l.p, l.d), hit = cross2 && Math.abs(cross(prev.d, l.d)) < 0.42 && dot(prev.d, l.d) > 0 && dist(cross2, nodes.get(l.h.from)!) > 2 * Math.max(prev.h.w.t, l.h.w.t) ? null : cross2
      ends[(i - 1 + lines.length) % lines.length] = hit ?? prev.q
      starts[i] = hit ?? l.p
      if (hit) poly.push(hit)
      else { poly.push(prev.q); if (dist(prev.q, l.p) > 0.1) poly.push(l.p) }
    })
    const runs = lines.map((l, i) => ({ src: l.h.w.src.id, curved: !!l.h.w.curved, fwd: l.h.fwd, p: starts[i], q: ends[i], d: l.d, len: dot(sub(ends[i], starts[i]), l.d) }))
    // the pieces of a curved wall count as one, so begin where a wall does
    const from = Math.max(0, runs.findIndex((r, i) => r.src !== runs[(i - 1 + runs.length) % runs.length].src)), groups: (typeof runs)[] = []
    for (let i = 0; i < runs.length; i++) { const r = runs[(from + i) % runs.length], g = groups[groups.length - 1]; if (r.curved && g?.[0].src === r.src) g.push(r); else groups.push([r]) }
    const edges: RoomEdge[] = groups.map((g) => { const m = g[g.length >> 1], even = g.length % 2 === 0; return { wall: g[0].src, forward: g[0].fwd, curved: g[0].curved, p: g[0].p, q: g[g.length - 1].q, len: g.reduce((s, r) => s + r.len, 0), at: even ? m.p : { x: (m.p.x + m.q.x) / 2, y: (m.p.y + m.q.y) / 2 }, run: m.d } })
    const meta = plan.rooms.find((r) => inside(r, poly))
    return {
      key: [...new Set(loop.map((h) => h.w.src.id))].sort().join('.'), edges, poly, area: Math.abs(area(poly)), label: middle(poly), nodes: loop.map((h) => h.from).filter((n) => real.has(n)),
      metaId: meta?.id, name: meta?.name ?? '', look: { floor: meta?.floor ?? 'oak', color: meta?.color, size: meta?.size, turn: meta?.turn, grout: meta?.grout }, paint: meta?.paint,
    }
  })

  // What the walls really enclose, joined or not. Where that's a room already, and the same shape, it stays as it is.
  // Otherwise the space itself is the room: a hall between other rooms, or the two sides of a wall that only touches the next one.
  const spaces = enclosed(geos.filter((g) => !g.wall.low)).map((s) => ({ ...s, heart: middle(s.poly), size: Math.abs(area(s.poly)) })), same = (r: RoomGeo, s: (typeof spaces)[number]) => inside(r.label, s.poly) || inside(s.heart, r.poly)
  const kept = new Map(rooms.map((r) => [r, spaces.filter((s) => same(r, s))]))
  for (const s of spaces) {
    const was = rooms.filter((r) => kept.get(r)?.includes(s)), only = was.length === 1 && kept.get(was[0])!.length === 1 ? was[0] : null
    if (only && Math.abs(only.area - s.size) < s.size * 0.003) continue
    for (const e of s.edges) { const others = rooms.some((r) => !was.includes(r) && r.edges.some((q) => q.wall === e.wall)) || s.edges.some((q) => q !== e && q.wall === e.wall && q.forward !== e.forward), inward = perp(e.run); for (const g of [...geos.filter((q) => q.wall.id === e.wall), byId.get(e.wall)!]) if (others) g.between = true; else if (dot(g.out, inward) < 0) g.between = false }
    if (only) { Object.assign(only, { poly: s.poly, edges: s.edges, area: s.size, label: s.heart }); continue }
    for (const r of was) if (kept.has(r)) { rooms.splice(rooms.indexOf(r), 1); kept.delete(r) }
    const meta = plan.rooms.find((r) => inside(r, s.poly))
    rooms.push({ key: `~${[...new Set(s.edges.map((e) => e.wall))].sort().join('.')}`, poly: s.poly, edges: s.edges, found: true, area: s.size, label: s.heart, nodes: [], metaId: meta?.id, name: meta?.name ?? '', look: { floor: meta?.floor ?? 'oak', color: meta?.color, size: meta?.size, turn: meta?.turn, grout: meta?.grout }, paint: meta?.paint })
  }
  const keys = new Set<string>(); for (const r of rooms) { while (keys.has(r.key)) r.key += '+'; keys.add(r.key) }

  // Two rooms side by side each have their own wall in the same gap, so an opening in one goes through both.
  const openings: OpeningGeo[] = []
  for (const o of plan.openings) {
    const whole = byId.get(o.wall)
    if (!whole) continue
    if (whole.curved) { openings.push({ o, ...touching(geos, o) }); continue }
    const w = whole, c = add(w.a, w.dir, o.pos)
    let near = 0, far = w.wall.t
    for (const v of geos) {
      if (v === w || Math.abs(cross(v.dir, w.dir)) > 0.02) continue
      const s = dot(sub(c, v.a), v.dir)
      if (s < 0 || s > v.len) continue
      const d0 = dot(sub(v.a, c), w.out), d1 = d0 + dot(v.out, w.out) * v.wall.t
      const lo = Math.min(d0, d1), hi = Math.max(d0, d1)
      if (lo <= far + 1 && hi >= near - 1) { near = Math.min(near, lo); far = Math.max(far, hi); if (v.wall.id !== w.wall.id && !v.wall.low && !w.wall.low) v.between = w.between = true }
    }
    openings.push({ o, w, host: w, c, near, far })
  }
  // Curtains go in the room. Where there's none, inside whatever the walls go round: walls meant for the garden may still stand round a house.
  let round: Pt[][] | undefined
  for (const g of openings) {
    if (!g.o.curtain) continue
    const at = (v: number) => add(g.c, g.w.out, v), here = at(g.near - 8), there = at(g.far + 8), room = (q: Pt) => rooms.some((r) => inside(q, r.poly))
    if (room(here)) continue
    if (room(there)) { g.turned = true; continue }
    round ??= enclosed(geos).map((s) => s.poly)
    if (!round.some((q) => inside(here, q)) && round.some((q) => inside(there, q))) g.turned = true
  }
  return { walls: geos, byId, rooms, openings, nodes: real }
}

/** Where an opening sits on a curved wall. The door or window itself is straight, from one side of the opening to the other; band is the curved strip of wall it takes out. */
export function touching(walls: WallGeo[], o: Pick<Opening, 'wall' | 'pos' | 'w'>): Omit<OpeningGeo, 'o'> {
  const all = walls.filter((g) => g.wall.id === o.wall), t = all[0].wall.t, total = all[0].total
  const on = (s: number) => all.find((g) => s <= g.start + g.len) ?? all[all.length - 1], at = (s: number) => { const g = on(s); return add(g.a, g.dir, s - g.start) }
  const s0 = clamp(o.pos - o.w / 2, 0, total), s1 = clamp(o.pos + o.w / 2, 0, total), host = on(o.pos)
  const inner = [at(s0), ...all.slice(1).filter((g) => g.start > s0 + 0.1 && g.start < s1 - 0.1).map((g) => g.a), at(s1)]
  // straight out from the circle's middle, so the far edge is a true curve too
  const outer = inner.map((p, k) => { const d = unit(sub(inner[Math.min(k + 1, inner.length - 1)], inner[Math.max(k - 1, 0)])); return add(p, perp(d), host.side * t) })
  const a = inner[0], b = inner[inner.length - 1], dir = unit(sub(b, a)), n = perp(dir), out = { x: n.x * host.side, y: n.y * host.side }, c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const depth = [...inner, ...outer].map((p) => dot(sub(p, c), out))
  return { w: { ...host, dir, out, a: add(c, dir, -o.pos), len: total, start: 0 }, host, c, near: Math.min(...depth), far: Math.max(...depth), band: { inner, outer } }
}
/** The outline of the piece of wall an opening takes out, with a little to spare. */
export function gapOf(g: Omit<OpeningGeo, 'o'>, wide: number, more = 0.5): Pt[] {
  if (g.band) return [...g.band.inner.map((p) => add(p, g.w.out, -more)), ...g.band.outer.map((p) => add(p, g.w.out, more)).reverse()]
  const at = (s: number, v: number) => add(add(g.c, g.w.dir, (s * wide) / 2), g.w.out, v)
  return [at(-1, g.near - more), at(1, g.near - more), at(1, g.far + more), at(-1, g.far + more)]
}

/** The spot furthest from the edges: where a room's name fits best. */
function middle(poly: Pt[]): Pt {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, score = -1
  const N = 12
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const p = { x: x0 + ((x1 - x0) * i) / N, y: y0 + ((y1 - y0) * j) / N }
    if (!inside(p, poly)) continue
    const d = Math.min(...poly.map((a, k) => toSegment(p, a, poly[(k + 1) % poly.length]).d)) - dist(p, { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }) * 0.02
    if (d > score + 0.5) { score = d; best = p }
  }
  return best
}

export function bounds(geo: Geo, items: { x: number; y: number; w: number; d: number }[]) {
  const pts = geo.walls.flatMap((w) => w.quad)
  for (const i of items) { const r = Math.hypot(i.w, i.d) / 2; pts.push({ x: i.x - r, y: i.y - r }, { x: i.x + r, y: i.y + r }) }
  if (!pts.length) return null
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
