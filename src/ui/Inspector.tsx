import { Shape } from '../canvas/Drawing'
import { HANGINGS, Looks, OPENINGS, SIDES, WALL_KINDS } from './Looks'
import type { ReactNode } from 'react'
import { AlertTriangle, Armchair, BrickWall, SquareDashed, Columns2, ArrowUpToLine, ChevronsRight, Group, Pin, Ungroup, ImageUp, Minus, Plus, Ruler, Spline, BookmarkPlus, Copy, FlipHorizontal2, Lock, LockOpen, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Curtain, FloorLook, Item, Opening, OpeningKind } from '../model/types'
import { uid } from '../model/types'
import { add, angleOf, dist, inside, isBent, norm360, perp, sub } from '../model/geometry'
import type { RoomGeo } from '../model/geometry'
import { facesOf, joinedTo, kindOf as wallKind, makeKind, skewWalls, steady, straighten } from '../model/joints'
import type { Face } from '../model/joints'
import { aimWall, bendWall, closeGap, setRoom, settle, stretchWall, wallLen } from '../model/edit'
import { ghosts, issuesIn, isStructure, mayItem } from '../model/modes'
import type { Issue } from '../model/fit'
import { KitchenPanel, ChairCount, SwapUnit, Variants } from './Kitchen'
import { isPicture, picOf, PICS } from '../model/pics'
import { Picture } from '../canvas/Drawing'
import { tableSet } from '../model/seats'
import { YardPanel, ZonePanel } from './Yard'
import { stackOf, backToWall, findIssues, findTight, gaps, worth } from '../model/fit'
import { SWATCHES } from '../model/catalog'
import { ELL } from '../model/parts'
import { fmt, fmtArea } from '../model/units'
import { DOOR, FRAME, PAINTS, PLASTER, sideIn } from '../model/paint'
import { duplicate, groupSelected, joinSteps, layoutOf, patchItems, removeSelected, setMode, startKitchen, turnSelected, ungroupSelected, useItems, useStore } from '../store'
import { finishId, finishOf, GROUPS, materialOf, MATERIALS } from '../model/floors'
import { FloorPattern } from '../canvas/Drawing'
import { below, here, rescale, SLAB, stairwells, storeys } from '../model/storeys'
import { canHang, CURTAINS, FABRICS, isCloth } from '../model/curtains'
import { kindOf, ROOM_NAMES } from '../model/rooms'
import { isStairs, onSide, stairPlan, STAIRS, stepsOf } from '../model/stairs'
import { addPhoto } from '../services/files'
import { Angle, Size, Switch, Words } from './bits'

const Panel = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <div className="p-4 pt-5"><h2 className="pr-8 text-[16px] font-semibold leading-tight">{title}</h2>{sub && <p className="mt-0.5 text-[12px] text-muted">{sub}</p>}<div className="mt-4 space-y-4">{children}</div></div>
)
/** A message with the names and sizes standing out. */
const Bold = ({ bits }: { bits: string[] }) => <>{bits.map((b, k) => (k % 2 ? <b key={k} className="font-semibold">{b}</b> : b))}</>
const Row = ({ children }: { children: ReactNode }) => <div className="flex gap-2">{children}</div>
const Tool = ({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: ReactNode }) => <button className="icon bg-hover" data-on={on} title={label} aria-label={label} onClick={onClick}>{children}</button>
const Colours = ({ value, onSet, label = 'Colour', list = SWATCHES }: { value: string; onSet: (c: string) => void; label?: string; list?: string[] }) => (
  <div><span className="lab">{label}</span><div className="flex flex-wrap gap-2">{list.map((c) => <button key={c} className="sw" data-on={c === value} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => onSet(c)} />)}<input type="color" aria-label={`${label}: any colour`} title="Any colour" value={value || '#888888'} onFocus={() => joinSteps(true)} onBlur={() => joinSteps(false)} onChange={(e) => onSet(e.target.value)} /></div></div>
)

function FloorOptions({ room }: { room: RoomGeo }) {
  const { edit, say } = useStore.getState(), f = finishOf(room.look), m = materialOf(f), many = useStore((s) => s.geo.rooms.length > 1)
  const one = (look: Partial<FloorLook>) => edit((p) => setRoom(p, room, look))
  return <>
    <div className="space-y-2.5"><h3 className="font-medium">Floor</h3>{GROUPS.map((g) => <div key={g}><span className="lab">{g}</span><div className="grid grid-cols-4 gap-1.5">{Object.entries(MATERIALS).filter(([, x]) => x.group === g).map(([kind, x]) => {
      const on = kind === f.kind, look = on ? f : finishOf({ floor: kind as FloorLook['floor'] }), wide = Math.max(56, Math.min(130, look.size * 2.4))
      return <button key={kind} aria-pressed={on} title={x.name} className="self-start rounded-[11px] p-[3px] text-center text-[10.5px] leading-tight hover:bg-hover" style={on ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => { if (!on) one({ floor: kind as FloorLook['floor'], color: undefined, size: undefined, turn: undefined, grout: undefined }) }}>
        <svg viewBox={`0 0 ${wide} ${wide * 0.7}`} className="mb-1 block w-full rounded-[8px]" aria-hidden><defs><FloorPattern f={look} at="side" /></defs><rect width={wide} height={wide * 0.7} fill={`url(#side${finishId(look)})`} /></svg>{x.name}
      </button>
    })}</div></div>)}</div>
    <Colours label={`${m.name}: colour`} list={m.colours} value={f.c} onSet={(color) => one({ color })} />
    {m.second && <Colours label={m.second} list={['#f1f1ee', '#b9bcbc', '#6f7479', '#33373c', '#c9b495']} value={f.g} onSet={(grout) => one({ grout })} />}
    {(m.sizeName || m.second) && <Row>
      {m.sizeName && <Size label={m.sizeName} value={f.size} min={2} max={300} onSet={(size) => one({ size })} />}
      <div className="flex-1"><span className="lab">Direction</span><button className="btn w-full" onClick={() => one({ turn: ((room.look.turn ?? 0) + 45) % 180 })}><RotateCw size={15} />Turn 45°</button></div>
    </Row>}
    {many && <button className="btn w-full" onClick={() => { edit((p) => { for (const r of useStore.getState().geo.rooms) setRoom(p, r, room.look) }); say('Every room on this floor has it now.') }}>Use in every room</button>}
  </>
}

function CurtainOptions({ o, set }: { o: Opening; set: (fn: (q: Opening) => void) => void }) {
  const { edit, say } = useStore.getState(), c = o.curtain, tick = (x: Partial<Curtain>) => set((q) => { q.curtain = { ...q.curtain!, ...x } })
  const all = () => { edit((p) => { for (const q of p.openings) if (canHang(q)) { if (c) q.curtain = { ...c }; else delete q.curtain } }); say(c ? 'Every window on this floor has them now.' : 'Curtains taken down on this floor.') }
  return <div className="space-y-3 rounded-[14px] bg-hover p-3">
    <Looks label="Curtains or blinds" list={HANGINGS} value={c?.style ?? ''} onSet={(style) => set((q) => { if (!style) delete q.curtain; else q.curtain = { open: 0.6, long: true, ...q.curtain, style } })} />
    {c && <>
      <label className="block"><span className="lab">How far open: {Math.round(c.open * 100)}%</span><input type="range" className="w-full accent-tape" min={0} max={1} step={0.05} value={c.open} onPointerDown={() => joinSteps(true)} onPointerUp={() => joinSteps(false)} onChange={(e) => tick({ open: Number(e.target.value) })} /></label>
      {isCloth(c) && o.sill >= 5 && <Switch label="Down to the floor" on={!!c.long} onSet={(long) => tick({ long })} />}
      <Colours label="Fabric" list={FABRICS} value={c.color ?? FABRICS[0]} onSet={(color) => tick({ color })} />
      <button className="btn w-full" onClick={all}>Use on every window here</button>
    </>}
  </div>
}

function StairOptions({ i, set, floorH }: { i: Item; set: (p: Partial<Item>) => void; floorH: number }) {
  const u = useStore((s) => s.prefs.unit), n = stepsOf(i), rise = i.h / n, going = stairPlan(i).going, style = STAIRS.find((s) => s.kind === i.kind)
  const hard = rise > 20.05 ? 'These steps are high. Add steps to make them easier.' : going < 24.95 ? 'These steps are short. Make the stairs longer, or use fewer steps.' : null
  const restyle = (kind: string) => { const s = STAIRS.find((q) => q.kind === kind)!; set({ kind, w: s.w, d: s.d, ...(STAIRS.some((q) => q.name === i.name) || i.name === 'Floating stairs' || i.name === 'Wide stairs' ? { name: s.name } : {}) }) }
  const put = (side: 'left' | 'right', to: string) => {
    const other = side === 'left' ? 'right' as const : 'left' as const, join = (v: Item['rail'], want: boolean): Item['rail'] => (want ? (onSide(v, other) ? 'both' : side) : onSide(v, other) ? other : undefined)
    set({ rail: join(i.rail, to === 'rail'), wall: join(i.wall, to === 'wall') })
  }
  return <>
    <Looks label="Style" tall={64} value={i.kind} onSet={restyle} list={STAIRS.map((s) => { const m = Math.max(s.w, s.d) * 1.06; return { id: s.kind, name: s.name.replace(/ stairs$/, ''), pic: <svg viewBox={`${-m / 2} ${-m / 2} ${m} ${m}`} className="h-full w-full" aria-hidden><Shape i={{ kind: s.kind, w: s.w, d: s.d, h: i.h, color: i.color, flip: i.flip }} /></svg> } })} />
    <Row>
      <div className="min-w-0 flex-1"><span className="lab">Steps</span><div className="field flex items-center justify-between !px-1"><button className="icon !h-7 !w-7" aria-label="Fewer steps" disabled={n <= 3} onClick={() => set({ steps: n - 1 })}><Minus size={14} /></button><span>{n}</span><button className="icon !h-7 !w-7" aria-label="More steps" disabled={n >= 40} onClick={() => set({ steps: n + 1 })}><Plus size={14} /></button></div></div>
      <div className="flex-1" />
    </Row>
    {(['left', 'right'] as const).map((side) => side === 'right' && i.kind === 'stairs-spiral' ? null : <Looks key={side} label={i.kind === 'stairs-spiral' ? 'Around it' : side === 'left' ? 'On the left, going up' : 'On the right, going up'} list={SIDES} value={onSide(i.wall, side) ? 'wall' : onSide(i.rail, side) ? 'rail' : ''} onSet={(to) => put(side, to)} />)}
    {i.wall && <p className="text-[12px] text-muted">The wall goes all the way up to the ceiling, in the colour of the room.</p>}
    <p className={`text-[12px] ${hard ? 'text-warn' : 'text-muted'}`}>Each step is {fmt(rise, u)} high and {fmt(going, u)} deep. {hard}</p>
    <Switch label="Open underneath" on={!!i.open} onSet={(open) => set({ open })} />
    {style?.turns && <button className="btn w-full" onClick={() => set({ flip: !i.flip })}><FlipHorizontal2 size={16} />Turn the other way</button>}
    {Math.abs(i.h - floorH) > 0.5 && <button className="btn w-full" onClick={() => set({ h: floorH })}><ArrowUpToLine size={16} />Reach the next floor ({fmt(floorH, u)})</button>}
  </>
}

/** Walls that are only just out of true, which is hardly ever meant. */
function Skew({ n }: { n: number }) {
  const locked = useStore((s) => s.prefs.lockWalls), { edit, say } = useStore.getState()
  return <div className="rounded-[14px] bg-hover p-3"><p className="font-medium">{n > 1 ? `${n} walls are slightly skew` : 'Slightly skew'}</p><p className="mt-1 text-[12px] text-soft">Less than 5° off. This makes every wall like that straight, and keeps the corners joined.</p><button className="btn mt-3 w-full" onClick={() => (locked ? say('The walls are locked. Press L to unlock them.') : edit((p) => straighten(p)))}><Ruler size={16} />Straighten</button></div>
}
/** What's above and below this on the plan, so each of them can be picked. */
function Pile({ i, items }: { i: Item; items: Item[] }) {
  const u = useStore((s) => s.prefs.unit), set = useStore.getState().set, l = stackOf(i, items).slice(0, 7); if (l.length < 2) return null
  return <div><h3 className="mb-1.5 font-medium">In the same spot</h3><ul className="rounded-[14px] bg-hover p-1">{l.map((q) => <li key={q.id}><button aria-pressed={q === i} className={`flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left ${q === i ? 'font-medium' : 'text-soft hover:bg-panel'}`} style={q === i ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => set({ sel: { type: 'item', ids: [q.id] } })}><span className="min-w-0 flex-1 truncate">{q.name}</span><span className="flex-none text-[11px] text-muted">{q.z > 0.5 ? `${fmt(q.z, u)} up` : 'On the floor'}</span></button></li>)}</ul><p className="mt-1.5 text-[12px] text-muted">On the plan, click the same spot again for the next one down.</p></div>
}
/** Chooses a piece of furniture and brings it into view, on the plan and in 3D. */
function showItem(id: string, pick: boolean) {
  if (pick) useStore.getState().set({ sel: { type: 'item', ids: [id] }, hint: null })
  window.setTimeout(() => { const { view, split } = useStore.getState(); window.dispatchEvent(new CustomEvent('kamer:show', { detail: id })); if (pick && (view === '3d' || split)) window.dispatchEvent(new Event('kamer:focus')) }, 40)
}
export function Inspector() {
  const [group, setGroup] = useState<{ id: string; on: boolean } | null>(null)
  const { sel, plan, geo, prefs, focusLen, focusNear, mine, tool, gap } = useStore(), items = useItems(), u = prefs.unit
  const { edit, set, setMine, say } = useStore.getState(), furnish = prefs.mode === 'furnish', build = prefs.mode === 'build'
  const all = layoutOf(plan).items, size = (cm: number) => fmt(cm, u)
  const issues = useMemo(() => { const l = [...items, ...ghosts(prefs.mode, prefs.ghosts, all)]; return worth(issuesIn(prefs.mode, findIssues(l, geo, stairwells(below(plan)), size), l), l, prefs.warn) }, [items, all, prefs.mode, prefs.ghosts, prefs.warn, geo, plan, u])
  const tight = useMemo(() => { if (build || !prefs.space || !prefs.warn) return []; const red = new Set(issues.flatMap((i) => [i.id, i.other ?? ''])); return worth(findTight(all, geo, size), all).filter((i) => !red.has(i.id) && mayItem(prefs.mode, all.find((q) => q.id === i.id)!)) }, [all, geo, issues, build, prefs.space, prefs.warn, prefs.mode, u])
  useEffect(() => () => set({ hint: null, end: null }), [sel, set])
  // pointing at a message shows on the plan what it's about
  const point = (i: Issue) => ({ onPointerEnter: () => set({ hint: i }), onPointerLeave: () => set({ hint: null }), onFocus: () => set({ hint: i }), onBlur: () => set({ hint: null }) })
  // these are called, not used as tags: a tag made in here would be a new one at every change, and a click on it would get lost
  /** One card for a whole message: the caution, what it is, and each thing it's about. */
  const Alert = ({ title, list, max, ids }: { title: string; list: Issue[]; max: number; ids?: string[] }) => <section className="overflow-hidden rounded-[16px]" style={{ background: 'color-mix(in srgb, var(--warn) 11%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--warn) 32%, transparent)' }}>
    <h3 className="flex items-center gap-2 px-3 pb-1.5 pt-3 text-[16px] font-semibold leading-tight text-warn"><AlertTriangle size={18} className="flex-none" />{title}</h3>
    <ul className="px-1.5 pb-1.5">{list.slice(0, max).map((i, n) => <li key={n}><button className="w-full rounded-[11px] px-1.5 py-2 text-left hover:bg-hover" style={{ color: 'color-mix(in srgb, var(--warn) 55%, var(--ink))' }} title="Show it" onClick={() => showItem(i.id, items.some((q) => q.id === i.id))} {...point(i)}><Bold bits={i.bits} /></button></li>)}{list.length > max && <li className="px-1.5 pb-1.5 text-[12px] text-muted">And {list.length - max} more</li>}</ul>
    {ids && <div className="px-3 pb-3"><button className="btn w-full !min-h-[30px] !text-[12px]" title={ids.length > 1 ? 'No more warnings about these' : 'No more warnings about this'} onClick={() => { patchItems(ids, () => ({ fine: true })); set({ hint: null }) }}>It’s fine like this</button></div>}
  </section>
  /** Back again, for what you said was fine. */
  const Fine = ({ of }: { of: Item[] }) => (prefs.warn && of.some((i) => i.fine) ? <Switch label="Warn me if it doesn’t fit" on={false} onSet={() => patchItems(of.map((i) => i.id), () => ({ fine: undefined }))} /> : null)
  const Tight = ({ id }: { id?: string }) => { const l = tight.filter((i) => !id || i.id === id); return l.length ? Alert({ title: 'It’s tight', list: l, max: 6, ids: id ? [id] : undefined }) : null }
  const Warn = ({ ids }: { ids?: string[] }) => { const l = issues.filter((i) => !ids || ids.includes(i.id) || (i.other && ids.includes(i.other))); return l.length ? Alert({ title: ids ? 'It doesn’t fit' : l.length === 1 ? '1 thing doesn’t fit' : `${l.length} things don’t fit`, list: l, max: 8, ids }) : null }
  if (gap) { const close = (open: boolean) => { edit((p) => steady(p, () => closeGap(p, gap, open))); const r = useStore.getState().geo.rooms.find((q) => inside(gap.at, q.poly)); set({ sel: r ? { type: 'room', ids: [r.key] } : null }); say(open ? 'The floor is in, and that side stays open.' : 'The floor is in.') }
    return <Panel title="There’s no floor here yet" sub="A floor needs walls all the way round, and this space has a gap. The dotted line would close it."><button className="btn main w-full" onClick={() => close(false)}><BrickWall size={16} />Close it with a wall</button><button className="btn w-full" onClick={() => close(true)}><SquareDashed size={16} />Add the floor, no wall</button><button className="btn w-full" onClick={() => set({ gap: null })}>Leave it as it is</button></Panel> }
  if (tool === 'kitchen') return <KitchenPanel />
  if (sel?.type === 'zone') { const z = plan.zones?.find((q) => q.id === sel.ids[0]); return z ? <ZonePanel z={z} suggest={!build ? () => { useStore.getState().setPrefs({ library: true, sort: 'room' }); set({ section: kindOf(z.name) ?? 'Lounge' }) } : undefined} /> : null }
  if (sel?.type === 'yard') { const y = plan.yard?.find((q) => q.id === sel.ids[0]); return y ? <YardPanel y={y} /> : null }

  if (sel?.type === 'item') {
    const picked = items.filter((i) => sel.ids.includes(i.id)), i = picked[0]
    if (!i) return null
    const ids = picked.map((p) => p.id), locked = picked.every((p) => p.locked)
    const actions = <div className="flex justify-between">
      <Tool label="Turn left (Q)" onClick={() => turnSelected(-90)}><RotateCcw size={17} /></Tool><Tool label="Turn right (E)" onClick={() => turnSelected(90)}><RotateCw size={17} /></Tool>
      <Tool label="Back against the nearest wall (B)" onClick={() => patchItems(ids, (p) => backToWall(p, geo) ?? {})}><ArrowUpToLine size={17} /></Tool>
      <Tool label="Duplicate (Cmd/Ctrl+D)" onClick={duplicate}><Copy size={17} /></Tool>
      <Tool label={locked ? 'Unlock' : 'Lock in place'} on={locked} onClick={() => patchItems(ids, () => ({ locked: !locked }))}>{locked ? <Lock size={17} /> : <LockOpen size={17} />}</Tool>
      <Tool label="Delete" onClick={() => locked ? say('It’s locked. Unlock it first.') : removeSelected()}><Trash2 size={17} /></Tool>
    </div>
    const oneGroup = !!i.group && picked.every((p) => p.group === i.group), set = oneGroup ? tableSet(picked) : null
    if (picked.length > 1) return <Panel title={set?.chairs.length ? set.table.name.replace(/, \d+ seats$/, '') : oneGroup ? `Group of ${picked.length}` : `${picked.length} items`} sub={oneGroup ? set?.chairs.length ? `With ${set.chairs.length} ${set.chairs.length === 1 ? 'chair' : 'chairs'}. Double-click one to change it on its own.` : 'Double-click one to change it on its own.' : 'They move and turn together while they’re chosen.'}>{actions}{set?.chairs.length ? <><ChairCount i={set.table} /><Variants i={set.table} /></> : null}<button className="btn w-full" onClick={oneGroup ? ungroupSelected : groupSelected}>{oneGroup ? <Ungroup size={16} /> : <Group size={16} />}{oneGroup ? 'Ungroup' : 'Keep together as a group'}</button><Colours value="" onSet={(c) => patchItems(ids, () => ({ color: c }))} />{Warn({ ids })}{Fine({ of: picked })}</Panel>
    const one = (p: object) => patchItems([i.id], () => p), g = i.h > 3 ? gaps(i, geo, items) : []
    return (
      <Panel title={i.name} sub={`${fmt(i.w, u, false)} × ${fmt(i.d, u, false)} × ${fmt(i.h, u)}`}>
        {actions}{Warn({ ids })}{!issues.some((q) => q.id === i.id || q.other === i.id) && Tight({ id: i.id })}{Fine({ of: [i] })}
        <Row><Size label="Width" value={i.w} min={1} onSet={(w) => one({ w })} /><Size label="Depth" value={i.d} min={1} onSet={(d) => one({ d })} /><Size label="Height" value={i.h} min={0.5} max={600} onSet={(h) => one({ h })} /></Row>
        <Row><Angle label="Turned" value={i.rot} onSet={(rot) => one({ rot: norm360(rot) })} /><Size label="Off the floor" value={i.z} max={500} onSet={(z) => one({ z })} /></Row>
        <Pile i={i} items={items} />
        <SwapUnit i={i} /><Variants i={i} /><ChairCount i={i} />
        {isStairs(i.kind) && <StairOptions i={i} set={one} floorH={plan.wallH + SLAB} />}
        {ELL.has(i.kind) && <button className="btn w-full" onClick={() => one({ flip: !i.flip })}><FlipHorizontal2 size={16} />Corner on the other side</button>}
        {g.length > 0 && !i.locked && <div><h3 className="mb-2 font-medium">Space around it</h3><div className="grid grid-cols-2 gap-2">{(['left', 'right', 'back', 'front'] as const).map((s) => { const q = g.find((x) => x.side === s); return q ? <Size key={s} label={{ left: 'Left', right: 'Right', back: 'Behind', front: 'In front' }[s]} value={q.d} onSet={(d) => { const at = add(i, q.dir, q.d - d); one({ x: at.x, y: at.y }) }} /> : <div key={s}><span className="lab">{{ left: 'Left', right: 'Right', back: 'Behind', front: 'In front' }[s]}</span><p className="py-2 text-muted">Open</p></div> })}</div></div>}
        {isPicture(i.kind) && <div><span className="lab">Picture</span><div className="grid grid-cols-4 gap-1.5">{PICS.map((p) => <button key={p.id} title={p.name} aria-label={p.name} aria-pressed={picOf(i.pic) === p} className="h-[58px] overflow-hidden rounded-[10px]" style={picOf(i.pic) === p ? { boxShadow: '0 0 0 2px var(--panel), 0 0 0 4px var(--tape)' } : undefined} onClick={() => one({ pic: p.id })}><Picture id={p.id} w={62} h={58} /></button>)}</div></div>}
        <Colours label={isPicture(i.kind) ? 'Frame' : 'Colour'} value={i.color} onSet={(color) => one({ color })} />
        <Words label="Name" value={i.name} onSet={(name) => name && one({ name })} />
        <button className="btn w-full" onClick={() => { setMine([{ id: uid(), cat: 'My furniture', custom: true, kind: i.kind, name: i.name, w: i.w, d: i.d, h: i.h, z: i.z, color: i.color, opt: { flip: i.flip, steps: i.steps, open: i.open, rail: i.rail, wall: i.wall, pic: i.pic } }, ...mine]); say(`${i.name} is in My furniture`) }}><BookmarkPlus size={16} />Keep in My furniture</button>
      </Panel>
    )
  }
  if (sel?.type === 'wall') {
    const w = geo.byId.get(sel.ids[0]); if (!w) return null
    // one side for each room it's in, the longest. Standing free in a room it shows both its sides there
    const seen = geo.rooms.flatMap((r) => { const l = r.edges.filter((e) => e.wall === w.wall.id).sort((a, b) => dist(b.p, b.q) - dist(a.p, a.q)); return l.length ? [{ r, e: l[0], both: l.some((e) => e.forward !== l[0].forward) }] : [] })
    const kind = wallKind(w.wall), many = group?.id === w.wall.id ? group.on : kind === 'yard', like = joinedTo(plan, w.wall.id, true), these = many ? like : [w.wall.id], sides = facesOf(geo, w.wall.id)
    const sideName = (f: Face) => { const o = sides.find((q) => q !== f)!; if (f.room && !o.room) return f.room === 'the room' ? 'Inside' : `In ${f.room}`; if (!f.room && o.room) return 'Outside'; if (f.room && f.room !== 'the room' && f.room !== o.room) return `In ${f.room}`; return Math.abs(f.n.x) > Math.abs(f.n.y) ? (f.n.x > 0 ? 'Right side' : 'Left side') : f.n.y > 0 ? 'Bottom side' : 'Top side' }
    const change = (fn: (p: typeof plan) => void) => prefs.lockWalls ? say('The walls are locked. Press L to unlock them.') : edit(fn)
    const shown = seen[0]?.e.len ?? w.len, id = w.wall.id
    // the corner this wall makes with the one before it
    const other = plan.walls.filter((v) => v.id !== id && (v.a === w.wall.a || v.b === w.wall.a))[0]
    const oa = other && angleOf(sub(geo.nodes.get(other.a === w.wall.a ? other.b : other.a)!, w.a))
    const rel = other ? norm360(angleOf(w.dir) - oa! + 180) - 180 : 0
    const bent = isBent(w.wall), bend = w.wall.bend ?? 0, outward = Math.sign(perp(w.dir).x * w.out.x + perp(w.dir).y * w.out.y) || 1
    const painted = seen.map(({ r, both }) => { const side = sideIn(geo, id, r.key), key = side === 1 ? 'paintR' as const : 'paintL' as const, own = w.wall[key]
      return <div key={r.key} className="space-y-2"><Colours label={seen.length > 1 ? `Colour in ${r.name || 'this room'}` : 'Colour of this wall'} list={PAINTS} value={own ?? r.paint ?? PLASTER} onSet={(c) => edit((p) => { const v = p.walls.find((q) => q.id === id)!; v[key] = c; if (both) v.paintL = v.paintR = c })} />{own && <button className="btn w-full" onClick={() => edit((p) => { const v = p.walls.find((q) => q.id === id)!; delete v[key]; if (both) { delete v.paintL; delete v.paintR } })}>Same as the rest of the room</button>}</div> })
    if (bent) return (
      <Panel title="Curved wall" sub={Math.abs(bend) > 0.497 ? 'A semicircle' : `Part of a circle ${fmt((w.len * (0.25 + bend * bend)) / Math.abs(bend), u)} across`}>
        <Row><Size label="Straight across" value={w.len} min={20} focus={focusLen} onSet={(n) => change((p) => stretchWall(p, id, n - w.len))} /><Size label="Bows out by" value={Math.abs(bend) * w.len} min={0} max={w.len / 2} onSet={(n) => change((p) => bendWall(p, id, (Math.sign(bend) * n) / w.len))} /></Row>
        <p className="text-[12px] text-muted">It’s {fmt(shown, u)} along the curve{seen.length ? ', measured inside' : ''}. Drag the round handle beside it to change the curve.</p>
        <Size label="Thickness" value={w.wall.t} min={2} max={100} onSet={(t) => change((p) => { p.walls.find((v) => v.id === id)!.t = t })} />
        {painted}
        <button className="btn w-full" onClick={() => change((p) => bendWall(p, id, -bend))}><FlipHorizontal2 size={16} />Curve the other way</button>
        <button className="btn w-full" onClick={() => change((p) => bendWall(p, id, 0))}><Minus size={16} />Make it straight</button>
        <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Delete wall</button>
      </Panel>
    )
    return (
      <Panel title={WALL_KINDS.find((q) => q.id === kind)!.name} sub={kind === 'yard' ? 'Low, around the garden. It doesn’t make rooms.' : undefined}>
        <Row>{sides.map((f) => <Size key={String(f.near)} label={sideName(f)} value={f.len} min={5} focus={focusNear === f.near ? focusLen : 0} onSet={(n) => change((p) => stretchWall(p, id, n - f.len))} />)}</Row>
        <p className="text-[12px] text-muted">Two sizes, because the wall is {fmt(w.wall.t, u)} thick. Type the one you measured.</p>
        <Row>{other ? <Angle label="Corner" value={Math.abs(rel)} onSet={(n) => change((p) => { aimWall(p, id, oa! + (rel < 0 ? -n : n)); settle(p) })} /> : <Angle label="Angle" value={norm360(-angleOf(w.dir))} onSet={(n) => change((p) => { aimWall(p, id, -n); settle(p) })} />}
          <Size label="Thickness" value={w.wall.t} min={2} max={100} onSet={(t) => change((p) => { for (const v of p.walls) if (these.includes(v.id)) v.t = t })} /></Row>
        {skewWalls(plan).some((v) => v.id === id) && <Skew n={1} />}
        <Looks label="Kind of wall" cols={2} list={WALL_KINDS} value={kind} onSet={(to) => { change((p) => makeKind(p, these, to, prefs.wallT)); if (!prefs.lockWalls) say(these.length > 1 ? `${these.length} walls changed. Undo brings them back.` : 'Changed. Undo brings it back.') }} />
        {like.length > 1 && <Switch label={like.length === 2 ? 'Change both together' : `Change all ${like.length} together`} hint={`Every ${kind === 'yard' ? 'garden wall' : 'wall'} joined to this one, for kind and thickness`} on={many} onSet={(on) => setGroup({ id, on })} />}
        {!!w.wall.low && <Size label="Height" value={w.wall.low} min={10} max={500} onSet={(h) => change((p) => { p.walls.find((v) => v.id === id)!.low = h })} />}
        {seen.length !== 1 && <button className="btn w-full" onClick={() => change((p) => { const v = p.walls.find((q) => q.id === id)!; v.flip = !v.flip })}><FlipHorizontal2 size={16} />Thickness on the other side</button>}
        {painted}
        <button className="btn w-full" onClick={() => change((p) => bendWall(p, id, outward * 0.2))}><Spline size={16} />Curve this wall</button>
        {!build && seen.length > 0 && <button className="btn w-full" onClick={() => startKitchen(seen[0].e.at)}><Ruler size={16} />Fit a kitchen here</button>}
        <p className="text-[12px] text-muted">Drag the wall to slide it. Pull a yellow end and it runs on in its own line until it meets another wall. Detach it to move it somewhere else. Alt pulls a corner to any angle.</p>
        <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Delete wall</button>
      </Panel>
    )
  }
  if (sel?.type === 'opening') {
    const o = plan.openings.find((q) => q.id === sel.ids[0]); if (!o) return null
    const L = wallLen(plan, o.wall), one = (fn: (q: Opening) => void) => edit((p) => { fn(p.openings.find((q) => q.id === o.id)!); settle(p) })
    if (furnish) return <Panel title={o.kind === 'window' ? 'Window' : 'Sliding door'} sub={`${fmt(o.w, u, false)} × ${fmt(o.h, u)}`}><CurtainOptions o={o} set={one} /></Panel>
    const swings = o.kind === 'door' || o.kind === 'double'
    return (
      <Panel title={{ door: 'Door', double: 'Double door', sliding: 'Sliding door', arch: 'Open doorway', window: 'Window' }[o.kind]} sub="Drag it along the wall, or onto another one.">
        <Looks label="Type" list={OPENINGS} value={o.kind} onSet={(kind) => one((q) => { q.kind = kind; if (kind === 'window' && !q.sill) { q.sill = 90; q.h = 120 } if (kind !== 'window') { q.sill = 0; if (q.h < 180) q.h = 203 } if (kind === 'double' && q.w < 120) q.w = 163; if (kind === 'sliding' && q.w < 120) q.w = 180 })} />
        <Row><Size label="Width" value={o.w} min={20} max={L} onSet={(w) => one((q) => { q.w = w })} /><Size label="Height" value={o.h} min={20} max={600} onSet={(h) => one((q) => { q.h = h })} /></Row>
        <Row>{([0, 1] as const).map((n) => <div key={n} className="min-w-0 flex-1" onPointerEnter={() => set({ end: n })} onPointerLeave={() => set({ end: null })} onFocus={() => set({ end: n })} onBlur={() => set({ end: null })}><Size label={n ? 'From the other' : 'From one end'} value={n ? L - o.pos - o.w / 2 : o.pos - o.w / 2} max={L - o.w} onSet={(v) => one((q) => { q.pos = n ? L - v - q.w / 2 : v + q.w / 2 })} /></div>)}</Row>
        {o.kind === 'window' && <Size label="Height of the sill" value={o.sill} max={400} onSet={(s) => one((q) => { q.sill = s })} />}
        {!build && canHang(o) && <CurtainOptions o={o} set={one} />}
        {o.kind !== 'arch' && <Colours label={o.kind === 'window' || o.kind === 'sliding' ? 'Frame' : 'Colour'} list={[DOOR, '#f3f1ec', '#8a6a4c', '#5b4030', '#4b5058', '#23262c', '#5c7a6a', '#4f6f8f', '#b5654a', '#e3c987']} value={o.color ?? (o.kind === 'window' || o.kind === 'sliding' ? FRAME : DOOR)} onSet={(color) => one((q) => { q.color = color })} />}
        {swings && <div className="space-y-2">{o.kind === 'door' && <button className="btn w-full" onClick={() => one((q) => { q.hinge = !q.hinge })}><FlipHorizontal2 size={16} />Hinge on the other side</button>}<button className="btn w-full" onClick={() => one((q) => { q.swing = !q.swing })}><RotateCw size={16} />Open the other way</button></div>}
        <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Delete</button>
      </Panel>
    )
  }
  if (sel?.type === 'storey') {
    const f = here(plan), all = storeys(plan)
    return (
      <Panel title={f.name} sub={all.length > 1 ? `Floor ${f.level + 1} of ${all.length}. Press Backspace to delete it.` : 'The only floor so far'}>
        <Words label="Name" value={f.name} onSet={(name) => name && edit((p) => { p.floor = { id: f.id, level: f.level, name } })} />
        <Size label="Ceiling height" value={plan.wallH} min={150} max={1000} onSet={(h) => edit((p) => { p.wallH = h })} />
        {all.length > 1 && <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Delete this floor</button>}
      </Panel>
    )
  }
  if (sel?.type === 'trace') {
    const t = plan.trace; if (!t) return null
    const one = (x: Partial<typeof t>, step = true) => edit((p) => { Object.assign(p.trace!, x) }, step)
    return (
      <Panel title="Photo to trace" sub={`${fmt(t.w, u, false)} × ${fmt(t.h, u)} in real life`}>
        <button className="btn main w-full" onClick={() => { set({ tool: 'scale', sel: null }); say('Drag along a wall you know the length of.') }}><Ruler size={16} />Set its size</button>
        <label className="block"><span className="lab">How clearly it shows</span><input type="range" className="w-full accent-tape" min={0.1} max={1} step={0.05} value={t.op} onPointerDown={() => useStore.getState().mark()} onChange={(e) => one({ op: Number(e.target.value) }, false)} /></label>
        <Row><Angle label="Turned" value={t.rot} onSet={(rot) => one({ rot: norm360(rot) })} /><div className="flex items-end"><Tool label="Turn right" onClick={() => one({ rot: norm360(t.rot + 90) })}><RotateCw size={17} /></Tool></div></Row>
        <Switch label="Hold it still" hint="Otherwise, drag to move it" on={!!t.locked} onSet={(locked) => one({ locked })} />
        <Switch label="Show it in 3D" hint="Lying on the floor" on={!!t.in3d} onSet={(in3d) => one({ in3d })} />
        <button className="btn w-full" onClick={addPhoto}><ImageUp size={16} />Use a different photo</button>
        <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Take the photo away</button>
      </Panel>
    )
  }
  const room = sel?.type === 'room' ? geo.rooms.find((r) => r.key === sel.ids[0]) : null
  if (room) return (
    <Panel title={room.name || 'Room'} sub={`${fmtArea(room.area, u)} of floor`}>
      <Words label="Name" value={room.name} placeholder="Lounge, bedroom…" onSet={(name) => edit((p) => setRoom(p, room, { name }))} />
      {!room.name && <div className="flex flex-wrap gap-1.5">{ROOM_NAMES.filter((n) => !n.includes(' and ')).map((n) => <button key={n} className="rounded-full bg-hover px-2.5 py-1 text-[12px] text-soft hover:text-ink" onClick={() => edit((p) => setRoom(p, room, { name: n }))}>{n}</button>)}</div>}
      <button className="btn w-full" onClick={() => set({ tool: 'zone', sel: null })}><SquareDashed size={16} />Name a part of this room</button>
      {!build && <button className="btn w-full" onClick={() => { useStore.getState().setPrefs({ library: true, sort: 'room' }); set({ section: kindOf(room.name) ?? 'Lounge' }) }}><Armchair size={16} />{kindOf(room.name) ? `Suggest furniture for ${room.name}` : 'Suggest furniture'}</button>}
      {!furnish && <><Colours label="Walls" list={PAINTS} value={room.paint ?? PLASTER} onSet={(paint) => edit((p) => setRoom(p, room, { paint }))} />
      <FloorOptions room={room} />
      <p className="text-[12px] text-muted">Drag the room by its name to move it. It clicks into place beside other rooms.</p>
      <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Delete room</button></>}
    </Panel>
  )
  if (furnish && !geo.walls.length) return <Panel title="There’s no room yet" sub="Draw one first, then come back to furnish it."><button className="btn main w-full" onClick={() => setMode('build')}>Go to Structure</button></Panel>
  if (!geo.walls.length && !items.length && !plan.yard?.length) return <Panel title="Nothing here yet" sub="Draw a room with the tools on the left, or trace a photo of a floor plan."><></></Panel>
  const total = geo.rooms.reduce((s, r) => s + r.area, 0)
  return (
    <Panel title={build ? 'Structure' : issues.length || tight.length ? (plan.layouts.length > 1 ? layoutOf(plan).name : 'Your plan') : items.length ? (prefs.warn ? 'Everything fits' : 'Your plan') : 'Add some furniture'} sub={build ? (!all.some((i) => !isStructure(i)) ? 'Walls, doors, windows and stairs' : prefs.ghosts ? 'The furniture shows faintly. It turns red where the building runs into it.' : 'The furniture is hidden, not gone.') : items.length ? `${items.length} ${items.length === 1 ? 'item' : 'items'} in ${layoutOf(plan).name}${prefs.warn && items.some((i) => i.fine) ? `, ${items.filter((i) => i.fine).length} without warnings` : ''}` : 'Click something in the list, then click where it goes.'}>
      {!furnish && geo.rooms.some((r) => r.area > 5000000) && <div className="rounded-[14px] bg-hover p-3"><p className="font-medium">These rooms are huge. Did you type millimetres?</p><p className="mt-1 text-[12px] text-soft">Sizes are being read as {{ cm: 'centimetres', m: 'metres', mm: 'millimetres', ft: 'feet' }[u]}. Fixing it makes the walls ten times smaller and switches to millimetres.</p><button className="btn main mt-3 w-full" onClick={() => { edit((p) => rescale(p, 0.1)); useStore.getState().setPrefs({ unit: 'mm' }); requestAnimationFrame(() => window.dispatchEvent(new Event('kamer:fit'))) }}>Yes, fix the sizes</button></div>}
      {Warn({})}{Tight({})}
      {issues.length + tight.length > 0 && <button className="-mt-2 w-full rounded-[10px] py-1.5 text-[12px] text-muted hover:bg-hover hover:text-ink" onClick={() => { useStore.getState().setPrefs({ warn: false }); set({ hint: null }) }}>Turn warnings off</button>}
      {!prefs.warn && all.length > 0 && <Switch label="Warn when things don’t fit" on={false} onSet={(warn) => useStore.getState().setPrefs({ warn })} />}
      {!furnish && skewWalls(plan).length > 0 && <Skew n={skewWalls(plan).length} />}
      {build && all.some((i) => !isStructure(i)) && <Switch label="Show the furniture faintly" on={prefs.ghosts} onSet={(ghosts) => useStore.getState().setPrefs({ ghosts })} />}
      {!build && items.length > 0 && <button className="btn w-full" onClick={() => set({ dialog: 'compare' })}><Columns2 size={16} />{plan.layouts.length > 1 ? 'Compare layouts' : 'Try another layout'}</button>}
      {geo.rooms.length > 0 && <ul>{geo.rooms.map((r) => <li key={r.key}><button className="-mx-2 flex w-[calc(100%+16px)] justify-between rounded-[10px] px-2 py-1.5 hover:bg-hover" onClick={() => set({ sel: { type: 'room', ids: [r.key] } })}><span>{r.name || 'Room'}</span><span className="tabular-nums text-soft">{fmtArea(r.area, u)}</span></button></li>)}{geo.rooms.length > 1 && <li className="mt-1 flex justify-between border-t border-line pt-2 font-medium"><span>Total</span><span className="tabular-nums">{fmtArea(total, u)}</span></li>}</ul>}
      {!geo.rooms.length && geo.walls.length > 0 && <p className="text-soft">The walls don’t join up yet. Finish on the corner you started from to make a room.</p>}
      {!furnish && <><Size label="Ceiling height" value={plan.wallH} min={150} max={1000} onSet={(h) => edit((p) => { p.wallH = h })} />
      {geo.rooms.length > 0 && <Colours label="Outside walls" list={PAINTS.slice(0, 12)} value={plan.outer ?? PLASTER} onSet={(outer) => edit((p) => { p.outer = outer })} />}
      <Switch label="Lock walls" hint="So they stay put while you move furniture" on={prefs.lockWalls} onSet={(b) => useStore.getState().setPrefs({ lockWalls: b })} /></>}
    </Panel>
  )
}

export const DOCK = 288
/** The panel down the right-hand side: always there, out when the pointer touches the edge, or put away. */
export function SidePanel() {
  const mode = useStore((s) => s.prefs.panel), peek = useStore((s) => s.peek), tool = useStore((s) => s.tool), sel = useStore((s) => s.sel), { set, setPrefs } = useStore.getState()
  const box = useRef<HTMLElement>(null), timer = useRef(0), out = mode === 'show' || peek
  useEffect(() => { if (tool !== 'select' && tool !== 'kitchen' && !useStore.getState().sel) set({ peek: false }) }, [tool, set])
  useEffect(() => () => clearTimeout(timer.current), [])
  const leave = () => { clearTimeout(timer.current); timer.current = window.setTimeout(() => { const el = document.activeElement; if (!(el && box.current?.contains(el) && el.matches('input, select'))) set({ peek: false }) }, 350) }
  return <>
    {mode !== 'show' && !out && tool === 'select' && <div className="group absolute inset-y-0 right-0 z-10 flex w-4 items-center justify-end" title="Details" onPointerEnter={(e) => { if (!e.buttons) set({ peek: true }) }}><span className="mr-1 h-14 w-1 rounded-full bg-muted opacity-60 group-hover:opacity-100" /></div>}
    <aside ref={box} inert={!out} aria-label="Details" style={{ width: DOCK }} onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={mode === 'show' || tool === 'kitchen' ? undefined : leave}
      className={`absolute inset-y-0 right-0 z-30 flex flex-col bg-panel transition-[transform,visibility] duration-200 ease-out ${out ? '' : 'invisible translate-x-full'} ${mode === 'show' ? '' : 'shadow-[-12px_0_32px_rgb(0_0_0/0.28)]'}`}>
      <button className="icon !absolute right-2 top-3 z-10 !h-8 !w-8 bg-panel" title={mode === 'show' ? 'Auto-hide this panel (I)' : 'Keep this panel open (I)'} aria-label={mode === 'show' ? 'Auto-hide this panel' : 'Keep this panel open'} onClick={() => { setPrefs({ panel: mode === 'show' ? 'auto' : 'show' }); set({ peek: false }) }}>{mode === 'show' ? <ChevronsRight size={17} /> : <Pin size={15} />}</button>
      <div className="scroll min-h-0 flex-1" key={sel ? sel.type + sel.ids.join() : 'plan'}><Inspector /></div>
    </aside>
  </>
}
