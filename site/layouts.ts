import { addLoop, setRoom } from '../src/model/edit'
import { findIssues } from '../src/model/fit'
import { solve } from '../src/model/geometry'
import { emptyPlan, fromPreset, rect } from '../src/model/plans'
import type { Item, Plan, Pt } from '../src/model/types'

/** One lounge, the same furniture, and four ways to live in it. Every place is [x, y, turned], in cm and degrees, from the corner at the back. */
export const W = 560, D = 430
type At = [x: number, y: number, rot: number]
const THINGS = {
  rug: 'Rug, 160 × 230', couch: 'Three-seater sofa', armchair: 'Armchair', coffee: 'Coffee table', unit: 'TV unit', tv: 'TV, 55 inch', shelf: 'Bookshelf', lamp: 'Floor lamp', plant: 'Large plant', table: 'Round table, 4 seats', a: 'Dining chair', b: 'Dining chair', c: 'Dining chair', d: 'Dining chair',
} as const
export type Key = keyof typeof THINGS
const round = (x: number, y: number): Record<'table' | 'a' | 'b' | 'c' | 'd', At> => ({ table: [x, y, 0], a: [x, y - 74, 0], b: [x, y + 74, 180], c: [x + 74, y, 90], d: [x - 74, y, 270] })
export interface Layout { name: string; at: Record<Key, At> }
export const LAYOUTS: Layout[] = [
  { name: 'Movie night', at: { rug: [185, 205, 90], couch: [300, 205, 90], armchair: [185, 62, 0], coffee: [180, 205, 90], unit: [22, 205, 270], tv: [19, 205, 270], shelf: [500, 16, 0], lamp: [300, 50, 0], plant: [45, 45, 0], ...round(456, 270) } },
  { name: 'Sunday lunch', at: { rug: [300, 285, 0], couch: [140, 47, 0], armchair: [500, 150, 90], coffee: [140, 132, 0], unit: [22, 232, 270], tv: [19, 232, 270], shelf: [500, 16, 0], lamp: [420, 30, 0], plant: [284, 34, 0], ...round(300, 285) } },
  { name: 'Room to dance', at: { rug: [285, 225, 0], couch: [112, 47, 0], armchair: [268, 44, 0], coffee: [522, 190, 90], unit: [22, 205, 270], tv: [19, 205, 270], shelf: [500, 16, 0], lamp: [418, 30, 0], plant: [345, 34, 0], table: [492, 360, 0], a: [492, 288, 0], b: [420, 360, 270], c: [532, 92, 90], d: [348, 400, 180] } },
  { name: 'By the window', at: { rug: [300, 118, 90], couch: [300, 218, 180], armchair: [132, 112, 290], coffee: [300, 112, 0], unit: [22, 222, 270], tv: [19, 222, 270], shelf: [60, 16, 0], lamp: [432, 188, 0], plant: [150, 34, 0], ...round(450, 320) } },
]
export const KEYS = Object.keys(THINGS) as Key[]
/** These go along with the first one when you move it. */
export const WITH: Partial<Record<Key, Key[]>> = { unit: ['tv'], table: ['a', 'b', 'c', 'd'] }
export function plan(): Plan {
  const p = emptyPlan('Lounge'); p.wallH = 250; addLoop(p, rect(0, 0, W, D), 11); setRoom(p, solve(p).rooms[0], { name: 'Lounge', floor: 'oak', paint: '#f3efe6' })
  const wall = (at: Pt) => p.walls.find((w) => { const n = (id: string) => p.nodes.find((q) => q.id === id)!, a = n(w.a), b = n(w.b); return at.x >= Math.min(a.x, b.x) - 1 && at.x <= Math.max(a.x, b.x) + 1 && at.y >= Math.min(a.y, b.y) - 1 && at.y <= Math.max(a.y, b.y) + 1 })!
  const open = (at: Pt, o: object) => { const w = wall(at), a = p.nodes.find((n) => n.id === w.a)!; p.openings.push({ id: `o${p.openings.length}`, wall: w.id, kind: 'window', pos: Math.hypot(at.x - a.x, at.y - a.y), w: 190, h: 130, sill: 85, ...o } as Plan['openings'][number]) }
  open({ x: 300, y: 0 }, {}); open({ x: 0, y: 360 }, { kind: 'door', w: 81, h: 203, sill: 0, hinge: true }); return p
}
export const item = (k: Key, [x, y, rot]: At): Item => ({ ...fromPreset(THINGS[k], x, y, rot, k === 'plant' ? { w: 58, d: 58, h: 150 } : undefined), id: k, name: NAMES[k] })
export const NAMES: Record<Key, string> = { rug: 'Rug', couch: 'Couch', armchair: 'Armchair', coffee: 'Coffee table', unit: 'TV unit', tv: 'TV', shelf: 'Bookshelf', lamp: 'Lamp', plant: 'Plant', table: 'Table', a: 'Chair', b: 'Chair', c: 'Chair', d: 'Chair' }
export const issues = (items: Item[], geo = solve(plan())) => findIssues(items, geo)
