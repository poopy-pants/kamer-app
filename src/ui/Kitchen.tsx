import { isTable, mostSeats, OUT, SEAT, seatFor, seatsOf, tableSet, tuckMost, tuckOf } from '../model/seats'
import { rotate } from '../model/geometry'
import { useMemo } from 'react'
import { Armchair, ArrowLeftRight, Check, Minus, Plus } from 'lucide-react'
import { fitKitchen, isUnit, sidesOf, UNITS, unitOf } from '../model/kitchen'
import type { Unit, Wishes } from '../model/kitchen'
import { others, SWATCHES } from '../model/catalog'
import type { Item, Preset } from '../model/types'
import { fmt } from '../model/units'
import { joinSteps, layoutOf, patchItems, putKitchen, setChairs, swapSelected, useStore } from '../store'
import { Front, Shape } from '../canvas/Drawing'
import { Size, Switch } from './bits'

const Tile = ({ u, on, name, onClick }: { u: Unit; on: boolean; name?: string; onClick: () => void }) => (
  <button aria-pressed={on} className="rounded-[12px] p-1 text-center text-[11px] leading-tight hover:bg-hover" style={on ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={onClick}>
    <span className="mb-1 grid h-[58px] place-items-center rounded-[9px] p-1" style={{ background: 'var(--thumb)' }}><Front i={{ kind: u.kind, w: Math.min(u.w, 90), d: u.d, h: u.h, color: u.color ?? '#f1f1ee' }} /></span>{name ?? u.name}
  </button>
)
const TILES: [keyof Wishes, string][] = [['sink', 'sink'], ['stove', 'stove'], ['dish', 'dish'], ['wash', 'wash'], ['fridge', 'fridge'], ['double', 'double'], ['tall', 'tall'], ['drawers', 'drawers']]

/** What goes into the kitchen. The plan shows it while you choose. */
export function KitchenPanel() {
  const { kitchen, geo, plan, prefs } = useStore(), { set } = useStore.getState(), items = layoutOf(plan).items, u = prefs.unit
  const room = geo.rooms.find((r) => r.key === kitchen?.room), got = useMemo(() => (kitchen && room ? fitKitchen(geo, room, kitchen.n, items, kitchen.want, kitchen.range) : null), [kitchen, room, geo, items])
  const stop = () => set({ tool: 'select', kitchen: null })
  if (!kitchen || !got) return <div className="p-4 pt-5"><h2 className="pr-8 text-[16px] font-semibold leading-tight">Fit a kitchen</h2><p className="mt-1 text-soft">{geo.rooms.length ? 'Click a wall to fill it from end to end. Or press beside a wall and drag, to use only part of it.' : 'Draw a room first. Then pick the wall the kitchen stands against.'}</p><button className="btn mt-4 w-full" onClick={stop}>Cancel</button></div>
  const side = room && sidesOf(room)[kitchen.n], [r0, r1] = kitchen.range ?? [0, side?.len ?? 0]
  const w = kitchen.want, tick = (x: Partial<Wishes>) => set({ kitchen: { ...kitchen, want: { ...w, ...x } } }), low = got.items.filter((i) => i.kind !== 'wallcab')
  return (
    <div className="space-y-4 p-4 pt-5">
      <div><h2 className="pr-8 text-[16px] font-semibold leading-tight">Fit a kitchen</h2><p className="mt-0.5 text-[12px] text-muted">{low.length ? `${low.length} units, ${fmt(low.reduce((s, i) => s + i.w, 0), u)} of wall filled` : 'Nothing fits along this wall. Click another one.'}</p></div>
      {side && <div><div className="flex gap-2"><Size label="From the left" value={r0} max={Math.max(0, side.len - 60)} onSet={(n) => set({ kitchen: { ...kitchen, range: [n, Math.min(side.len, n + r1 - r0)] } })} /><Size label="Length" value={r1 - r0} min={60} max={side.len - r0} onSet={(n) => set({ kitchen: { ...kitchen, range: [r0, r0 + n] } })} /></div>{kitchen.range ? <button className="btn mt-2 w-full" onClick={() => set({ kitchen: { ...kitchen, range: undefined } })}>Use the whole wall</button> : <p className="mt-1.5 text-[12px] text-muted">Drag the yellow ends on the plan to make it shorter.</p>}</div>}
      {got.left.length > 0 && <p className="text-warn">There’s no space for: <b className="font-semibold">{got.left.join(', ').toLowerCase()}</b>.</p>}
      <div><span className="lab">What goes in it</span><div className="grid grid-cols-3 gap-1.5">{TILES.map(([k, id]) => <Tile key={k} u={UNITS.find((x) => x.id === id)!} on={!!w[k]} onClick={() => tick({ [k]: !w[k], ...(k === 'fridge' ? { double: false } : k === 'double' ? { fridge: false } : {}) })} />)}</div><p className="mt-1.5 text-[12px] text-muted">Cupboards fill whatever is left.</p></div>
      <div><Switch label="Wall cupboards" on={w.wallcabs} onSet={(wallcabs) => tick({ wallcabs })} /><Switch label="Round the left corner" on={w.left} onSet={(left) => tick({ left })} /><Switch label="Round the right corner" on={w.right} onSet={(right) => tick({ right })} /></div>
      <button className="btn w-full" onClick={() => tick({ flip: !w.flip })}><ArrowLeftRight size={16} />Swap left and right</button>
      <div><span className="lab">Cupboards</span><div className="flex flex-wrap gap-2">{SWATCHES.map((c) => <button key={c} className="sw" data-on={c === w.color} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => tick({ color: c })} />)}</div></div>
      <button className="btn main w-full" disabled={!low.length} onClick={() => putKitchen(got.items)}><Check size={16} />Put it in</button>
      <button className="btn w-full" onClick={stop}>Cancel</button>
    </div>
  )
}
/** Changes a kitchen unit for another one, there and then. */
export function SwapUnit({ i }: { i: Item }) {
  if (!isUnit(i) || i.locked) return null
  const now = unitOf(i), like = LIKE.find((l) => l.includes(now ?? '')) ?? [], rest = UNITS.filter((u) => !like.includes(u.id)), T = (u: Unit) => <Tile key={u.id} u={u} on={now === u.id} onClick={() => { if (now !== u.id) swapSelected(u.id) }} />
  return <div className="space-y-4"><div><h3 className="mb-2 font-medium">Which one</h3><div className="grid grid-cols-3 gap-1.5">{UNITS.filter((u) => like.includes(u.id)).map(T)}</div></div><div><h3 className="mb-2 font-medium">Change it to</h3><div className="grid grid-cols-3 gap-1.5">{rest.map(T)}</div><p className="mt-1.5 text-[12px] text-muted">The cupboards beside it make up the difference.</p></div></div>
}
const LIKE = [['sink', 'single', 'twin'], ['stove', 'wide'], ['fridge', 'double'], ['cupboard', 'drawers', 'tall'], ['dish', 'wash']]
export const UPRIGHT = new Set(['tv', 'cabinet', 'wallcab', 'shelf', 'drawers', 'washer', 'fridge', 'fridge2', 'stove', 'lamp', 'tlamp', 'tripod', 'arc', 'dlamp', 'pendant', 'pendants', 'dome', 'chandelier', 'sconce', 'piano', 'fence', 'gate', 'braai', 'drum', 'fireplace', 'pizza'])
/** How many chairs stand round a table. */
export function ChairCount({ i }: { i: Item }) {
  const u = useStore((s) => s.prefs.unit), items = layoutOf(useStore((s) => s.plan)).items; if (!isTable(i) || i.locked) return null
  const chairs = i.group ? items.filter((q) => q.group === i.group && SEAT.has(q.kind)) : [], n = chairs.length, most = mostSeats(i, chairs[0] ?? seatFor(i))
  if (!n && items.some((q) => SEAT.has(q.kind) && Math.hypot(q.x - i.x, q.y - i.y) < Math.max(i.w, i.d) / 2 + 60)) return null // it has chairs of its own already
  if (!n) { const m = seatsOf(i) || Math.min(4, most); return <button className="btn w-full" onClick={() => setChairs(i.id, m)}><Armchair size={16} />Add {m} chairs</button> }
  const far = Math.round(tuckOf(i, chairs[0], n))
  return <div><span className="lab">Chairs</span><div className="field flex items-center justify-between !px-1"><button className="icon !h-7 !w-7" aria-label="Fewer chairs" disabled={n <= 1} onClick={() => setChairs(i.id, n - 1)}><Minus size={14} /></button><span>{n}</span><button className="icon !h-7 !w-7" aria-label="More chairs" title={n >= most ? 'No space for more round this table' : undefined} disabled={n >= most} onClick={() => setChairs(i.id, n + 1)}><Plus size={14} /></button></div>
    <label className="mt-3 block"><span className="lab">{far > 0 ? `Pushed in ${fmt(far, u)}` : far < 0 ? `Pulled out ${fmt(-far, u)}` : 'Up against the table'}</span><input type="range" aria-label="How far the chairs are pushed in" className="w-full accent-tape" min={OUT} max={tuckMost(i, chairs[0], n)} step={1} value={far} onPointerDown={() => joinSteps(true)} onPointerUp={() => joinSteps(false)} onChange={(e) => setChairs(i.id, n, { tuck: Number(e.target.value) })} /><span className="flex justify-between text-[11px] text-muted"><span>Pulled out</span><span>Tucked in</span></span></label></div>
}
/** The same thing in its other sizes and types. It keeps its place, with its back where it was. */
export function Variants({ i }: { i: Item }) {
  if (isUnit(i) || i.locked) return null
  const { list, now } = others(i); if (list.length < 2) return null
  const up = list.every((p) => UPRIGHT.has(p.kind)), W = Math.max(...list.map((p) => p.w)), H = Math.max(...list.map((p) => (up ? p.h : p.d))), exact = (p: Preset) => p === now && Math.abs(p.w - i.w) < 0.5 && Math.abs(p.d - i.d) < 0.5
  const swap = (p: Preset) => {
    const group = i.group ? layoutOf(useStore.getState().plan).items.filter((q) => q.group === i.group) : [], set = tableSet(group), n = set?.chairs.length ? seatsOf(p) || mostSeats({ ...i, ...p }, set.chairs[0]) : 0
    // a table with chairs stays where its middle is, and gets as many as go with the new one
    if (n) return setChairs(i.id, n, { kind: p.kind, name: p.name, w: p.w, d: p.d, h: p.h, color: !now || i.color === now.color ? p.color : i.color })
    patchItems([i.id], () => { const by = rotate({ x: 0, y: (p.d - i.d) / 2 }, i.rot); return { kind: p.kind, name: p.name, w: p.w, d: p.d, h: p.h, x: i.x + by.x, y: i.y + by.y, color: !now || i.color === now.color ? p.color : i.color } })
  }
  return <div><h3 className="mb-2 font-medium">Size and type</h3><div className="grid grid-cols-3 gap-1.5">{list.map((p) => <button key={p.id} aria-pressed={exact(p)} className="rounded-[12px] p-1 text-center text-[11px] leading-tight hover:bg-hover" style={exact(p) ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => { if (!exact(p)) swap(p) }}>
    <span className="mb-1 grid h-[52px] place-items-center rounded-[9px] p-1" style={{ background: 'var(--thumb)' }}>{up ? <span style={{ width: `${(p.w / Math.max(W, H * 1.4)) * 100}%`, height: `${(p.h / Math.max(H, W / 1.4)) * 100}%` }}><Front i={p} /></span> : <svg viewBox={`${-W / 2 - 4} ${-H / 2 - 4} ${W + 8} ${H + 8}`} className="h-full w-full" aria-hidden><Shape i={{ ...p, ...p.opt }} /></svg>}</span>{p.name}
  </button>)}</div></div>
}
