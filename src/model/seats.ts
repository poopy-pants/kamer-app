import type { Item, Preset, Pt } from './types'
import { uid } from './types'
import { add, rotate } from './geometry'
import { footprint, overlap } from './fit'
import { CATALOG } from './catalog'

/** Tables that come with somewhere to sit: how many, and on what. */
const SETS: Record<string, [n: number, chair: string]> = {
  'Dining table, 4 seats': [4, 'Dining chair'], 'Dining table, 6 seats': [6, 'Dining chair'], 'Dining table, 8 seats': [8, 'Dining chair'], 'Dining table, 10 seats': [10, 'Dining chair'],
  'Round table, 4 seats': [4, 'Dining chair'], 'Round table, 6 seats': [6, 'Dining chair'], 'Oval dining table': [6, 'Dining chair'], 'Bistro table': [2, 'Dining chair'],
  'Patio table': [6, 'Patio chair'], 'Round patio table': [4, 'Patio chair'], 'Bar table': [2, 'Bar stool'],
}
export const SEAT = new Set(['chair', 'office', 'stool'])
type Table = Pick<Item, 'kind' | 'name' | 'w' | 'd' | 'h' | 'tuck'>
type Seat = Pick<Item, 'kind' | 'name' | 'w' | 'd' | 'h' | 'color'>
export const seatsOf = (t: { name: string; custom?: boolean }) => (t.custom ? 0 : SETS[t.name]?.[0] ?? 0)
export const seatFor = (t: { name: string }): Seat => CATALOG.find((p) => p.name === (SETS[t.name]?.[1] ?? 'Dining chair'))!
/** A table to sit at, and not one for coffee, a hall or tools. */
export const isTable = (i: Table) => (i.kind === 'table' || i.kind === 'round' || i.kind === 'glass') && i.h >= 65 && Math.min(i.w, i.d) >= 55 && i.name !== 'Workbench'

const TUCK = 14
/** Pulled out as far as you'd need to sit down. */
export const OUT = -30
const across = (t: Table, c: Seat) => Math.max(1, Math.floor(t.w / (c.w + 4)))
const isRing = (t: Table) => t.kind === 'round' && Math.abs(t.w - t.d) < 8
/** The most chairs that go round it. */
export const mostSeats = (t: Table, c: Seat) => (isRing(t) ? Math.max(2, Math.floor(Math.PI / Math.asin(Math.min(1, (c.w + 3) / 2 / Math.max(c.w / 2 + 2, t.w / 2 - TUCK))))) : across(t, c) * 2 + (t.d >= c.w ? 2 : 0))
/** Where each chair goes, seen from the middle of the table, facing it. */
export function places(t: Table, c: Seat, want: number, limit = tuckMost(t, c, want)): (Pt & { rot: number })[] {
  const n = Math.max(0, Math.min(want, mostSeats(t, c))), tuck = Math.min(t.tuck ?? TUCK, limit), off = c.d / 2 - tuck
  if (isRing(t)) return Array.from({ length: n }, (_, k) => { const a = (k * 360) / n - 90, r = ((a * Math.PI) / 180); return { x: Math.cos(r) * (t.w / 2 + off), y: Math.sin(r) * (t.w / 2 + off), rot: (a + 90 + 360) % 360 } })
  // the long sides first, and the ends from six up or when the sides are full
  const per = across(t, c), ends = n >= 6 && t.d >= c.w ? 2 : Math.max(0, n - per * 2) || (n === 5 && t.d >= c.w ? 1 : 0), top = Math.ceil((n - ends) / 2), oval = t.kind === 'round'
  // pushed in deep, the ones along the sides move up to make space for the ones at the ends, and those stop where they'd meet
  const tight = ends > 0 && t.d / 2 - tuck < c.w / 2 + 1, natural = (m: number) => ((m - 1) / 2) * ((oval ? Math.max(0.78 * t.w, m * (c.w + 4)) : t.w) / m), reach = (m: number) => (tight ? Math.min(natural(m), Math.max(((m - 1) / 2) * (c.w + 2), t.w / 2 - tuck - c.w / 2 - 1)) : natural(m))
  const endOff = tight ? Math.max(off, c.d / 2 - t.w / 2 + reach(top) + c.w / 2 + 1) : off
  const row = (m: number, up: boolean) => Array.from({ length: m }, (_, k) => {
    const x = m > 1 ? ((k / (m - 1)) * 2 - 1) * reach(m) : 0, y = (oval ? (t.d / 2) * Math.sqrt(Math.max(0, 1 - (x / (t.w / 2)) ** 2)) : t.d / 2) + off
    return { x, y: up ? -y : y, rot: up ? 0 : 180 }
  })
  return [...row(top, true), ...row(n - ends - top, false), ...[270, 90].slice(0, ends).map((rot) => ({ x: (rot === 270 ? -1 : 1) * (t.w / 2 + endOff), y: 0, rot }))]
}
/** How far in these chairs go before they meet each other, or their backs meet the table. */
export function tuckMost(t: Table, c: Seat, n: number): number {
  const deep = c.kind === 'stool' ? c.d : c.d - 9
  const clear = (tuck: number) => { const l = places({ ...t, tuck }, c, n, tuck).map((p) => footprint({ ...c, ...p, id: '', z: 0 })[0]); return l.every((a, k) => l.slice(k + 1).every((b) => overlap(a, b) < 0.5)) }
  let most = TUCK; while (most + 1 <= deep && clear(most + 1)) most++
  return most
}
export const tuckOf = (t: Table, c: Seat, n: number) => Math.min(t.tuck ?? TUCK, tuckMost(t, c, n))
/** The chairs themselves, round a table that's standing somewhere, in one group with it. */
export const chairsAt = (t: Item, c: Seat, n: number, group: string): Item[] => places(t, c, n).map(({ x, y, rot }) => ({ id: uid(), kind: c.kind, name: c.name, w: c.w, d: c.d, h: c.h, color: c.color, z: t.z, group, ...add(t, rotate({ x, y }, t.rot)), rot: (rot + t.rot) % 360 }))
/** How much floor a table takes with its chairs round it. */
export function spread(t: Preset, c: Seat, n: number) { const l = places(t, c, n), on = (v: number) => v % 180 !== 0, fx = Math.max(t.w / 2, ...l.map((p) => Math.abs(p.x) + (on(p.rot) ? c.d : c.w) / 2)), fy = Math.max(t.d / 2, ...l.map((p) => Math.abs(p.y) + (on(p.rot) ? c.w : c.d) / 2)); return { w: fx * 2, d: fy * 2 } }
/** The table and chairs of a group, when that's what it is. */
export function tableSet(l: Item[]): { table: Item; chairs: Item[] } | null { const t = l.filter(isTable), chairs = l.filter((i) => SEAT.has(i.kind)); return t.length === 1 ? { table: t[0], chairs } : null }
