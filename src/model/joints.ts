import type { Plan, Pt, Wall } from './types'
import { uid } from './types'
import type { Geo } from './geometry'
import { add, angleOf, cross, dist, dot, fromAngle, isBent, meet, perp, solve, sub, toSegment, unit } from './geometry'
import { addWall, cut, holding, settle } from './edit'

/*
 * Changing walls after they're drawn. One rule for all of it: changing a wall never bends another one. What it was joined
 * to stays in its own line. It gets longer or shorter, or is split where the wall now meets it.
 * Each of these changes the plan it's given: hand them a copy.
 */
type End = 'a' | 'b'
const node = (p: Plan, id: string) => p.nodes.find((n) => n.id === id)!
const wall = (p: Plan, id: string) => p.walls.find((w) => w.id === id)!
const way = (p: Plan, w: Wall) => unit(sub(node(p, w.b), node(p, w.a)))
const far = (w: Wall, n: string) => (w.a === n ? w.b : w.a)
/** The other walls that end here. */
const at = (p: Plan, n: string, but?: string) => p.walls.filter((w) => w.id !== but && (w.a === n || w.b === n))
const loose = (p: Plan, n: string, but?: string) => at(p, n, but).length === 0
/** Runs more or less the same way: within 25°. */
const alongside = (p: Plan, w: Wall, d: Pt) => Math.abs(cross(way(p, w), d)) < 0.42
const put = (p: Plan, q: Pt) => { const n = { id: uid(), x: q.x, y: q.y }; p.nodes.push(n); return n.id }

/** Writes down which side every wall's thickness is on, so that it stays there when a room opens up. */
export function keepSides(p: Plan) { const g = solve(p); for (const w of p.walls) { const s = g.byId.get(w.id)?.side; if (s === 1) w.flip = true; else if (s) delete w.flip } }

/** A short piece from a wall that stays behind to where the moved one is now, on the same side as the one it carries on from. */
function link(p: Plan, from: string, to: string, like: Wall) {
  const a = node(p, from), b = node(p, to), d = unit(sub(b, a)), n = perp(way(p, like)), out = like.flip ? n : { x: -n.x, y: -n.y }
  addWall(p, from, to, like.t, dot(perp(d), out) > 0, like.low)
}
/** Puts one end of a wall on a new line, given by a point and a direction. */
function land(p: Plan, w: Wall, end: End, q: Pt, d: Pt) {
  const n = w[end], here = { ...node(p, n) }, others = at(p, n, w.id), on = add(q, d, dot(sub(here, q), d)), straight = others.filter((v) => !isBent(v)), over = straight.filter((v) => !alongside(p, v, d))
  if (!straight.length) { Object.assign(node(p, n), on); return }
  if (!over.length) { if (dist(on, here) < 0.5) return; w[end] = put(p, on); link(p, n, w[end], { ...w }); return } // the rest of the line stays where it is
  const c = over.reduce((x, y) => (Math.abs(cross(way(p, y), d)) > Math.abs(cross(way(p, x), d)) ? y : x)), dc = way(p, c), to = meet(q, d, here, dc)!
  if (others.length === 1) {
    const f = far(c, n), end2 = node(p, f), l = dist(here, end2)
    if (dot(sub(to, end2), sub(here, end2)) / l < 3) { w[end] = f; p.walls = p.walls.filter((v) => v !== c); return } // pushed all the way: that wall is used up
    Object.assign(node(p, n), to); return
  }
  if (dist(to, here) < 0.5) return
  const line = over.filter((v) => Math.abs(cross(way(p, v), dc)) < 0.01), ends = [n, ...line.map((v) => far(v, n))], near = ends.find((e) => e !== n && dist(node(p, e), to) < 1)
  if (near) { w[end] = near; return }
  const host = line.find((v) => { const s = toSegment(to, node(p, v.a), node(p, v.b)); return s.d < 0.1 })
  if (host) { w[end] = cut(p, host.id, to); return }
  const from = ends.sort((x, y) => dist(node(p, x), to) - dist(node(p, y), to))[0]; w[end] = put(p, to); link(p, from, w[end], c)
}
/** Lays a wall on a new line. Left as it was if there'd be nothing left of it. */
function relay(p: Plan, id: string, q: Pt, d: Pt) {
  const was = structuredClone({ nodes: p.nodes, walls: p.walls, openings: p.openings }), w = wall(p, id), a = { ...node(p, w.a) }, by = add(sub(q, a), d, -dot(sub(q, a), d)), stops: number[] = []
  // no further than the walls it’s joined to are long, and all the way when it’s nearly there
  for (const n of [w.a, w.b]) { const o = at(p, n, id); if (o.length !== 1 || isBent(o[0]) || alongside(p, o[0], d)) continue; const h = node(p, n), f = node(p, far(o[0], n)), to = meet(add(a, by), d, h, way(p, o[0])); if (!to) continue; const l = dist(h, f), s = dot(sub(to, h), sub(f, h)) / l; if (s > l - 3) stops.push(l / s) }
  let on = add(a, by, stops.length ? Math.min(...stops) : 1)
  // within a centimetre of a corner is on it, so nothing ends up a hair out of line
  if (!stops.length) { const up = perp(d), off = (n: string) => dot(sub(node(p, n), on), up), l = [w.a, w.b].filter((n) => at(p, n, id).length > 1).flatMap((n) => [n, ...at(p, n, id).filter((v) => !isBent(v) && !alongside(p, v, d)).map((v) => far(v, n))]).filter((n) => Math.abs(off(n)) < 1).sort((x, y) => Math.abs(off(x)) - Math.abs(off(y))); if (l[0]) on = add(on, up, off(l[0])) }
  land(p, w, 'a', on, d); land(p, w, 'b', on, d)
  if (w.a === w.b || dot(sub(node(p, w.b), node(p, w.a)), d) < 5) Object.assign(p, was)
}
/** Moves the lines of walls sideways, each by its own amount. What they're joined to stays in its own line: a wall where that can't be is left alone, and out of the map. */
function shiftLines(p: Plan, by: Map<string, Pt>) {
  holding(p, () => {
    const round = (w: Wall) => { // the circle a curved wall is part of
      const a = node(p, w.a), b = node(p, w.b), n = perp(way(p, w)), half = dist(a, b) / 2, h = w.bend! * dist(a, b), mid = add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, n, h); return { mid, c: add(mid, n, -(half * half + h * h) / (2 * h)) }
    }
    const lineAt = (w: Wall, n: string) => {
      const q = node(p, n), s = by.get(w.id); if (!isBent(w)) return { q: s ? add(q, s) : { x: q.x, y: q.y }, d: way(p, w) }
      const { mid, c } = round(w), u = unit(sub(q, c)); return { q: s ? add(q, u, Math.sign(dot(s, sub(mid, c))) * Math.hypot(s.x, s.y)) : { x: q.x, y: q.y }, d: perp(u) }
    }
    const mids = new Map(p.walls.filter((w) => isBent(w) && by.has(w.id)).map((w) => { const { mid } = round(w); return [w.id, add(mid, by.get(w.id)!)] }))
    let spots: [string, Pt][] = []
    for (let again = true; again; ) {
      again = false; spots = []
      for (const n of new Set(p.walls.filter((w) => by.has(w.id)).flatMap((w) => [w.a, w.b]))) {
        const l = at(p, n).map((w) => ({ w, ...lineAt(w, n) })), m = l.find((x) => by.has(x.w.id))!, o = l.reduce((x, y) => (Math.abs(cross(y.d, m.d)) > Math.abs(cross(x.d, m.d)) ? y : x))
        const to = (Math.abs(cross(o.d, m.d)) > 0.05 && meet(m.q, m.d, o.q, o.d)) || m.q
        if (l.every((x) => Math.abs(cross(sub(to, x.q), x.d)) < 0.01)) spots.push([n, to]); else { for (const x of l) by.delete(x.w.id); again = true; break }
      }
    }
    for (const [n, to] of spots) Object.assign(node(p, n), { x: to.x, y: to.y })
    for (const [id, mid] of mids) { if (!by.has(id)) continue; const w = p.walls.find((v) => v.id === id); if (w) { const a = node(p, w.a), b = node(p, w.b); w.bend = dot(sub(mid, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), perp(way(p, w))) / dist(a, b) } }
  })
}
/** Joining a wall close to the end of another leaves a piece sticking out that's shorter than the walls are thick. That's not a wall: the two make a corner. */
function dropStubs(p: Plan, where: (node: string, tip: string) => boolean) {
  for (const w of [...p.walls]) {
    if (isBent(w) || p.openings.some((o) => o.wall === w.id)) continue
    for (const [tip, n] of [[w.a, w.b], [w.b, w.a]]) {
      if (!loose(p, tip, w.id) || !where(n, tip)) continue
      const o = at(p, n, w.id), d = way(p, w); if (dist(node(p, tip), node(p, n)) > Math.max(w.t, ...o.map((v) => v.t)) + 4) continue
      if (o.some((v) => !isBent(v) && Math.abs(cross(way(p, v), d)) < 0.01) && o.some((v) => !isBent(v) && !alongside(p, v, d))) { p.walls = p.walls.filter((v) => v !== w); break }
    }
  }
}
/**
 * Changes walls without their thickness jumping to the other side when a room opens or closes: every wall stays where it
 * stands. One that was drawn along its outside goes inwards from there, so the size that was typed is the size it gets.
 */
export function steady(p: Plan, change: () => void) {
  keepSides(p); for (const w of p.walls) delete w.held
  const old = new Set(p.nodes.map((n) => n.id))
  change()
  dropStubs(p, (n, tip) => !old.has(n) && old.has(tip))
  const g = solve(p), by = new Map<string, Pt>()
  for (const w of p.walls) {
    const q = g.byId.get(w.id); if (!q?.rooms) continue
    if (q.rooms === 1 && w.as) { const side = w.as === 'out' ? -q.side : q.side; if (side === 1) w.flip = true; else delete w.flip }
    if (q.rooms === 1 && q.side !== (w.flip ? 1 : -1)) by.set(w.id, { x: -q.out.x * w.t, y: -q.out.y * w.t })
    delete w.as
  }
  if (!by.size) return keepSides(p)
  // the line goes to the room's side where that fits what it's joined to. Otherwise only the thickness is held where it is
  const all = [...by.keys()], was = structuredClone(p.nodes), bends = p.walls.map((w) => w.bend), pos = p.openings.map((o) => o.pos)
  shiftLines(p, by)
  if (solve(p).rooms.length !== g.rooms.length) { p.nodes = was; p.walls.forEach((w, k) => { if (bends[k] !== undefined) w.bend = bends[k] }); p.openings.forEach((o, k) => { o.pos = pos[k] }); by.clear() }
  for (const w of p.walls) if (all.includes(w.id)) { if (!by.has(w.id)) w.held = true; else for (const o of p.openings) if (o.wall === w.id) o.swing = !o.swing } // the line changes faces, and the door still opens the way it did
  keepSides(p)
}
/** The walls one is joined to, one after the other, and itself. like: only through walls of the same kind. */
export function joinedTo(p: Plan, id: string, like = false): string[] {
  const got = new Set([id]), todo = [wall(p, id)], same = (v: Wall, w: Wall) => !like || (kindOf(v) === kindOf(w))
  while (todo.length) { const w = todo.pop()!; for (const v of p.walls) if (!got.has(v.id) && same(v, w) && [v.a, v.b].some((n) => n === w.a || n === w.b)) { got.add(v.id); todo.push(v) } }
  return [...got]
}
export type WallKind = 'in' | 'yard'
export const kindOf = (w: Pick<Wall, 'low'>): WallKind => (w.low ? 'yard' : 'in')
/** Makes walls another kind. A garden wall that becomes an ordinary one gets the ordinary thickness. Where there's a room, its inside stays the size it is. */
export function makeKind(p: Plan, ids: string[], kind: WallKind, thin: number) {
  const on = p.walls.filter((w) => ids.includes(w.id) && kindOf(w) !== kind)
  steady(p, () => { for (const w of on) { delete w.as; if (kind === 'yard') w.low ??= 180; else delete w.low } })
  if (kind === 'in') for (const w of on) w.t = thin
}

/** One side of a wall: how long it is there, from corner to corner. near: the side its line is on. */
export interface Face { near: boolean; len: number; at: Pt; n: Pt; room?: string }
export function facesOf(geo: Geo, id: string): Face[] {
  const w = geo.byId.get(id); if (!w || w.curved) return []
  return [true, false].map((near): Face => {
    const n = near ? { x: -w.out.x, y: -w.out.y } : w.out
    const e = geo.rooms.flatMap((r) => r.edges.filter((q) => q.wall === id && dot(perp(q.run), n) > 0).map((q) => ({ r, q }))).sort((a, b) => b.q.len - a.q.len)[0]
    if (e) return { near, len: e.q.len, at: e.q.at, n, room: e.r.name || 'the room' }
    // nothing on this side: from corner to corner, less what another wall covers
    let lo = near ? 0 : w.o0, hi = near ? w.len : w.o1
    const on = add(add(w.a, w.out, near ? 0 : w.wall.t), n, 0.4), spans = geo.walls.filter((v) => v.wall.id !== id).flatMap((v) => {
      let a = -Infinity, b = Infinity; const turn = Math.sign(v.quad.reduce((s, p, k) => s + cross(p, v.quad[(k + 1) % v.quad.length]), 0))
      for (let k = 0; k < v.quad.length; k++) { const p = v.quad[k], d = unit(sub(v.quad[(k + 1) % v.quad.length], p)), f = cross(d, sub(on, p)) * turn, s = cross(d, w.dir) * turn; if (Math.abs(s) < 1e-6) { if (f < 0) return [] } else if (s > 0) a = Math.max(a, -f / s); else b = Math.min(b, -f / s) }
      return b - a > 0.1 ? [[a, b]] : []
    })
    for (let k = 0; k < spans.length; k++) for (const [a, b] of spans) { if (a < lo + 0.5 && b > lo) lo = Math.min(b, hi); if (b > hi - 0.5 && a < hi) hi = Math.max(a, lo) }
    return { near, len: hi - lo, at: add(add(w.a, w.dir, (lo + hi) / 2), w.out, near ? 0 : w.wall.t), n }
  })
}

/** Slides a wall sideways. */
export function slideWall(p: Plan, id: string, by: Pt) { steady(p, () => slide(p, id, by)) }
function slide(p: Plan, id: string, by: Pt) { holding(p, () => { const me = wall(p, id); dropStubs(p, (n) => n === me.a || n === me.b); keepSides(p); const w = wall(p, id); relay(p, id, add(node(p, w.a), by), way(p, w)) }) }

export interface Pull { /** how close counts as there, in cm */ reach: number; step: number; free?: boolean }
interface Catch { t: number; join: (p: Plan, w: Wall, end: End) => void }
/** What this end would meet, going from a point in a direction: walls across its way, and the ends of walls in the same line. */
function catches(p: Plan, w: Wall, end: End, from: Pt, d: Pt, reach: number): Catch[] {
  const out: Catch[] = [], mine = w[end]
  const own = (q: Plan, u: Wall, e: End, x: Pt) => { if (loose(q, u[e], u.id)) Object.assign(node(q, u[e]), { x: x.x, y: x.y }); else u[e] = put(q, x) }
  for (const v of p.walls) {
    if (v.id === w.id || isBent(v)) continue
    const a = node(p, v.a), b = node(p, v.b), dv = way(p, v), L = dist(a, b)
    if (Math.abs(cross(dv, d)) < 0.3) { for (const n of [v.a, v.b]) { const q = node(p, n); if (n !== mine && n !== w[end === 'a' ? 'b' : 'a'] && Math.abs(cross(sub(q, from), d)) < 0.6 && dot(sub(q, from), d) > 5) out.push({ t: dot(sub(q, from), d), join: (r, u, e) => { u[e] = n } }) } continue }
    const x = meet(from, d, a, dv); if (!x) continue
    const t = dot(sub(x, from), d), s = dot(sub(x, a), dv); if (t < 5) continue
    const tip = s < 2 ? v.a : s > L - 2 ? v.b : null, gone = Math.max(-s, s - L)
    if (!tip) { out.push({ t, join: (r, u, e) => { const n = cut(r, v.id, x); u[e] = n } }); continue }
    if (tip === mine || tip === w[end === 'a' ? 'b' : 'a']) continue
    // the very end of that wall: if nothing else is there it comes along, so the two make a clean corner
    if (gone > 0.2 && !loose(p, tip, v.id)) { if (gone < 2) out.push({ t, join: (r, u, e) => own(r, u, e, x) }); continue }
    if (gone < Math.max(60, reach)) out.push({ t, join: (r, u, e) => { if (loose(r, tip, v.id)) Object.assign(node(r, tip), { x: x.x, y: x.y }); u[e] = tip } })
  }
  return out
}
/** Thickness of whatever wall is there to go into, so that touching either face counts. */
const nearest = (l: Catch[], t: number, reach: number) => l.filter((c) => Math.abs(c.t - t) < reach).sort((x, y) => Math.abs(x.t - t) - Math.abs(y.t - t))[0]

/** Is this a plain corner of two walls at an angle? Pulling that slides both of them. */
export function isCorner(p: Plan, id: string, end: End) { const w = wall(p, id), o = at(p, w[end], id); return !isBent(w) && o.length === 1 && !isBent(o[0]) && !alongside(p, o[0], way(p, w)) }
/**
 * Pulls one end of a wall. At a plain corner both walls slide along, so everything stays square. Anywhere else only this
 * wall changes: it gets longer or shorter in its own line and joins what it meets. A loose end can be turned as well.
 */
export function pullEnd(p: Plan, id: string, end: End, to: Pt, how: Pull) { steady(p, () => pull(p, id, end, to, how)) }
function pull(p: Plan, id: string, end: End, to: Pt, how: Pull) {
  const w = wall(p, id), n = w[end], others = at(p, n, id)
  if (isBent(w) || (others.length && others.every(isBent))) return holding(p, () => { Object.assign(node(p, n), { x: to.x, y: to.y }) })
  if (isCorner(p, id, end)) return holding(p, () => { keepSides(p); const o = others[0], dw = way(p, w), dv = way(p, o); relay(p, id, to, dw); if (p.walls.some((v) => v.id === o.id)) relay(p, o.id, to, dv) })
  holding(p, () => {
    keepSides(p)
    const from = { ...node(p, w[end === 'a' ? 'b' : 'a']) }, here = { ...node(p, n) }, d0 = unit(sub(here, from)), v = sub(to, from), off = Math.abs(cross(v, d0)), u = unit(v)
    let d = d0
    if (!others.length && (dot(u, d0) < 0 || (off > how.reach * 1.5 && Math.abs(cross(u, d0)) > 0.12))) {
      const raw = angleOf(v), square = Math.round(raw / 45) * 45; d = how.free ? unit(v) : Math.abs(square - raw) < 6 ? fromAngle(square) : fromAngle(Math.round(raw))
    }
    const l = Math.max(5, dot(v, d)), home = others.length > 0 && Math.abs(l - dist(from, here)) < how.reach
    if (home && !how.free) return // not really pulled loose yet
    const thick = Math.max(0, ...p.walls.filter((q) => q.id !== id).map((q) => q.t)), hit = how.free ? undefined : nearest(catches(p, w, end, from, d, how.reach), l, how.reach + thick)
    if (hit) return hit.join(p, w, end)
    const spot = add(from, d, Math.max(5, Math.round(l / how.step) * how.step))
    if (others.length) w[end] = put(p, spot); else Object.assign(node(p, n), spot)
  })
}
/** Nothing holds on to it, so it can go anywhere. */
export const isLoose = (p: Plan, id: string) => { const w = wall(p, id); return loose(p, w.a, id) && loose(p, w.b, id) }
/** Moves a wall that isn't joined to anything. Its ends join what they come close to. */
export function carryWall(p: Plan, id: string, by: Pt, how: Pull) { steady(p, () => carry(p, id, by, how)) }
function carry(p: Plan, id: string, by: Pt, how: Pull) {
  const w = wall(p, id); for (const n of [w.a, w.b]) Object.assign(node(p, n), add(node(p, n), by))
  if (how.free || isBent(w)) return
  const d = way(p, w), back = { x: -d.x, y: -d.y }, L = dist(node(p, w.a), node(p, w.b)), thick = Math.max(0, ...p.walls.filter((q) => q.id !== id).map((q) => q.t))
  const tips = () => ([['b', node(p, w.a), d], ['a', node(p, w.b), back]] as const).map(([end, from, dir]) => ({ end, hit: nearest(catches(p, w, end, from, dir, how.reach), L, how.reach + thick) }))
  const [b, a] = tips(), sb = b.hit ? b.hit.t - L : null, sa = a.hit ? L - a.hit.t : null
  // both ends close to something: fit exactly in between. One: the whole wall moves up to it
  if (sb !== null && sa !== null && Math.abs(sb - sa) > 0.3) { a.hit!.join(p, w, 'a'); nearest(catches(p, w, 'b', node(p, w.a), d, how.reach), dist(node(p, w.a), node(p, w.b)), how.reach + thick)?.join(p, w, 'b'); return settle(p) }
  const s = sb ?? sa; if (s === null) return
  for (const n of [w.a, w.b]) Object.assign(node(p, n), add(node(p, n), d, s))
  for (const t of tips()) if (t.hit && Math.abs(t.hit.t - L) < 0.5) nearest(catches(p, w, t.end, t.end === 'b' ? node(p, w.a) : node(p, w.b), t.end === 'b' ? d : back, how.reach), L, 0.5)?.join(p, w, t.end)
  settle(p)
}
/** Lets go of everything it's joined to. */
export function detachWall(p: Plan, id: string) { steady(p, () => detach(p, id)) }
function detach(p: Plan, id: string) {
  keepSides(p); const w = wall(p, id), was = [w.a, w.b]
  for (const e of ['a', 'b'] as const) if (!loose(p, w[e], id)) w[e] = put(p, node(p, w[e]))
  fuse(p, was)
}
/** Where two walls simply carry on in one line, with nothing else joined there, they become one again. keep: which name stays. */
export function fuse(p: Plan, nodes: string[], keep?: string) {
  for (const n of nodes) {
    const l = at(p, n); if (!node(p, n) || l.length !== 2 || l.some(isBent)) continue
    const [w, v] = l[1].id === keep ? [l[1], l[0]] : l, d = way(p, w), f = far(v, n), g = far(w, n)
    if (f === g || Math.abs(cross(way(p, v), d)) > 0.004 || dot(sub(node(p, f), node(p, n)), sub(node(p, g), node(p, n))) > 0 || w.t !== v.t || w.low !== v.low) continue
    const same = dot(way(p, v), d) > 0, geo = solve(p), a = geo.byId.get(w.id), b = geo.byId.get(v.id)
    if (!a || !b || dot(a.out, b.out) < 0.9 || w.paintL !== (same ? v.paintL : v.paintR) || w.paintR !== (same ? v.paintR : v.paintL)) continue
    const was = structuredClone({ nodes: p.nodes, walls: p.walls, openings: p.openings }), spots = p.openings.filter((o) => o.wall === w.id || o.wall === v.id).map((o) => ({ o, at: geo.openings.find((q) => q.o === o)!.c }))
    if (w.a === n) w.a = f; else w.b = f
    if (dot(perp(way(p, w)), a.out) > 0) w.flip = true; else delete w.flip
    p.walls = p.walls.filter((q) => q !== v)
    for (const s of spots) { s.o.wall = w.id; s.o.pos = dot(sub(s.at, node(p, w.a)), way(p, w)) }
    settle(p)
    const now = solve(p); if (now.rooms.length !== geo.rooms.length || dot(now.byId.get(w.id)!.out, a.out) < 0.9) Object.assign(p, was)
  }
}
/** Takes walls away. What they were joined to closes up into whole walls again. */
export function removeWalls(p: Plan, ids: string[]) { steady(p, () => remove(p, ids)) }
function remove(p: Plan, ids: string[]) {
  keepSides(p); const ends = p.walls.filter((w) => ids.includes(w.id)).flatMap((w) => [w.a, w.b])
  p.walls = p.walls.filter((w) => !ids.includes(w.id)); settle(p); fuse(p, [...new Set(ends)])
}

const SKEW = Math.sin((5 * Math.PI) / 180)
/** Walls that are almost straight up or across, but not quite. */
export const skewWalls = (p: Plan) => p.walls.filter((w) => { if (isBent(w)) return false; const d = way(p, w), o = Math.min(Math.abs(d.x), Math.abs(d.y)); return o > 0.0006 && o < SKEW })
/** Makes those exactly straight, together with what carries on from them. Corners stay joined. */
export function straighten(p: Plan) {
  if (!skewWalls(p).length) return
  const was = new Map(p.nodes.map((n) => [n.id, { x: n.x, y: n.y }])), marks = solve(p).walls.flatMap((w) => w.quad)
  holding(p, () => {
    for (const [ax, run] of [['y', 'x'], ['x', 'y']] as const) {
      const walls = p.walls.filter((w) => !isBent(w) && Math.abs(unit(sub(was.get(w.b)!, was.get(w.a)!))[ax]) < SKEW), done = new Set<string>()
      for (const s of walls) {
        if (done.has(s.a)) continue
        const group = new Set([s.a]), todo = [s.a]; while (todo.length) { const n = todo.pop()!; for (const w of walls) if (w.a === n || w.b === n) { const o = far(w, n); if (!group.has(o)) { group.add(o); todo.push(o) } } }
        for (const n of group) done.add(n)
        const spots = [...group].map((n) => was.get(n)!), lo = Math.min(...spots.map((q) => q[ax])), hi = Math.max(...spots.map((q) => q[ax])); if (hi - lo < 0.02) continue
        // the height most of the house already keeps to
        const score = (c: number) => walls.filter((w) => group.has(w.a) && Math.abs(was.get(w.a)![ax] - c) < 0.3 && Math.abs(was.get(w.b)![ax] - c) < 0.3).reduce((t, w) => t + Math.abs(was.get(w.a)![run] - was.get(w.b)![run]), 0) + 40 * marks.filter((q) => Math.abs(q[ax] - c) < 0.3).length
        const best = spots.map((q) => q[ax]).reduce((x, y) => (score(y) > score(x) ? y : x)); for (const n of group) node(p, n)[ax] = best
      }
    }
  })
}
