import { memo } from 'react'
import { areaOf, heart, outline, stepCount, stepsDown } from '../model/yard'
import { labelSpot } from '../model/labels'
import type { FloorLook, Item, Unit, Yard, Zone } from '../model/types'
import { add, dot, gapOf, inside, sub, unit } from '../model/geometry'
import type { Geo, OpeningGeo, RoomEdge } from '../model/geometry'
import { footprint, leaves, overlap } from '../model/fit'
import { picOf } from '../model/pics'
import { ELL, grips, mix, partsOf, ROUND } from '../model/parts'
import { isStairs, walkLine } from '../model/stairs'
import { fmt, fmtArea } from '../model/units'
import { hex, PLASTER, wallColour } from '../model/paint'
import { canHang, drapes, FABRICS, isCloth, track } from '../model/curtains'
import { finishId, finishOf, pieceOf } from '../model/floors'
import type { Finish } from '../model/floors'
import type { Look } from './look'

export const path = (p: { x: number; y: number }[]) => p.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(2)} ${q.y.toFixed(2)}`).join('') + 'Z'

/** Made of rods that show on the plan. */
const THIN = new Set(['arc', 'tripod', 'dlamp', 'pendants', 'chandelier', 'sconce', 'bunk', 'bunkw', 'loft'])
/** An item from above: its parts, lowest first. */
export const Shape = memo(function Shape({ i }: { i: Pick<Item, 'kind' | 'w' | 'd' | 'h' | 'color' | 'flip' | 'steps' | 'open' | 'rail' | 'wall'> & { rot?: number } }) {
  const parts = partsOf(i).sort((a, b) => a.z + a.h - (b.z + b.h))
  const way = isStairs(i.kind) ? walkLine(i).map((p) => ({ x: i.flip ? -p.x : p.x, y: p.y })) : null
  // handles first, so the front edge covers their backs and only the part that sticks out shows
  return <>{grips(i).map((g, k) => <rect key={'g' + k} data-grip x={g.x - g.w / 2} y={i.d / 2 - 3} width={g.w} height={5.4} rx={1.2} fill="#8d939b" stroke="#545a63" strokeWidth={0.7} />)}{parts.map((p, k) => {
    if (p.mark) return <text key={k} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(17, i.w * 0.28)} fontWeight={600} fill={p.c} transform={i.rot && i.rot > 90.5 && i.rot < 269.5 ? 'rotate(180)' : undefined} fontFamily="-apple-system, 'Segoe UI', Inter, system-ui, sans-serif">{p.mark}</text>
    const s = { fill: p.c, stroke: mix(p.c, '#000000', 0.38), strokeWidth: 0.9, fillOpacity: p.glass ? 0.45 : 1 }
    if (p.s === 'poly') return <path key={k} d={path(p.pts!)} {...s} />
    if (p.s === 'bar') return THIN.has(i.kind) ? <line key={k} x1={p.x} y1={p.y} x2={p.to!.x} y2={p.to!.y} stroke={p.c} strokeWidth={Math.max(2, p.r * 2)} strokeLinecap="round" /> : p.r > 2 && p.r < 5 ? <line key={k} x1={p.x} y1={p.y} x2={p.to!.x} y2={p.to!.y} stroke={p.c} strokeWidth={5} strokeLinecap="round" /> : null
    return p.s === 'box' ? <rect key={k} x={p.x - p.w / 2} y={p.y - p.d / 2} width={p.w} height={p.d} rx={Math.min(p.r, p.w / 2, p.d / 2)} {...s} />
      : <ellipse key={k} cx={p.x} cy={p.y} rx={p.w / 2} ry={p.d / 2} {...s} />
  })}{way && <Up way={way} />}</>
})
/** What's in a frame. */
export function Picture({ id, x = 0, y = 0, w, h }: { id: string; x?: number; y?: number; w: number; h: number }) {
  const p = picOf(id)
  return <svg x={x} y={y} width={w} height={h} viewBox={`0 0 ${p.w} ${p.h}`} preserveAspectRatio="xMidYMid slice"><rect width={p.w} height={p.h} fill={p.base} />{p.ink.map((q, k) => <path key={k} d={q.d} fill={q.fill ?? 'none'} stroke={q.line ?? 'none'} strokeWidth={q.w} strokeLinecap="round" strokeLinejoin="round" />)}</svg>
}
/** Something seen from the front, standing on the floor. */
export function Front({ i }: { i: Pick<Item, 'kind' | 'w' | 'd' | 'h' | 'color' | 'pic'> }) {
  const parts = partsOf(i).filter((p) => !p.mark && p.s !== 'poly').sort((a, b) => a.y + a.d / 2 - (b.y + b.d / 2)), top = Math.max(i.h, ...parts.map((p) => p.z + p.h))
  return <svg viewBox={`${-i.w / 2 - 3} ${-top - 3} ${i.w + 6} ${top + 6}`} className="h-full w-full" aria-hidden>{parts.map((p, k) => p.s === 'bar' ? <line key={k} x1={p.x} y1={-p.z} x2={p.to!.x} y2={-p.to!.z} stroke={p.c} strokeWidth={Math.max(1.4, p.r * 2)} strokeLinecap="round" /> : p.pic ? <Picture key={k} id={p.pic} x={p.x - p.w / 2} y={-p.z - p.h} w={p.w} h={p.h} /> : <rect key={k} x={p.x - p.w / 2} y={-p.z - p.h} width={p.w} height={p.h} rx={Math.min(p.r, p.w / 2, p.h / 2)} fill={p.c} stroke={mix(p.c, '#000000', 0.35)} strokeWidth={0.9} />)}</svg>
}
/** The ground outside, under everything else. */
export const Yards = memo(function Yards({ list, k, picked, at = 'y', drop = 0 }: { list: Yard[]; k: number; picked?: string; at?: string; drop?: number }) {
  const all = list.map((y) => ({ y, f: finishOf(y), o: outline(y) })), plain = (f: Finish) => k < 0.16 && f.size < 100
  return <>
    <defs>{[...new Map(all.filter(({ f }) => !plain(f)).map(({ f }) => [finishId(f), f])).values()].map((f) => <FloorPattern key={finishId(f)} f={f} at={at} />)}</defs>
    {all.map(({ y, f, o }) => <path key={y.id + finishId(f)} data-yard={y.id} d={path(o)} fill={plain(f) ? pieceOf(f).base : `url(#${at}${finishId(f)})`} stroke={y.kerb ?? 'none'} strokeWidth={y.kerb ? 10 : 0} strokeLinejoin="round" style={{ cursor: picked === y.id ? 'move' : undefined }} />)}
    {all.filter(({ y }) => y.raised).map(({ y, f, o }) => { const st = stepsDown(y, drop), c = pieceOf(f).base; return <g key={'s' + y.id} pointerEvents="none"><path d={path(o)} fill="none" stroke={mix(c, '#000000', 0.5)} strokeWidth={5} strokeLinejoin="round" />{st.map((s, n) => <path key={n} d={path(s.poly)} fill={mix(c, '#000000', 0.06 + (n % stepCount(y, drop)) * 0.08)} stroke={mix(c, '#000000', 0.5)} strokeWidth={1.6} />)}{(y.steps ?? []).filter((e) => e < y.pts.length && st.length).map((e) => { const n = stepCount(y, drop), i = (y.steps ?? []).filter((q) => q < y.pts.length).indexOf(e) * n, a = st[i].poly, z = st[i + n - 1].poly, from = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }, to = { x: (z[2].x + z[3].x) / 2, y: (z[2].y + z[3].y) / 2 }, u = unit(sub(to, from)), v = { x: -u.y, y: u.x }, s = add(from, u, -14), t = add(to, u, -5), L = add(add(t, u, -9), v, 6), R = add(add(t, u, -9), v, -6); return <path key={e} d={`M${s.x} ${s.y}L${t.x} ${t.y}M${L.x} ${L.y}L${t.x} ${t.y}L${R.x} ${R.y}`} fill="none" stroke="#23262c" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /> })}</g> })}
  </>
})
/** An arrow along the stairs, pointing up them. */
function Up({ way }: { way: { x: number; y: number }[] }) {
  const a = way[way.length - 1], u = unit(sub(a, way[way.length - 2])), v = { x: -u.y, y: u.x }, L = add(add(a, u, -14), v, 9), R = add(add(a, u, -14), v, -9)
  return <g fill="none" stroke="#23262c" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d={`M${way.map((p) => `${p.x} ${p.y}`).join('L')}`} /><path d={`M${L.x} ${L.y}L${a.x} ${a.y}L${R.x} ${R.y}`} /><circle cx={way[0].x} cy={way[0].y} r={4} fill="#23262c" /></g>
}
const odd = (i: Item) => ELL.has(i.kind) || ROUND.has(i.kind) || isStairs(i.kind)
export const ItemShape = memo(function ItemShape({ i, bad, look }: { i: Item; bad?: boolean; look: Look }) {
  return (
    <g data-item={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`} opacity={i.z >= 130 && i.kind !== 'art' ? 0.6 : i.kind === 'tree' ? 0.82 : 1}>
      <Shape i={i} />
      {/* thin things, still easy to get hold of */}
      {i.kind === 'art' && <rect x={-i.w / 2} y={-i.d / 2} width={i.w} height={16} fill="transparent" />}
      {/* only where it really is: the open corner of an L belongs to whatever stands in it */}
      {odd(i) && footprint({ ...i, x: 0, y: 0, rot: 0 }).map((f, n) => <path key={n} d={path(f)} fill="transparent" />)}
      <rect pointerEvents={odd(i) ? 'none' : undefined} x={-i.w / 2} y={-i.d / 2} width={i.w} height={i.d} fill={bad ? look.bad : 'transparent'} fillOpacity={bad ? 0.24 : 0} stroke={bad ? look.bad : 'none'} strokeWidth={2} strokeDasharray={i.z >= 130 && i.kind !== 'art' ? '6 4' : undefined} rx={2} vectorEffect="non-scaling-stroke" />
    </g>
  )
})

function Opening({ g, look, floor }: { g: OpeningGeo; look: Look; floor: string }) {
  const { o, w } = g, along = (s: number, v: number) => add(add(g.c, w.dir, s), w.out, v), h = o.w / 2
  const gap = path(gapOf(g, o.w)), curve = (p: { x: number; y: number }[]) => 'M' + p.map((q) => `${q.x.toFixed(2)} ${q.y.toFixed(2)}`).join('L')
  const line = { stroke: look.wall, strokeWidth: 1.6, fill: 'none', vectorEffect: 'non-scaling-stroke' as const }
  const L = (a: { x: number; y: number }, b: { x: number; y: number }, p = {}) => <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...line} {...p} />
  const mid = (g.near + g.far) / 2
  const cu = o.curtain && canHang(o) ? o.curtain : null, hung = cu ? track(g, cu) : null, cloth = hex(cu?.color, FABRICS[0])
  return (
    <g data-opening={o.id}>
      {cu && hung && (isCloth(cu) ? drapes(hung, cu.open) : [hung]).map((l, k) => <g key={k} opacity={cu.style === 'sheer' ? 0.7 : 1}><path d={curve(l)} fill="none" stroke={mix(cloth, '#000000', 0.45)} strokeWidth={isCloth(cu) ? 3.4 : 5.4} strokeLinejoin="round" /><path d={curve(l)} fill="none" stroke={cloth} strokeWidth={isCloth(cu) ? 2 : 4} strokeLinejoin="round" /></g>)}
      <path d={gap} fill={o.kind === 'window' ? look.bg : floor} />
      {o.kind === 'window' && g.band && <><path d={curve(g.band.inner)} {...line} /><path d={curve(g.band.outer)} {...line} /><path d={curve(g.band.inner.map((p, k) => ({ x: (p.x + g.band!.outer[k].x) / 2, y: (p.y + g.band!.outer[k].y) / 2 })))} {...line} stroke={look.glass} strokeWidth={3} /></>}
      {o.kind === 'window' && !g.band && <>{L(along(-h, g.near), along(h, g.near))}{L(along(-h, g.far), along(h, g.far))}{L(along(-h, mid), along(h, mid), { stroke: look.glass, strokeWidth: 3 })}</>}
      {o.kind === 'sliding' && <>{L(along(-h, mid - 1.6), along(h * 0.08, mid - 1.6), { stroke: look.glass, strokeWidth: 3 })}{L(along(-h * 0.08, mid + 1.6), along(h, mid + 1.6), { stroke: look.glass, strokeWidth: 3 })}</>}
      {o.kind === 'arch' && <>{L(along(-h, g.near), along(h, g.near), { strokeDasharray: '4 4', strokeWidth: 1 })}{L(along(-h, g.far), along(h, g.far), { strokeDasharray: '4 4', strokeWidth: 1 })}</>}
      {leaves(g).map((l, k) => {
        const turn = (l.closed.x - l.hinge.x) * (l.open.y - l.hinge.y) - (l.closed.y - l.hinge.y) * (l.open.x - l.hinge.x) > 0 ? 1 : 0
        return <g key={k}>
          <path d={`M${l.hinge.x} ${l.hinge.y}L${l.closed.x} ${l.closed.y}A${l.r} ${l.r} 0 0 ${turn} ${l.open.x} ${l.open.y}Z`} fill="#30343b" fillOpacity={0.06} />
          <path d={`M${l.closed.x} ${l.closed.y}A${l.r} ${l.r} 0 0 ${turn} ${l.open.x} ${l.open.y}`} {...line} stroke="#5b5148" strokeWidth={1} strokeDasharray="3 3" />
          {L(l.hinge, l.open, { stroke: hex(o.color, '#5b4030'), strokeWidth: 3.5 })}
        </g>
      })}
      <path d={gap} fill="transparent" stroke="transparent" strokeWidth={8} vectorEffect="non-scaling-stroke" />
    </g>
  )
}

/** A size, on a piece of tape measure. */
export function Tape({ x, y, text, k, look, angle = 0, bad, ...rest }: { x: number; y: number; text: string; k: number; look: Look; angle?: number; bad?: boolean } & React.SVGProps<SVGGElement>) {
  const w = text.length * 6.5 + 12
  let a = ((angle % 180) + 180) % 180
  if (a > 90) a -= 180
  if (a === 90) a = -90
  return (
    <g transform={`translate(${x} ${y}) rotate(${a}) scale(${1 / k})`} {...rest}>
      <rect x={-w / 2} y={-9} width={w} height={18} rx={3} fill={bad ? look.bad : look.tape} />
      <text textAnchor="middle" y={4} fontSize={11.5} fontWeight={600} fill={bad ? '#ffffff' : look.tapeInk} fontFamily="-apple-system, 'Segoe UI', Inter, system-ui, sans-serif" style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</text>
    </g>
  )
}

/** One material, ready to fill a shape with url(#id). at: where it's used. Two patterns on a page may never share a name, or hiding one takes the other's floor away. */
export const FloorPattern = memo(function FloorPattern({ f, at }: { f: Finish; at: string }) {
  const p = pieceOf(f)
  return (
    <pattern id={at + finishId(f)} width={p.w} height={p.h} patternUnits="userSpaceOnUse" patternTransform={f.turn ? `rotate(${f.turn})` : undefined}>
      <rect width={p.w} height={p.h} fill={p.base} />
      {p.ink.map((q, k) => <path key={k} d={q.d} fill={q.fill ?? 'none'} stroke={q.line} strokeWidth={q.w} />)}
    </pattern>
  )
}, (a, b) => a.at === b.at && finishId(a.f) === finishId(b.f))
export const Rooms = memo(function Rooms({ geo, k, at = 'r' }: { geo: Geo; k: number; at?: string }) {
  const all = geo.rooms.map((r) => ({ r, f: finishOf(r.look) })), plain = (f: Finish) => k < 0.3 && f.size < 100 // too small to see, and slow to draw
  return <>
    <defs>{[...new Map(all.filter(({ f }) => !plain(f)).map(({ f }) => [finishId(f), f])).values()].map((f) => <FloorPattern key={finishId(f)} f={f} at={at} />)}</defs>
    {all.map(({ r, f }) => <path key={r.key + (plain(f) ? '' : finishId(f))} data-room={r.key} d={path(r.poly)} fill={plain(f) ? pieceOf(f).base : `url(#${at}${finishId(f)})`} />)}
  </>
})
export const Walls = memo(function Walls({ geo, look }: { geo: Geo; look: Look }) {
  return <>
    {/* an edge the other way round from the walls' own colour, so they stand out on any floor, light or dark */}
    <g pointerEvents="none" data-edges>{[...geo.byId.values()].map((w) => <path key={w.wall.id} d={path(w.quad)} fill="none" stroke={look.wallEdge} strokeWidth={4.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}</g>
    {[...geo.byId.values()].map((w) => <g key={w.wall.id} data-wall={w.wall.id}><path d={path(w.quad)} fill={w.wall.low ? look.soft : look.wall} stroke={w.wall.low ? look.soft : look.wall} strokeWidth={0.6} /><path d={path(w.quad)} fill="transparent" stroke="transparent" strokeWidth={9} vectorEffect="non-scaling-stroke" /></g>)}
    {/* a stripe of paint along each coloured wall */}
    {geo.walls.flatMap((w, n) => ([-1, 1] as const).map((s) => {
      const side = (w.side * s) as 1 | -1, p = wallColour(geo, {}, w, side); if (!p.room || p.c === PLASTER) return null
      const d = (q: { x: number; y: number }) => add(q, w.out, s * -2), [a, b] = s < 0 ? [w.quad[0], w.quad[1]] : [w.quad[3], w.quad[2]]
      return <line key={`${n}${s}`} x1={d(a).x} y1={d(a).y} x2={d(b).x} y2={d(b).y} stroke={p.c} strokeWidth={4} pointerEvents="none" />
    }))}
    {geo.openings.map((g) => {
      const r = geo.rooms.find((q) => q.edges.some((e) => e.wall === g.w.wall.id))
      return <Opening key={g.o.id} g={g} look={look} floor={r ? pieceOf(finishOf(r.look)).base : look.bg} />
    })}
  </>
})

/** Where a wall's size goes: outside the room when there's space there, inside when another room is on the other side. */
export function sizeSpot(geo: Geo, e: RoomEdge, k: number) {
  const w = geo.walls.find((g) => g.wall.id === e.wall && (!e.curved || dot(g.dir, e.run) ** 2 > 0.99)) ?? geo.byId.get(e.wall)!, d = e.run, inward = { x: -d.y, y: d.x }
  const mid = e.at, outside = !w.between && dot(w.out, inward) < 0
  return { ...add(mid, inward, outside ? -(w.wall.t + 15 / k) : 14 / k), angle: (Math.atan2(d.y, d.x) * 180) / Math.PI }
}
export const Sizes = memo(function Sizes({ geo, k, look, unit: u, skip }: { geo: Geo; k: number; look: Look; unit: Unit; skip?: string[] }) {
  return <>{[...geo.byId.values()].filter((w) => w.wall.low && !w.curved && w.len * k > 60 && !skip?.includes(w.wall.id)).map((w) => <Tape key={w.wall.id} {...add(add(w.a, w.dir, w.len / 2), w.out, w.wall.t + 14 / k)} angle={(Math.atan2(w.dir.y, w.dir.x) * 180) / Math.PI} text={fmt(w.len, u)} k={k} look={look} data-size={w.wall.id} style={{ cursor: 'pointer' }} />)}{geo.rooms.flatMap((r) => r.edges.filter((e) => e.len * k > 46 && !skip?.includes(e.wall)).map((e, n) => <Tape key={r.key + e.wall + n} {...sizeSpot(geo, e, k)} text={fmt(e.len, u)} k={k} look={look} data-size={e.wall} style={{ cursor: 'pointer' }} />))}</>
})
/** A room's name, on a small card: beside the house where the room has an outside wall, in a corner of the room where it hasn't. faint: there's no clear spot for it, so it lets the furniture through. */
export interface Tag { key: string; zone?: boolean; yard?: boolean; name: string; area: number; at: { x: number; y: number }; out?: boolean; short?: boolean; faint?: boolean }
export const tagSize = (name: string, short = false) => name.length * 7.3 + (short ? 20 : 72)
const TAG = 24
export const Names = memo(function Names({ tags, k, look, unit: u, picked, still }: { still?: boolean; tags: Tag[]; k: number; look: Look; unit: Unit; picked?: string }) {
  return <>{tags.filter((r) => Math.sqrt(r.area) * k > (r.out ? 45 : 70)).map((r) => {
    const on = picked === r.key, w = tagSize(r.name, r.short)
    return (
      <g key={r.key} {...(r.yard ? { 'data-yard': r.key, 'data-tag': 1 } : r.zone ? { 'data-zone': r.key, 'data-tag': 1 } : { 'data-name': r.key })} data-out={r.out || undefined} transform={`translate(${r.at.x} ${r.at.y}) scale(${1 / k})`} className="name" style={{ cursor: 'pointer' }} pointerEvents={(r.faint && !on) || (still && r.yard) ? 'none' : undefined} opacity={r.faint && !on ? 0.5 : 1}>
        <rect x={-w / 2} y={-TAG / 2} width={w} height={TAG} rx={8} fill={on ? look.tape : '#ffffff'} fillOpacity={on ? 1 : 0.86} />
        <text textAnchor={r.short ? 'middle' : 'start'} x={r.short ? 0 : -w / 2 + 10} y={4.5} fontSize={12.5} fontWeight={600} fill="#23262c" fontFamily="-apple-system, 'Segoe UI', Inter, system-ui, sans-serif">{r.name}</text>
        {!r.short && <text textAnchor="end" x={w / 2 - 9} y={4.5} fontSize={11} fill="#4a4f58" fontFamily="-apple-system, 'Segoe UI', Inter, system-ui, sans-serif">{fmtArea(r.area, u)}</text>}
      </g>
    )
  })}</>
})
type P2 = { x: number; y: number }
/** The names to show, each clear of the furniture and of each other. */
export function tagsOf(geo: Geo, zones: Zone[], items: Item[], k: number, beside = true, dims = true, yards: Yard[] = []): Tag[] {
  const stuff = items.filter((i) => i.h > 3 && i.z < 200).flatMap(footprint), taken: P2[][] = [], h = TAG / k
  const box = (c: P2, w: number, g = 0): P2[] => [{ x: c.x - w / 2 - g, y: c.y - h / 2 - g }, { x: c.x + w / 2 + g, y: c.y - h / 2 - g }, { x: c.x + w / 2 + g, y: c.y + h / 2 + g }, { x: c.x - w / 2 - g, y: c.y + h / 2 + g }]
  const swings = geo.openings.flatMap(leaves).map((l) => [l.hinge, l.closed, l.open])
  if (dims) for (const r of geo.rooms) for (const e of r.edges) if (e.len * k > 46) { const c = sizeSpot(geo, e, k), d = e.run, n = { x: -d.y, y: d.x }, a = 30 / k, b = 11 / k; stuff.push([add(add(c, d, -a), n, -b), add(add(c, d, a), n, -b), add(add(c, d, a), n, b), add(add(c, d, -a), n, b)]) }
  /** Tucked into the top left corner, or as near to it as there's space. */
  const within = (poly: P2[], name: string): Omit<Tag, 'key' | 'name' | 'area'> => {
    const x0 = Math.min(...poly.map((p) => p.x)), x1 = Math.max(...poly.map((p) => p.x)), y0 = Math.min(...poly.map((p) => p.y))
    for (const short of (x1 - x0) * k < tagSize(name) + 24 ? [true] : [false, true]) {
      const w = tagSize(name, short) / k, home = { x: x0 + w / 2 + 8 / k, y: y0 + (dims ? 40 : 20) / k }, at = labelSpot(poly, home, w + 6 / k, h + 6 / k, [...stuff, ...swings, ...taken]); if (at) { taken.push(box(at, w)); return { at, short } }
    }
    const w = tagSize(name, true) / k; return { at: { x: x0 + w / 2 + 8 / k, y: y0 + 40 / k }, short: true, faint: true }
  }
  /** Beside the house, in line with the room. Above or below it first, since names run sideways. */
  const outside = (r: Geo['rooms'][number], name: string) => {
    const w = tagSize(name) / k, all: { at: P2; cost: number }[] = []
    for (const e of r.edges) {
      if (e.curved) continue
      const g = geo.walls.find((q) => q.wall.id === e.wall); if (!g || g.between) continue
      const out = { x: e.run.y, y: -e.run.x }; if (dot(g.out, out) < 0) continue
      const ext = (Math.abs(out.x) * w + Math.abs(out.y) * h) / 2, far = g.wall.t + (dims ? 32 : 10) / k + ext, flat = Math.abs(out.y) > 0.7, room = Math.max(0, (e.len - (flat ? w : h)) / 2)
      // a second row when the names next door are in the way
      for (const row of flat ? [0, 1] : [0]) for (const f of [0, -0.5, 0.5, -1, 1]) all.push({ at: add(add(e.at, out, far + (row * (TAG + 5)) / k), e.run, f * room), cost: row * 90 + (flat ? 0 : 300) + (e.len * k < 34 ? 400 : 0) + (flat && e.len < w ? 40 : 0) + Math.abs(f) * 60 - Math.min(100, (e.len * k) / 10) - (out.y < -0.7 ? 20 : 0) })
    }
    for (const { at } of all.sort((a, b) => a.cost - b.cost)) {
      const b = box(at, w, 4 / k)
      if (geo.rooms.some((q) => [at, ...b, { x: at.x, y: b[0].y }, { x: at.x, y: b[2].y }].some((p) => inside(p, q.poly)) || q.poly.some((p) => inside(p, b))) || geo.walls.some((q) => overlap(q.quad, b) > 0.2) || [...stuff, ...swings, ...taken].some((q) => overlap(q, b) > 0.2)) continue
      taken.push(b); return at
    }
    return null
  }
  const mine: Tag[] = zones.map((z) => { const o = outline(z); return { key: z.id, zone: true, name: z.name, area: areaOf(o), ...within(o, z.name) } })
  // an open room without a name, but with named areas in it, needs no name
  const all = [...geo.rooms.filter((r) => r.name || !zones.some((z) => inside(heart(outline(z)), r.poly))).map((r): Tag => { const name = r.name || 'Room', at = beside ? outside(r, name) : null; return { key: r.key, name, area: r.area, ...(at ? { at, out: true } : within(r.poly, name)) } }), ...mine]
  // the ground outside: just its name, clear of the house and of whatever lies on top of it, or nowhere
  const house = [...geo.rooms.map((r) => r.poly), ...geo.walls.map((w) => w.quad)], shapes = yards.map(outline)
  yards.forEach((y, n) => {
    const o = shapes[n], w = tagSize(y.name, true) / k, xs = o.map((p) => p.x), ys = o.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(...xs) - x0, high = Math.max(...ys) - y0
    if (Math.min(wide, high) * k < TAG || Math.max(wide, high) * k < 70 || !y.name) return
    // a lawn is named in its corner, a driveway in the middle
    const big = wide * k > 420 && high * k > 260, c0 = heart(o), up = { x: c0.x, y: c0.y - 48 / k }, mid = high * k > 170 && inside(up, o) ? up : c0 /* clear of the sizes, once it's chosen */, off = [...house, ...taken, ...stuff], free = (c: P2) => { const b = box(c, w, 4 / k); return inside(c, o) && !off.some((q) => overlap(q, b) > 0.2) && !shapes.slice(n + 1).some((q) => inside(c, q)) }, at = labelSpot(o, big ? { x: x0 + w / 2 + 14 / k, y: y0 + 26 / k } : mid, w + 6 / k, h + 6 / k, [...house, ...shapes.slice(n + 1), ...stuff, ...swings, ...taken])
      // too narrow for its name, like most driveways: across the middle, over the edges
      ?? (big ? undefined : [mid, c0, { x: c0.x, y: c0.y + 48 / k }].find(free))
    if (at) { taken.push(box(at, w, 4 / k)); all.push({ key: y.id, yard: true, name: y.name, area: Infinity, at, short: true }) }
  })
  return all
}
/** Named parts of an open room: a floor of their own if they have one, and a dotted edge. */
export const Zones = memo(function Zones({ list, k, look, picked, at = 'z' }: { list: Zone[]; k: number; look: Look; picked?: string; at?: string }) {
  const all = list.map((z) => ({ z, o: outline(z), f: z.floor ? finishOf(z as FloorLook) : null })), plain = (f: Finish) => k < 0.3 && f.size < 100
  return <><defs>{[...new Map(all.flatMap(({ f }) => (f && !plain(f) ? [[finishId(f), f] as const] : []))).values()].map((f) => <FloorPattern key={finishId(f)} f={f} at={at} />)}</defs>
    {all.map(({ z, o, f }) => <path key={z.id + (f ? finishId(f) : '')} data-zone={z.id} d={path(o)} fill={f ? (plain(f) ? pieceOf(f).base : `url(#${at}${finishId(f)})`) : look.tape} fillOpacity={f ? 1 : 0.05} stroke="#23262c" strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="7 6" vectorEffect="non-scaling-stroke" style={{ cursor: picked === z.id ? 'move' : undefined }} />)}
  </>
})
