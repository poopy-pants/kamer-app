import type { FloorLook, Opening, Plan, Pt } from './types'
import { uid } from './types'
import { add, arcPoints, clamp, isBent, lineLength, cross, dist, dot, fromAngle, inside, meet, solve, sub, toSegment, unit } from './geometry'
import type { Geo, RoomGeo } from './geometry'

/* Each of these changes the plan it's given: hand them a copy. */
const node = (p: Plan, id: string) => p.nodes.find((n) => n.id === id)!
export const wallLen = (p: Plan, id: string) => { const w = p.walls.find((x) => x.id === id)!; const a = node(p, w.a), b = node(p, w.b); return isBent(w) ? lineLength(arcPoints(a, b, w.bend!)) : dist(a, b) }

/** Finds or makes the corner at a point. A point on a wall splits the wall there. */
export function nodeAt(p: Plan, at: Pt, tol: number): string {
  const near = p.nodes.filter((n) => dist(n, at) <= tol).sort((a, b) => dist(a, at) - dist(b, at))[0]
  if (near) return near.id
  for (const w of p.walls) {
    if (isBent(w)) continue // a curve stays in one piece
    const s = toSegment(at, node(p, w.a), node(p, w.b))
    if (s.d <= tol) return splitWall(p, w.id, s.at)
  }
  const n = { id: uid(), x: at.x, y: at.y }
  p.nodes.push(n)
  return n.id
}
/** A corner that was just made for a wall still to come has nothing on it yet: that one stays. */
export function splitWall(p: Plan, id: string, at: Pt): string { const n = cut(p, id, at), all = p.nodes; settle(p); p.nodes = all; return n }
function cut(p: Plan, id: string, at: Pt): string {
  const w = p.walls.find((x) => x.id === id)!, n = { id: uid(), x: at.x, y: at.y }
  const here = dist(node(p, w.a), at), second = { ...w, id: uid(), a: n.id }
  p.nodes.push(n); p.walls.push(second); w.b = n.id
  for (const o of p.openings) if (o.wall === id && o.pos > here) { o.wall = second.id; o.pos -= here }
  return n.id
}
/** Adds a wall and gives back its name. flip: its thickness goes to the right of the way it runs. */
export function addWall(p: Plan, a: string, b: string, t: number, flip = false, low?: number): string | undefined {
  if (a === b || p.walls.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return
  const w = { id: uid(), a, b, t, ...(flip ? { flip } : {}), ...(low ? { low } : {}) }; p.walls.push(w); return w.id
}
/** t: one thickness, or one for each side in turn. */
export function addLoop(p: Plan, pts: Pt[], t: number | number[]) {
  const ids = pts.map((q) => { const n = { id: uid(), ...q }; p.nodes.push(n); return n.id })
  ids.forEach((id, i) => p.walls.push({ id: uid(), a: id, b: ids[(i + 1) % ids.length], t: typeof t === 'number' ? t : t[i] }))
}
export function removeWalls(p: Plan, ids: string[]) {
  p.walls = p.walls.filter((w) => !ids.includes(w.id))
  settle(p)
}
/** Drops loose corners, and keeps openings on their walls. */
export function settle(p: Plan) {
  const used = new Set(p.walls.flatMap((w) => [w.a, w.b]))
  p.nodes = p.nodes.filter((n) => used.has(n.id))
  p.openings = p.openings.filter((o) => p.walls.some((w) => w.id === o.wall))
  for (const o of p.openings) {
    const L = wallLen(p, o.wall)
    if (o.w > L) o.w = L
    o.pos = clamp(o.pos, o.w / 2, L - o.w / 2)
  }
}

/** Moves corners while the doors and windows stay where they are in the house. They stop at the end of their wall, and at each other. */
export function holding(p: Plan, move: () => void) {
  const was = new Map(p.walls.filter((w) => !isBent(w)).map((w) => [w.id, { a: { ...node(p, w.a) }, b: { ...node(p, w.b) } }]))
  move()
  for (const w of p.walls) {
    const o = was.get(w.id), mine = p.openings.filter((q) => q.wall === w.id); if (!o || !mine.length) continue
    const a = node(p, w.a), b = node(p, w.b), L = dist(a, b), va = sub(a, o.a), vb = sub(b, o.b), ma = Math.hypot(va.x, va.y) > 0.001, mb = Math.hypot(vb.x, vb.y) > 0.001
    if (!ma || dist(va, vb) < 0.001) { if (!mb || ma) continue } // this wall kept its start, or moved as a whole
    else for (const q of mine) q.pos = mb ? dot(sub(add(o.a, unit(sub(o.b, o.a)), q.pos), a), unit(sub(b, a))) : L - (dist(o.a, o.b) - q.pos)
    apart(mine, L)
  }
  settle(p)
}
/** Keeps openings on a wall this long, pushing them along rather than letting them overlap. */
function apart(l: Opening[], L: number) {
  const hits = (a: Opening, b: Opening) => a.sill < b.sill + b.h && b.sill < a.sill + a.h, by = [...l].sort((a, b) => a.pos - b.pos)
  for (const o of by) o.pos = clamp(o.pos, o.w / 2, Math.max(o.w / 2, L - o.w / 2))
  by.forEach((o, k) => { for (const q of by.slice(0, k)) if (hits(o, q)) o.pos = Math.max(o.pos, q.pos + (q.w + o.w) / 2) })
  by.reverse().forEach((o, k) => { o.pos = Math.min(o.pos, L - o.w / 2); for (const q of by.slice(0, k)) if (hits(o, q)) o.pos = Math.min(o.pos, q.pos - (q.w + o.w) / 2) })
}
/** Where along a wall an opening may go, as close as possible to where it's wanted: between its neighbours, never past one. Null when there's no space. */
export function slot(p: Plan, o: Opening, wall: string, want: number): number | null {
  const L = wallLen(p, wall), stops = p.openings.filter((q) => q.id !== o.id && q.wall === wall && q.sill < o.sill + o.h && o.sill < q.sill + q.h).sort((a, b) => a.pos - b.pos)
  let from = 0; const free: [number, number][] = []
  for (const q of stops) { free.push([from, q.pos - q.w / 2]); from = Math.max(from, q.pos + q.w / 2) } free.push([from, L])
  const fit = free.filter(([a, b]) => b - a >= o.w - 0.01), to = ([a, b]: [number, number]) => clamp(want, a + o.w / 2, Math.max(a + o.w / 2, b - o.w / 2))
  const here = o.wall === wall ? fit.find(([a, b]) => o.pos > a - 0.01 && o.pos < b + 0.01) : undefined
  return here ? to(here) : fit.length ? fit.map(to).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0] : null
}
/** Makes a wall longer or shorter and carries the walls after it along, so corners keep their angles where they can. */
export function stretchWall(p: Plan, id: string, by: number) { holding(p, () => stretch(p, id, by)) }
function stretch(p: Plan, id: string, by: number) {
  const w = p.walls.find((x) => x.id === id)!, a = node(p, w.a), b = node(p, w.b), d = unit(sub(b, a))
  if (dist(a, b) + by < 1) return
  const move = new Set([w.b]), queue = [w.b]
  let looped = false
  while (queue.length) {
    const n = queue.pop()!
    for (const v of p.walls) {
      if (v.id === id || (v.a !== n && v.b !== n)) continue
      if (Math.abs(cross(unit(sub(node(p, v.b), node(p, v.a))), d)) < 0.02) continue // runs the same way: it takes up the change
      const o = v.a === n ? v.b : v.a
      if (o === w.a) looped = true
      if (!move.has(o)) { move.add(o); queue.push(o) }
    }
  }
  for (const n of looped ? [w.b] : move) Object.assign(node(p, n), add(node(p, n), d, by))
  settle(p)
}
/** Bends a wall. Close to straight is straight, and a semicircle is as far as it goes. */
export function bendWall(p: Plan, id: string, bend: number) {
  const w = p.walls.find((x) => x.id === id)!, was = wallLen(p, id), b = clamp(bend, -0.5, 0.5)
  if (Math.abs(b) < 0.015) delete w.bend; else w.bend = b
  const now = wallLen(p, id)
  for (const o of p.openings) if (o.wall === id) o.pos *= now / was
  settle(p)
}
/** A round room: four quarter circles. */
export function addRound(p: Plan, x: number, y: number, across: number, t: number) {
  const r = across / 2, ids = [[x + r, y], [x + across, y + r], [x + r, y + across], [x, y + r]].map(([px, py]) => { const n = { id: uid(), x: px, y: py }; p.nodes.push(n); return n.id })
  ids.forEach((id, i) => p.walls.push({ id: uid(), a: id, b: ids[(i + 1) % 4], t, bend: -(Math.SQRT2 - 1) / 2 }))
}
/** Turns a wall about its a end. */
export function aimWall(p: Plan, id: string, deg: number) { holding(p, () => aim(p, id, deg)) }
function aim(p: Plan, id: string, deg: number) {
  const w = p.walls.find((x) => x.id === id)!, a = node(p, w.a)
  Object.assign(node(p, w.b), add(a, fromAngle(deg), dist(a, node(p, w.b))))
}
/** Slides a wall sideways; the walls it meets get longer or shorter and keep their angles. */
export function slideWall(p: Plan, id: string, by: Pt) { holding(p, () => slide(p, id, by)) }
function slide(p: Plan, id: string, by: Pt) {
  const w = p.walls.find((x) => x.id === id)!, a = { ...node(p, w.a) }, b = { ...node(p, w.b) }, d = unit(sub(b, a))
  const place = (n: string, at: Pt) => {
    const others = p.walls.filter((v) => v.id !== id && (v.a === n || v.b === n))
    const hits = others.map((v) => meet(add(a, by), d, at, unit(sub(node(p, v.a === n ? v.b : v.a), at)))).filter(Boolean) as Pt[]
    return hits.length === 1 ? hits[0] : add(at, by)
  }
  const na = place(w.a, a), nb = place(w.b, b)
  if (dot(sub(nb, na), d) < 5) return
  // a wall that carries on in the same line stays behind: the wall between them makes the step
  const inLine = (n: string) => p.walls.some((v) => v.id !== id && !isBent(v) && (v.a === n || v.b === n) && Math.abs(cross(unit(sub(node(p, v.b), node(p, v.a))), d)) < 0.01), ends = [['a', w.a, na], ['b', w.b, nb]] as const, steps = ends.filter(([, n, to]) => inLine(n) && dist(node(p, n), to) > 0.5)
  for (const [, n, to] of ends) if (!steps.some((s) => s[1] === n)) Object.assign(node(p, n), to)
  for (const [end, n, to] of steps) {
    const on = p.walls.find((v) => { if (v.id === id || isBent(v) || (v.a !== n && v.b !== n)) return false; const s = toSegment(to, node(p, v.a), node(p, v.b)); return s.d < 0.1 && dist(to, node(p, v.a)) > 1 && dist(to, node(p, v.b)) > 1 })
    if (on) { w[end] = cut(p, on.id, to); continue }
    const at = { id: uid(), x: to.x, y: to.y }; p.nodes.push(at); w[end] = at.id; addWall(p, n, at.id, w.t)
  }
}
/** Moves a room, with its name, openings and the furniture standing in it. */
export function moveRoom(p: Plan, room: RoomGeo, by: Pt) {
  for (const id of new Set([...room.nodes])) { const n = node(p, id); n.x += by.x; n.y += by.y }
  const m = p.rooms.find((r) => r.id === room.metaId)
  if (m) { m.x += by.x; m.y += by.y }
  for (const z of p.zones ?? []) if (z.pts.every((q) => inside({ x: q.x + (room.label.x - q.x) * 0.02, y: q.y + (room.label.y - q.y) * 0.02 }, room.poly))) for (const q of z.pts) { q.x += by.x; q.y += by.y }
  for (const l of p.layouts) for (const i of l.items) if (inside(i, room.poly)) { i.x += by.x; i.y += by.y }
}
export function setRoom(p: Plan, room: RoomGeo, patch: { name?: string; paint?: string } & Partial<FloorLook>) {
  let m = p.rooms.find((r) => r.id === room.metaId)
  if (!m) { m = { id: uid(), x: room.label.x, y: room.label.y, name: '', floor: 'oak' }; p.rooms.push(m) }
  Object.assign(m, patch)
}
/** Joined to walls of other rooms? Then it can't be moved on its own. */
export const roomIsFree = (geo: Geo, room: RoomGeo) => !room.found && !geo.rooms.some((r) => r !== room && r.nodes.some((n) => room.nodes.includes(n)))
export { solve }

/** A space that's nearly a room: the shortest line that would close it, squarely if it can. */
export interface Gap { at: Pt; from: Pt; to: Pt }
export function gapAt(p: Plan, at: Pt): Gap | null {
  const began = Date.now(), geo = solve(p); if (p.walls.length < 2 || geo.rooms.some((r) => inside(at, r.poly)) || geo.walls.some((w) => inside(at, w.quad))) return null
  // walls on most sides, or it's just the garden
  const seen = [0, 90, 180, 270].filter((d) => { const far = add(at, fromAngle(d), 3000); return geo.walls.some((w) => crosses(at, far, w.a, w.b)) }); if (seen.length < 3) return null
  const straight = p.walls.filter((w) => !isBent(w)).map((w) => [node(p, w.a), node(p, w.b)] as const), tries: { from: Pt; to: Pt; score: number }[] = []
  const linked = (a: string, b: string) => p.walls.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))
  p.nodes.forEach((n, k) => {
    for (const m of p.nodes.slice(k + 1)) { const l = dist(n, m), d = unit(sub(m, n)), square = Math.min(Math.abs(d.x), Math.abs(d.y)) < 0.002; if (l > 5 && l < 1500 && !linked(n.id, m.id)) tries.push({ from: n, to: m, score: l + (square ? 0 : 40) }) }
    for (const [a, b] of straight) { const s = toSegment(n, a, b); if (s.d > 5 && s.d < 1500 && dist(s.at, a) > 1 && dist(s.at, b) > 1 && Math.abs(dot(unit(sub(s.at, n)), unit(sub(b, a)))) < 0.01) tries.push({ from: n, to: s.at, score: s.d }) }
  })
  tries.sort((x, y) => x.score - y.score)
  for (const t of tries.slice(0, 250)) {
    if (Date.now() - began > 400) break
    const a = add(t.from, unit(sub(t.to, t.from)), 1), b = add(t.to, unit(sub(t.from, t.to)), 1)
    if (straight.some(([u, v]) => crosses(a, b, u, v))) continue
    const q = structuredClone(p); closeGap(q, { at, ...t }, false); if (solve(q).rooms.some((r) => inside(at, r.poly))) return { at, from: { x: t.from.x, y: t.from.y }, to: { x: t.to.x, y: t.to.y } }
  }
  return null
}
const crosses = (a: Pt, b: Pt, c: Pt, d: Pt) => { const s = (p: Pt, q: Pt, r: Pt) => cross(sub(q, p), sub(r, p)); return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0 }
/** Closes it with a wall, or with an opening as wide and high as the wall: a floor's edge with nothing standing on it. */
export function closeGap(p: Plan, g: Gap, open: boolean) {
  const a = nodeAt(p, g.from, 0.5), b = nodeAt(p, g.to, 0.5), t = p.walls[0]?.t ?? 11, before = new Set(p.walls.map((w) => w.id)); addWall(p, a, b, t)
  const w = p.walls.find((q) => !before.has(q.id)); if (open && w) { const l = wallLen(p, w.id); p.openings.push({ id: uid(), wall: w.id, kind: 'arch', pos: l / 2, w: l, h: p.wallH, sill: 0 }) }
}
