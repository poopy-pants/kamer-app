import { memo } from 'react'
import { areaOf, heart, outline, stepCount, stepsDown } from '../model/yard'
import { labelSpot } from '../model/labels'
import type { FloorLook, Item, Unit, Yard, Zone } from '../model/types'
import { angleOf, add, dot, gapOf, inside, sub, unit } from '../model/geometry'
import type { Geo, OpeningGeo, RoomEdge } from '../model/geometry'
import { footprint, leaves, overlap } from '../model/fit'
import { picOf } from '../model/pics'
import { ELL, grips, mix, partsOf, ROUND } from '../model/parts'
import { isStairs, walkLine } from '../model/stairs'
import { fmt, fmtArea } from '../model/units'
import { hex, PLASTER, wallColour } from '../model/paint'
import { facesOf } from '../model/joints'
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
  // the wall's outline stops at a doorway, and its two ends are marked, so you see where you can walk through
  const way = o.kind !== 'window', step = mix(floor, '#6b4a2e', 0.42), faces = g.band ? [g.band.inner, g.band.outer] : [[along(-h, g.near), along(h, g.near)], [along(-h, g.far), along(h, g.far)]]
  const cu = o.curtain && canHang(o) ? o.curtain : null, hung = cu ? track(g, cu) : null, cloth = hex(cu?.color, FABRICS[0])
  return (
    <g data-opening={o.id}>
      {cu && hung && (isCloth(cu) ? drapes(hung, cu.open) : [hung]).map((l, k) => <g key={k} opacity={cu.style === 'sheer' ? 0.7 : 1}><path d={curve(l)} fill="none" stroke={mix(cloth, '#000000', 0.45)} strokeWidth={isCloth(cu) ? 3.4 : 5.4} strokeLinejoin="round" /><path d={curve(l)} fill="none" stroke={cloth} strokeWidth={isCloth(cu) ? 2 : 4} strokeLinejoin="round" /></g>)}
      <path d={gap} fill={way ? step : look.bg} />
      {way && faces.map((f, n) => <path key={n} d={curve(f)} fill="none" stroke={step} strokeWidth={6} vectorEffect="non-scaling-stroke" />)}
      {way && [0, faces[0].length - 1].map((n) => <g key={n}>{([['#15181d', 5], [look.wall === '#e9ebef' ? '#ffffff' : look.wall, 1.5]] as const).map(([c, w2]) => <line key={c} x1={faces[0][n].x} y1={faces[0][n].y} x2={faces[1][n].x} y2={faces[1][n].y} stroke={c} strokeWidth={w2} strokeLinecap="square" vectorEffect="non-scaling-stroke" />)}</g>)}
      {o.kind === 'window' && g.band && <><path d={curve(g.band.inner)} {...line} /><path d={curve(g.band.outer)} {...line} /><path d={curve(g.band.inner.map((p, k) => ({ x: (p.x + g.band!.outer[k].x) / 2, y: (p.y + g.band!.outer[k].y) / 2 })))} {...line} stroke={look.glass} strokeWidth={3} /></>}
      {o.kind === 'window' && !g.band && <>{L(along(-h, g.near), along(h, g.near))}{L(along(-h, g.far), along(h, g.far))}{L(along(-h, mid), along(h, mid), { stroke: look.glass, strokeWidth: 3 })}</>}
      {o.kind === 'sliding' && <>{L(along(-h, mid - 1.6), along(h * 0.08, mid - 1.6), { stroke: look.glass, strokeWidth: 3 })}{L(along(-h * 0.08, mid + 1.6), along(h, mid + 1.6), { stroke: look.glass, strokeWidth: 3 })}</>}
      {o.kind === 'arch' && <>{L(along(-h, g.near), along(h, g.near), { strokeDasharray: '4 4', strokeWidth: 1 })}{L(along(-h, g.far), along(h, g.far), { strokeDasharray: '4 4', strokeWidth: 1 })}</>}
      {leaves(g).map((l, k) => {
        const turn = (l.closed.x - l.hinge.x) * (l.open.y - l.hinge.y) - (l.closed.y - l.hinge.y) * (l.open.x - l.hinge.x) > 0 ? 1 : 0
        return <g key={k}>
          <path d={`M${l.hinge.x} ${l.hinge.y}L${l.closed.x} ${l.closed.y}A${l.r} ${l.r} 0 0 ${turn} ${l.open.x} ${l.open.y}Z`} fill="#30343b" fillOpacity={0.12} />
          <path d={`M${l.closed.x} ${l.closed.y}A${l.r} ${l.r} 0 0 ${turn} ${l.open.x} ${l.open.y}`} {...line} stroke="#4a3b2c" strokeWidth={1.5} strokeDasharray="4 3" />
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
export const Sizes = memo(function Sizes({ geo, k, look, unit: u, skip, outer }: { geo: Geo; k: number; look: Look; unit: Unit; skip?: string[]; /** outside walls by their outside */ outer?: boolean }) {
  // a wall without a room has its size on the side it was measured
  const inRoom = new Set(geo.rooms.flatMap((r) => r.edges.map((e) => e.wall)))
  return <>{[...geo.byId.values()].filter((w) => !inRoom.has(w.wall.id) && !w.curved && w.len * k > 60 && !skip?.includes(w.wall.id)).map((w) => <Tape key={w.wall.id} {...add(add(w.a, w.dir, w.len / 2), w.out, -14 / k)} angle={(Math.atan2(w.dir.y, w.dir.x) * 180) / Math.PI} text={fmt(w.len, u)} k={k} look={look} data-size={w.wall.id} data-face="near" style={{ cursor: 'pointer' }} />)}{geo.rooms.flatMap((r) => r.edges.filter((e) => e.len * k > 46 && !skip?.includes(e.wall)).map((e, n) => {
    const w = geo.byId.get(e.wall)!, inward = { x: -e.run.y, y: e.run.x }, out = outer && !w.curved && !w.between ? facesOf(geo, e.wall).find((f) => dot(f.n, inward) < 0 && !f.room) : undefined, angle = angleOf(e.run)
    return <Tape key={r.key + e.wall + n} {...(out ? { ...add(out.at, out.n, 15 / k), angle } : sizeSpot(geo, e, k))} text={fmt(out?.len ?? e.len, u)} k={k} look={look} data-size={e.wall} data-face={dot(w.out, inward) > 0 !== !!out ? 'far' : 'near'} style={{ cursor: 'pointer' }} />
  }))}</>
})
/** A name written on the floor, in the middle of its room or as near to it as the furniture lets it. size: of the letters, on the screen. short: without the area. covered: there's no clear spot, so it only shows while the room is pointed at or chosen. */
export interface Tag { key: string; zone?: boolean; yard?: boolean; name: string; area: number; at: { x: number; y: number }; size: number; short?: boolean; covered?: boolean; /** the floor it's on, for letters that show up on it */ floor: string; /** nobody has named this room yet */ blank?: boolean }
const letters = (name: string, size: number) => name.length * size * 0.57 + 6, lines = (size: number, short?: boolean) => size * 1.25 + (short ? 0 : 15)
/** Its box on the plan, from corner to corner. */
export const tagBox = (t: Pick<Tag, 'name' | 'size' | 'short' | 'at'>, k: number) => { const w = Math.max(letters(t.name, t.size), t.short ? 0 : 50) / k / 2, h = lines(t.size, t.short) / k / 2; return { x0: t.at.x - w, x1: t.at.x + w, y0: t.at.y - h, y1: t.at.y + h } }
const bright = (c: string) => { const n = parseInt(c.slice(1, 7), 16); return (((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255 }
/** strong: the one that's pointed at or chosen. */
export const Names = memo(function Names({ tags, k, unit: u, strong }: { tags: Tag[]; k: number; unit: Unit; strong?: boolean }) {
  return <g pointerEvents="none" fontFamily="-apple-system, 'Segoe UI', Inter, system-ui, sans-serif" textAnchor="middle">{tags.map((t) => {
    const dark = bright(t.floor) < 0.45, ink = dark ? '#ffffff' : '#23262c', top = -lines(t.size, t.short) / 2
    return (
      <g key={t.key} {...(t.yard || t.zone ? { 'data-area': t.key } : { 'data-name': t.key })} data-covered={t.covered || undefined} transform={`translate(${t.at.x} ${t.at.y}) scale(${1 / k})`} fill={ink} stroke={t.floor} strokeOpacity={strong ? 0.95 : 0.6} strokeWidth={strong ? 5 : 3} strokeLinejoin="round" opacity={strong ? 1 : t.blank ? 0.6 : 0.78} style={{ paintOrder: 'stroke' }}>
        <text y={top + t.size * 0.98} fontSize={t.size} fontWeight={600} style={{ paintOrder: 'stroke' }}>{t.name}</text>
        {!t.short && <text y={top + t.size * 1.25 + 11} fontSize={11.5} fillOpacity={0.85} style={{ paintOrder: 'stroke' }}>{fmtArea(t.area, u)}</text>}
      </g>
    )
  })}</g>
})
type P2 = { x: number; y: number }
/** The names to show, each clear of the furniture, the sizes and each other where there's space. */
export function tagsOf(geo: Geo, zones: Zone[], items: Item[], k: number, dims = true, yards: Yard[] = []): Tag[] {
  const stuff = items.filter((i) => i.h > 3 && i.z < 200).flatMap(footprint), taken: P2[][] = [], swings = geo.openings.flatMap(leaves).map((l) => [l.hinge, l.closed, l.open])
  if (dims) for (const r of geo.rooms) for (const e of r.edges) if (e.len * k > 46) { const c = sizeSpot(geo, e, k), d = e.run, n = { x: -d.y, y: d.x }, a = 30 / k, b = 11 / k; stuff.push([add(add(c, d, -a), n, -b), add(add(c, d, a), n, -b), add(add(c, d, a), n, b), add(add(c, d, -a), n, b)]) }
  /** The biggest letters that fit, the area only when there's space for it too. */
  const put = (poly: P2[], name: string, home: P2, steps: [number, boolean][], off: P2[][] = []): Pick<Tag, 'at' | 'size' | 'short' | 'covered'> | null => {
    for (const [size, short] of steps) {
      const q = tagBox({ name, size, short, at: home }, k), w = q.x1 - q.x0, h = q.y1 - q.y0, at = labelSpot(poly, home, w + 6 / k, h + 6 / k, [...off, ...stuff, ...swings, ...taken])
      if (at) { taken.push([{ x: at.x - w / 2, y: at.y - h / 2 }, { x: at.x + w / 2, y: at.y - h / 2 }, { x: at.x + w / 2, y: at.y + h / 2 }, { x: at.x - w / 2, y: at.y + h / 2 }]); return { at, size, short } }
    }
    return null
  }
  const ROOM: [number, boolean][] = [[15, false], [13, false], [13, true], [11, true]]
  const inRoom = (poly: P2[], name: string, home: P2) => put(poly, name, home, ROOM) ?? { at: home, size: 13, short: true, covered: true }
  const base = (l: FloorLook) => pieceOf(finishOf(l)).base, all: Tag[] = []
  for (const z of zones) { const o = outline(z), c = heart(o), t = inRoom(o, z.name, c), r = geo.rooms.find((q) => inside(c, q.poly)); all.push({ key: z.id, zone: true, name: z.name, area: areaOf(o), floor: z.floor ? base(z as FloorLook) : r ? base(r.look) : '#ffffff', ...t }) }
  // an open room without a name, but with named areas in it, needs no name
  for (const r of geo.rooms) { if (!r.name && zones.some((z) => inside(heart(outline(z)), r.poly))) continue; const name = r.name || 'Room', t = inRoom(r.poly, name, r.label); all.push({ key: r.key, name, area: r.area, floor: base(r.look), blank: !r.name, ...t }) }
  // the ground outside: just its name, clear of the house and of whatever lies on top of it, or nowhere
  const house = [...geo.rooms.map((r) => r.poly), ...geo.walls.map((w) => w.quad)], shapes = yards.map(outline)
  yards.forEach((y, n) => {
    const o = shapes[n], xs = o.map((p) => p.x), ys = o.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(...xs) - x0, high = Math.max(...ys) - y0
    if (Math.min(wide, high) * k < 24 || Math.max(wide, high) * k < 70 || !y.name) return
    // a lawn goes round the house, so it's named in its corner. A driveway in the middle
    const big = wide * k > 420 && high * k > 260, c0 = heart(o), home = big ? { x: x0 + letters(y.name, 14) / 2 / k + 14 / k, y: y0 + 26 / k } : c0, off = [...house, ...shapes.slice(n + 1)], floor = base(y as unknown as FloorLook)
    let t = put(o, y.name, home, [[14, true], [12, true]], off)
    if (!t && !big) { // too narrow for its name, like most driveways: across the middle, over the edges
      const q = tagBox({ name: y.name, size: 12, short: true, at: c0 }, k), b = [{ x: q.x0, y: q.y0 }, { x: q.x1, y: q.y0 }, { x: q.x1, y: q.y1 }, { x: q.x0, y: q.y1 }]
      if (inside(c0, o) && ![...house, ...taken, ...stuff].some((s) => overlap(s, b) > 0.2) && !shapes.slice(n + 1).some((s) => inside(c0, s))) { taken.push(b); t = { at: c0, size: 12, short: true } }
    }
    if (t) all.push({ key: y.id, yard: true, name: y.name, area: Infinity, floor, ...t, short: true })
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
