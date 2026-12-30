import type { Curtain, Opening, Pt } from './types'
import { add, dist, dot, inside, perp, sub, unit } from './geometry'
import type { OpeningGeo } from './geometry'

export const CURTAINS: { style: Curtain['style']; name: string }[] = [{ style: 'curtain', name: 'Curtains' }, { style: 'sheer', name: 'Sheer curtains' }, { style: 'blind', name: 'Roller blind' }, { style: 'slats', name: 'Venetian blind' }]
export const FABRICS = ['#e9e2d4', '#f4f2ec', '#c9b8a8', '#a89f94', '#6f7479', '#33475b', '#5c7a6a', '#8fa38a', '#b5654a', '#d3a73f', '#7d6480', '#33373c']
export const isCloth = (c: Curtain) => c.style === 'curtain' || c.style === 'sheer'
export const canHang = (o: Pick<Opening, 'kind'>) => o.kind === 'window' || o.kind === 'sliding'

/** Follows a line, giving the point some way along it, and which way is across. */
export function along(line: Pt[]) {
  const at = [0]; for (let k = 1; k < line.length; k++) at.push(at[k - 1] + dist(line[k - 1], line[k]))
  const total = at[at.length - 1]
  return { total, on: (s: number): { p: Pt; n: Pt } => { let k = 1; while (k < line.length - 1 && at[k] < s) k++; const d = unit(sub(line[k], line[k - 1])); return { p: add(line[k - 1], d, s - at[k - 1]), n: perp(d) } } }
}
/** A piece of cloth hanging in folds, seen from above, between two points along a line. */
export function folds(line: Pt[], from: number, to: number, fold: number, deep = 2.8): Pt[] {
  const a = along(line), n = Math.max(6, Math.ceil(Math.abs(to - from) / (fold / 6)))
  return Array.from({ length: n + 1 }, (_, k) => { const s = from + ((to - from) * k) / n, q = a.on(s); return add(q.p, q.n, Math.sin((Math.abs(s - from) / fold) * Math.PI * 2) * deep) })
}
/** A line given some thickness. */
export function ribbon(line: Pt[], half: number): Pt[] {
  const side = (h: number) => line.map((p, k) => add(p, perp(unit(sub(line[Math.min(k + 1, line.length - 1)], line[Math.max(k - 1, 0)]))), h))
  return [...side(half), ...side(-half).reverse()]
}
/** Which face of the wall a curtain hangs on, and which way is into the room from there. */
export const hangSide = (g: OpeningGeo) => ({ at: g.turned ? g.far : g.near, inward: g.turned ? g.w.out : { x: -g.w.out.x, y: -g.w.out.y } })
/** Where a window's curtain hangs: just inside the room, a little wider than the window for cloth. */
export function track(g: OpeningGeo, c: Curtain): Pt[] {
  const { at, inward } = hangSide(g), base = (g.turned ? g.band?.outer : g.band?.inner) ?? [add(g.c, g.w.dir, -g.o.w / 2), add(g.c, g.w.dir, g.o.w / 2)].map((p) => add(p, g.w.out, at)), more = isCloth(c) ? 14 : 2
  const line = base.map((p) => add(p, inward, isCloth(c) ? 8 : 4)), a = unit(sub(line[0], line[1])), b = unit(sub(line[line.length - 1], line[line.length - 2]))
  return [add(line[0], a, more), ...line.slice(1, -1), add(line[line.length - 1], b, more)]
}
/** The two halves of a pair of curtains, drawn back as far as they're open. */
export function drapes(line: Pt[], open: number): Pt[][] {
  const { total } = along(line), half = total / 2, wide = half * (1 - 0.8 * Math.max(0, Math.min(1, open))), fold = 5 + 7 * (wide / half)
  return [folds(line, 0, wide, fold), folds(line, total, total - wide, fold)]
}

/** What stands near a window: from which height to which, and the floor it covers. */
export interface Block { z: number; top: number; feet: Pt[][] }
/**
 * A piece of curtain that makes way for furniture. Behind something it's pressed flat into the space there is; with no
 * space it stops above it. face: a spot on the wall, inward: into the room.
 */
export function hangPast(line: Pt[], half: number, z0: number, z1: number, face: Pt, inward: Pt, blocks: Block[]): { line: Pt[]; z0: number; z1: number }[] {
  const all = blocks.filter((b) => b.z < z1 && b.top > z0); if (!all.length) return [{ line, z0, z1 }]
  const fine = line.flatMap((p, k) => { if (!k) return [p]; const a = line[k - 1], n = Math.max(1, Math.ceil(dist(a, p) / 3)); return Array.from({ length: n }, (_, j) => ({ x: a.x + ((p.x - a.x) * (j + 1)) / n, y: a.y + ((p.y - a.y) * (j + 1)) / n })) })
  const depth = (p: Pt) => dot(sub(p, face), inward), deep = Math.max(...fine.map(depth)) + half + 0.6
  const spots = fine.map((p) => {
    const v = depth(p), on = add(p, inward, -v); let gap = Infinity, top = 0
    for (const b of all) for (let s = 0.25; s < Math.min(deep, gap); s += 0.5) { const q = add(on, inward, s); if (b.feet.some((f) => inside(q, f))) { gap = Math.min(gap, s); top = Math.max(top, b.top); break } }
    return { p, on, v, gap, top }
  })
  const out: { line: Pt[]; z0: number; z1: number }[] = [], put = (l: Pt[], a: number, b: number) => { if (l.length > 1 && b - a > 0.3) out.push({ line: l, z0: a, z1: b }) }
  for (let k = 0; k < spots.length - 1; ) {
    const hit = (n: number) => { const l = [spots[n], spots[n + 1]].filter((s) => s.gap < Infinity); return l.length ? { gap: Math.min(...l.map((s) => s.gap)), top: Math.max(...l.map((s) => s.top)) } : null }
    const h = hit(k); let e = k + 1; while (e < spots.length - 1) { const o = hit(e); if (!!o !== !!h || (o && h && (o.top !== h.top || Math.abs(o.gap - h.gap) > 0.6))) break; e++ }
    const run = spots.slice(k, e + 1); k = e
    if (!h) { put(run.map((s) => s.p), z0, z1); continue }
    put(run.map((s) => s.p), Math.max(z0, h.top + 0.5), z1)
    const room = h.gap - half - 0.4; if (room > half) put(run.map((s) => add(s.on, inward, Math.min(s.v, room))), z0, Math.min(z1, h.top + 0.5))
  }
  return out
}
