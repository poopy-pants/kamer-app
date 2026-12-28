import { lift } from './fit'
import type { Item, Plan, Pt, Storey } from './types'
import { uid } from './types'
import { addLoop, nodeAt, setRoom } from './edit'
import { solve } from './geometry'
import { CATALOG } from './catalog'

export function emptyPlan(name = 'My room'): Plan {
  const l = { id: uid(), name: 'Layout 1', items: [] }
  return { v: 1, id: uid(), name, updated: Date.now(), wallH: 260, nodes: [], walls: [], openings: [], rooms: [], layouts: [l], active: l.id }
}
export const rect = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]
/** An L: a w × h rectangle with a cw × ch piece missing at the bottom right. */
export const ell = (x: number, y: number, w: number, h: number, cw: number, ch: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h - ch }, { x: x + w - cw, y: y + h - ch }, { x: x + w - cw, y: y + h }, { x, y: y + h }]

export function fromPreset(name: string, x: number, y: number, rot = 0, extra: Partial<Item> = {}): Item {
  const p = CATALOG.find((c) => c.name === name)!
  return { id: uid(), kind: p.kind, name: p.name, w: p.w, d: p.d, h: p.h, z: p.z ?? 0, color: p.color, x, y, rot, ...p.opt, ...extra }
}

/** A small flat to try things out on, with one angled wall. */
export function examplePlan(): Plan {
  const p = emptyPlan('Example flat'), T = 11
  addLoop(p, [{ x: 0, y: 0 }, { x: 560, y: 0 }, { x: 560, y: 330 }, { x: 460, y: 430 }, { x: 0, y: 430 }], T)
  addLoop(p, rect(571, 0, 340, 330), T)
  const wallNear = (pt: Pt) => {
    const n = (id: string) => p.nodes.find((q) => q.id === id)!
    return p.walls.find((w) => { const a = n(w.a), b = n(w.b), l = Math.hypot(b.x - a.x, b.y - a.y); return Math.abs((b.x - a.x) * (a.y - pt.y) - (a.x - pt.x) * (b.y - a.y)) / l < 1 && pt.x >= Math.min(a.x, b.x) - 1 && pt.x <= Math.max(a.x, b.x) + 1 && pt.y >= Math.min(a.y, b.y) - 1 && pt.y <= Math.max(a.y, b.y) + 1 })!
  }
  const open = (at: Pt, o: object) => { const w = wallNear(at), a = p.nodes.find((n) => n.id === w.a)!; p.openings.push({ id: uid(), wall: w.id, kind: 'door', pos: Math.hypot(at.x - a.x, at.y - a.y), w: 81, h: 203, sill: 0, ...o }) }
  open({ x: 571, y: 275 }, { hinge: true, swing: true })
  open({ x: 0, y: 372 }, { kind: 'door', w: 81 })
  open({ x: 235, y: 430 }, { kind: 'sliding', w: 180, h: 210 })
  open({ x: 510, y: 380 }, { kind: 'window', w: 100, h: 120, sill: 90 })
  open({ x: 741, y: 0 }, { kind: 'window', w: 150, h: 120, sill: 90 })
  let geo = solve(p)
  setRoom(p, geo.rooms.find((r) => r.label.x < 560)!, { name: 'Lounge', floor: 'oak' })
  setRoom(p, geo.rooms.find((r) => r.label.x > 560)!, { name: 'Bedroom', floor: 'carpet' })
  p.layouts[0].name = 'TV on the left'
  p.layouts[0].items = [
    fromPreset('Rug, 160 × 230', 180, 170, 90), fromPreset('TV unit', 21, 170, 270), fromPreset('TV, 55 inch', 18, 170, 270),
    fromPreset('Three-seater sofa', 285, 170, 90), fromPreset('Coffee table', 160, 170, 90), fromPreset('Armchair', 165, 48, 0, { x: 170, y: 47 }), fromPreset('Large plant', 45, 45),
    fromPreset('Round table, 4 seats', 445, 150), fromPreset('Dining chair', 445, 78, 0), fromPreset('Dining chair', 445, 222, 180), fromPreset('Dining chair', 517, 150, 90), fromPreset('Dining chair', 373, 150, 270),
    fromPreset('Floor lamp', 300, 30),
    fromPreset('Queen bed', 750, 232, 180), fromPreset('Bedside table', 649, 310, 180), fromPreset('Bedside table', 851, 310, 180), fromPreset('Table lamp', 851, 312), fromPreset('Wardrobe, 3 doors', 646, 30),
  ]
  const two = { id: uid(), name: 'Corner sofa', items: [
    fromPreset('Rug, 200 × 300', 170, 165), fromPreset('Corner sofa', 135, 105, 0, { flip: true }), fromPreset('Round coffee table', 200, 190),
    fromPreset('Round table, 4 seats', 445, 150), fromPreset('Dining chair', 445, 78, 0), fromPreset('Dining chair', 445, 222, 180), fromPreset('Large plant', 45, 270),
    ...p.layouts[0].items.filter((i) => i.x > 571).map((i) => ({ ...i, id: uid() })),
  ] }
  p.layouts.push(two)
  return p
}
export { nodeAt }

/* Plans are kept on this computer as you work. */
const KEY = 'kamer:plans', LAST = 'kamer:last'
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d } catch { return d } }
export function write(k: string, v: unknown): boolean { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }
export { read }
export const listPlans = () => Object.values(read<Record<string, Plan>>(KEY, {})).filter(isPlan).map((p) => { mend(p); return p }).sort((a, b) => b.updated - a.updated)
export function keepPlan(p: Plan): boolean { const all = read<Record<string, Plan>>(KEY, {}); all[p.id] = p; return write(KEY, all) && write(LAST, p.id) }
export function dropPlan(id: string) { const all = read<Record<string, Plan>>(KEY, {}); delete all[id]; write(KEY, all) }
export const lastPlan = () => listPlans().find((p) => p.id === read(LAST, '')) ?? null

/** Takes out walls that lost an end, and what hung on them: one of those stops anything else from being drawn. Changes the plan it's given. */
export function mend(p: Plan): number {
  let n = 0
  for (const s of [p, ...(p.others ?? [])]) {
    for (const l of s.layouts) l.items = lift(l.items)
    const ends = new Set(s.nodes.map((q) => q.id)), was = s.walls.length
    s.walls = s.walls.filter((w) => ends.has(w.a) && ends.has(w.b)); n += was - s.walls.length
    if (was !== s.walls.length) { const left = new Set(s.walls.map((w) => w.id)); s.openings = s.openings.filter((o) => left.has(o.wall)) }
  }
  return n
}
const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const text = (s: unknown): s is string => typeof s === 'string'
const isArea = (y: { id: string; name: string; pts: Pt[]; round?: number }) => text(y.id) && text(y.name) && Array.isArray(y.pts) && y.pts.length > 2 && y.pts.every((q) => num(q.x) && num(q.y)) && (y.round === undefined || num(y.round))
/** One floor's worth: walls, rooms and furniture. */
const isFloor = (p: Plan | Storey) => num(p.wallH)
    && Array.isArray(p.nodes) && p.nodes.every((n) => num(n.x) && num(n.y) && text(n.id))
    && Array.isArray(p.walls) && p.walls.every((w) => text(w.a) && text(w.b) && num(w.t) && (w.low === undefined || num(w.low)))
    && Array.isArray(p.openings) && p.openings.every((o) => num(o.pos) && num(o.w) && num(o.h) && num(o.sill)) && Array.isArray(p.rooms)
    && Array.isArray(p.layouts) && p.layouts.length > 0 && p.layouts.every((l) => Array.isArray(l.items) && l.items.every((i) => num(i.x) && num(i.y) && num(i.w) && num(i.d) && num(i.h) && num(i.z) && num(i.rot) && /^#[0-9a-f]{6}$/i.test(i.color)))
    && p.layouts.some((l) => l.id === p.active)
    && (!p.zones || (Array.isArray(p.zones) && p.zones.every(isArea)))
    && (!p.trace || (text(p.trace.img) && [p.trace.x, p.trace.y, p.trace.w, p.trace.h, p.trace.rot, p.trace.op].every(num)))
/** Is this really a plan? Checked before opening a file, so a damaged one can't break the app. */
export function isPlan(x: unknown): x is Plan {
  const p = x as Plan
  return !!p && p.v === 1 && (!p.yard || (Array.isArray(p.yard) && p.yard.every((y) => isArea(y) && (y.steps === undefined || (Array.isArray(y.steps) && y.steps.every(num))) && (y.high === undefined || num(y.high)) && (y.count === undefined || num(y.count))))) && (p.raise === undefined || num(p.raise)) && text(p.id) && text(p.name) && isFloor(p)
    && (!p.others || (Array.isArray(p.others) && !!p.floor && num(p.floor.level) && p.others.every((s) => text(s.id) && text(s.name) && num(s.level) && isFloor(s))))
}
