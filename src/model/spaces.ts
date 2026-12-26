import ClipperLib from '../vendor/clipper.js'
import type { Pt } from './types'
import { add, cross, dist, dot, sub, unit } from './geometry'
import type { RoomEdge, WallGeo } from './geometry'

const S = 1000, GROW = 0.4 // worked out in hundredths of a millimetre
const sum = (p: Pt[]) => p.reduce((s, a, k) => { const b = p[(k + 1) % p.length]; return s + a.x * b.y - b.x * a.y }, 0) / 2
/** Leaves out points that make no corner. */
function tidy(p: Pt[]): Pt[] {
  const a = p.filter((q, k) => dist(q, p[(k + 1) % p.length]) > 0.05)
  return a.filter((q, k) => { const u = unit(sub(q, a[(k - 1 + a.length) % a.length])), v = unit(sub(a[(k + 1) % a.length], q)); return Math.abs(u.x * v.y - u.y * v.x) > 0.0015 || u.x * v.x + u.y * v.y < 0 })
}
export interface Space { poly: Pt[]; edges: RoomEdge[] }

/**
 * The spaces that walls enclose, whether or not the walls are joined corner to corner: a hall between rooms that were
 * each drawn on their own has walls all round, but none of them its own.
 */
export function enclosed(walls: WallGeo[]): Space[] {
  if (walls.length < 4) return []
  let holes: Pt[][] = []
  try {
    const c = new ClipperLib.Clipper(), solid: { X: number; Y: number }[][] = [], fat: { X: number; Y: number }[][] = []
    for (const w of walls) { const q = w.quad.map((p) => ({ X: Math.round(p.x * S), Y: Math.round(p.y * S) })); if (!ClipperLib.Clipper.Orientation(q)) q.reverse(); c.AddPath(q, ClipperLib.PolyType.ptSubject, true) }
    c.Execute(ClipperLib.ClipType.ctUnion, solid, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero)
    // 4 mm fatter and back again: hairline gaps close, and every face ends up where it was
    const by = (from: { X: number; Y: number }[][], n: number) => { const o = new ClipperLib.ClipperOffset(4, 1), out: typeof from = []; o.AddPaths(from, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon); o.Execute(out, n * S); return out }
    fat.push(...by(by(solid, GROW), -GROW))
    holes = fat.filter((p) => !ClipperLib.Clipper.Orientation(p)).map((p) => p.map((q) => ({ x: q.X / S, y: q.Y / S })))
  } catch { return [] }
  const faces = walls.flatMap((w) => w.quad.map((a, k) => { const b = w.quad[(k + 1) % 4]; return { w, a, b, d: unit(sub(b, a)), l: dist(a, b) } })).filter((f) => f.l > 0.05)
  return holes.flatMap((h): Space[] => {
    if (Math.abs(sum(h)) < 4000) return []
    const poly = tidy(sum(h) > 0 ? h : [...h].reverse()); if (poly.length < 3) return []
    // which wall each side belongs to: a side may run along several
    type Run = { w: WallGeo; d: Pt; p: Pt; q: Pt }
    const runs: Run[] = poly.flatMap((p, k) => {
      const q = poly[(k + 1) % poly.length], L = dist(p, q), d = unit(sub(q, p)), on = faces.filter((f) => Math.abs(cross(f.d, d)) < 0.02 && Math.abs(cross(f.d, sub({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, f.a))) < 0.6).map((f) => { const s = dot(sub(f.a, p), d), e = dot(sub(f.b, p), d); return { w: f.w, lo: Math.max(0, Math.min(s, e)), hi: Math.min(L, Math.max(s, e)) } }).filter((f) => f.hi - f.lo > 0.2).sort((a, b) => b.hi - b.lo - a.hi + a.lo)
      const out: Run[] = [], left: [number, number][] = [[0, L]]
      for (const f of on) for (let n = left.length - 1; n >= 0; n--) { const [a, b] = left[n], lo = Math.max(a, f.lo), hi = Math.min(b, f.hi); if (hi - lo < 0.2) continue; left.splice(n, 1, ...([[a, lo], [hi, b]] as [number, number][]).filter(([x, y]) => y - x > 0.2)); out.push({ w: f.w, d, p: add(p, d, lo), q: add(p, d, hi) }) }
      return out.sort((a, b) => dot(sub(a.p, b.p), d))
    })
    const flat = (a: Run, b: Run) => Math.abs(cross(a.d, b.d)) < 0.004
    // several walls in one straight line are measured as one
    const sides: Run[][] = []; for (const r of runs) { const g = sides[sides.length - 1], z = g?.[g.length - 1]; if (z && flat(z, r) && Math.abs(cross(z.d, sub(r.p, z.p))) < 0.05) g.push(r); else sides.push([r]) }
    if (sides.length > 1) { const a = sides[0], z = sides[sides.length - 1]; if (flat(z[z.length - 1], a[0]) && Math.abs(cross(a[0].d, sub(z[0].p, a[0].p))) < 0.05) { sides.pop(); sides[0] = [...z, ...a] } }
    const edges = sides.flatMap((g) => {
      const own = new Map<string, Run[]>(); for (const r of g) own.set(r.w.wall.id, [...(own.get(r.w.wall.id) ?? []), r])
      const p = g[0].p, q = g[g.length - 1].q, full = dist(p, q), l = [...own].map(([wall, rs]) => ({ wall, rs, len: rs.reduce((s, r) => s + dist(r.p, r.q), 0) })).sort((x, y) => y.len - x.len)
      return l.map(({ wall, rs, len }, k): RoomEdge => { const r = rs[0]; return { wall, forward: dot(r.d, r.w.dir) > 0, curved: r.w.curved, p: k ? r.p : p, q: k ? rs[rs.length - 1].q : q, len: k ? 0 : full || len, at: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, run: r.d } })
    })
    return [{ poly, edges }]
  })
}
