import type { ReactNode } from 'react'
import { AlertTriangle, Armchair, BrickWall, SquareDashed, Columns2, ListChecks, ArrowUpToLine, ChevronsRight, Group, Pin, Ungroup, ImageUp, Minus, Plus, Ruler, Spline, BookmarkPlus, Copy, FlipHorizontal2, Lock, LockOpen, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import type { Curtain, FloorLook, Item, Opening, OpeningKind } from '../model/types'
import { uid } from '../model/types'
import { add, angleOf, inside, isBent, norm360, perp, sub } from '../model/geometry'
import type { RoomGeo } from '../model/geometry'
import { aimWall, bendWall, closeGap, setRoom, settle, stretchWall, wallLen } from '../model/edit'
import { ghosts, issuesIn, isStructure, mayItem } from '../model/modes'
import type { Issue } from '../model/fit'
import { KitchenPanel, ChairCount, SwapUnit, Variants } from './Kitchen'
import { tableSet } from '../model/seats'
import { YardPanel, ZonePanel } from './Yard'
import { backToWall, findIssues, findTight, gaps } from '../model/fit'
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
    <label className="block"><span className="lab">Curtains or blinds</span><select className="field" value={c?.style ?? ''} onChange={(e) => { const style = e.target.value as Curtain['style'] | ''; set((q) => { if (!style) delete q.curtain; else q.curtain = { open: 0.6, long: true, ...q.curtain, style } }) }}><option value="">None</option>{CURTAINS.map((s) => <option key={s.style} value={s.style}>{s.name}</option>)}</select></label>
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
    <label className="block"><span className="lab">Style</span><select className="field" value={i.kind} onChange={(e) => restyle(e.target.value)}>{STAIRS.map((s) => <option key={s.kind} value={s.kind}>{s.name}</option>)}</select></label>
    <Row>
      <div className="min-w-0 flex-1"><span className="lab">Steps</span><div className="field flex items-center justify-between !px-1"><button className="icon !h-7 !w-7" aria-label="Fewer steps" disabled={n <= 3} onClick={() => set({ steps: n - 1 })}><Minus size={14} /></button><span>{n}</span><button className="icon !h-7 !w-7" aria-label="More steps" disabled={n >= 40} onClick={() => set({ steps: n + 1 })}><Plus size={14} /></button></div></div>
      <div className="flex-1" />
    </Row>
    <Row>{(['left', 'right'] as const).map((side) => { if (side === 'right' && i.kind === 'stairs-spiral') return null; const now = onSide(i.wall, side) ? 'wall' : onSide(i.rail, side) ? 'rail' : ''; return <label key={side} className="min-w-0 flex-1"><span className="lab">{i.kind === 'stairs-spiral' ? 'Around it' : side === 'left' ? 'Left, going up' : 'Right, going up'}</span><select className="field" value={now} onChange={(e) => put(side, e.target.value)}><option value="">Open</option><option value="rail">Railing</option><option value="wall">Wall</option></select></label> })}</Row>
    {i.wall && <p className="text-[12px] text-muted">The wall goes all the way up to the ceiling, in the colour of the room.</p>}
    <p className={`text-[12px] ${hard ? 'text-warn' : 'text-muted'}`}>Each step is {fmt(rise, u)} high and {fmt(going, u)} deep. {hard}</p>
    <Switch label="Open underneath" on={!!i.open} onSet={(open) => set({ open })} />
    {style?.turns && <button className="btn w-full" onClick={() => set({ flip: !i.flip })}><FlipHorizontal2 size={16} />Turn the other way</button>}
    {Math.abs(i.h - floorH) > 0.5 && <button className="btn w-full" onClick={() => set({ h: floorH })}><ArrowUpToLine size={16} />Reach the next floor ({fmt(floorH, u)})</button>}
  </>
}

export function Inspector() {
  const { sel, plan, geo, prefs, focusLen, mine, tool, gap } = useStore(), items = useItems(), u = prefs.unit
  const { edit, set, setMine, say } = useStore.getState(), furnish = prefs.mode === 'furnish', build = prefs.mode === 'build'
  const all = layoutOf(plan).items, size = (cm: number) => fmt(cm, u)
  const issues = useMemo(() => { const l = [...items, ...ghosts(prefs.mode, prefs.ghosts, all)]; return issuesIn(prefs.mode, findIssues(l, geo, stairwells(below(plan)), size), l) }, [items, all, prefs.mode, prefs.ghosts, geo, plan, u])
  const tight = useMemo(() => { if (build || !prefs.space) return []; const red = new Set(issues.flatMap((i) => [i.id, i.other ?? ''])); return findTight(all, geo, size).filter((i) => !red.has(i.id) && mayItem(prefs.mode, all.find((q) => q.id === i.id)!)) }, [all, geo, issues, build, prefs.space, prefs.mode, u])
  useEffect(() => () => set({ hint: null, end: null }), [sel, set])
  // pointing at a message shows on the plan what it's about
  const point = (i: Issue) => ({ onPointerEnter: () => set({ hint: i }), onPointerLeave: () => set({ hint: null }), onFocus: () => set({ hint: i }), onBlur: () => set({ hint: null }) })
  /** One card for a whole message: the caution, what it is, and each thing it's about. */
  const Alert = ({ title, list, max }: { title: string; list: Issue[]; max: number }) => <section className="overflow-hidden rounded-[16px]" style={{ background: 'color-mix(in srgb, var(--warn) 11%, transparent)', boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--warn) 32%, transparent)' }}>
    <h3 className="flex items-center gap-2 px-3 pb-1.5 pt-3 text-[16px] font-semibold leading-tight text-warn"><AlertTriangle size={18} className="flex-none" />{title}</h3>
    <ul className="px-1.5 pb-1.5">{list.slice(0, max).map((i, n) => <li key={n}><button className="w-full rounded-[11px] px-1.5 py-2 text-left hover:bg-hover" style={{ color: 'color-mix(in srgb, var(--warn) 55%, var(--ink))' }} aria-disabled={!items.some((q) => q.id === i.id)} onClick={() => { if (items.some((q) => q.id === i.id)) set({ sel: { type: 'item', ids: [i.id] } }) }} {...point(i)}><Bold bits={i.bits} /></button></li>)}{list.length > max && <li className="px-1.5 pb-1.5 text-[12px] text-muted">And {list.length - max} more</li>}</ul>
  </section>
  const Tight = ({ id }: { id?: string }) => { const l = tight.filter((i) => !id || i.id === id); return l.length ? <Alert title="It’s tight" list={l} max={6} /> : null }
  const Warn = ({ ids }: { ids?: string[] }) => { const l = issues.filter((i) => !ids || ids.includes(i.id) || (i.other && ids.includes(i.other))); return l.length ? <Alert title={ids ? 'It doesn’t fit' : l.length === 1 ? '1 thing doesn’t fit' : `${l.length} things don’t fit`} list={l} max={8} /> : null }
  if (gap) { const close = (open: boolean) => { edit((p) => closeGap(p, gap, open)); const r = useStore.getState().geo.rooms.find((q) => inside(gap.at, q.poly)); set({ sel: r ? { type: 'room', ids: [r.key] } : null }); say(open ? 'The floor is in, and that side stays open.' : 'The floor is in.') }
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
    if (picked.length > 1) return <Panel title={set?.chairs.length ? set.table.name.replace(/, \d+ seats$/, '') : oneGroup ? `Group of ${picked.length}` : `${picked.length} items`} sub={oneGroup ? set?.chairs.length ? `With ${set.chairs.length} ${set.chairs.length === 1 ? 'chair' : 'chairs'}. Double-click one to change it on its own.` : 'Double-click one to change it on its own.' : 'They move and turn together while they’re chosen.'}>{actions}{set?.chairs.length ? <><ChairCount i={set.table} /><Variants i={set.table} /></> : null}<button className="btn w-full" onClick={oneGroup ? ungroupSelected : groupSelected}>{oneGroup ? <Ungroup size={16} /> : <Group size={16} />}{oneGroup ? 'Ungroup' : 'Keep together as a group'}</button><Colours value="" onSet={(c) => patchItems(ids, () => ({ color: c }))} /><Warn ids={ids} /></Panel>
    const one = (p: object) => patchItems([i.id], () => p), g = i.h > 3 ? gaps(i, geo, items) : []
    return (
      <Panel title={i.name} sub={`${fmt(i.w, u, false)} × ${fmt(i.d, u, false)} × ${fmt(i.h, u)}`}>
        {actions}<Warn ids={ids} /><Tight id={i.id} />
        <Row><Size label="Width" value={i.w} min={1} onSet={(w) => one({ w })} /><Size label="Depth" value={i.d} min={1} onSet={(d) => one({ d })} /><Size label="Height" value={i.h} min={0.5} max={600} onSet={(h) => one({ h })} /></Row>
        <Row><Angle label="Turned" value={i.rot} onSet={(rot) => one({ rot: norm360(rot) })} /><Size label="Off the floor" value={i.z} max={500} onSet={(z) => one({ z })} /></Row>
        <SwapUnit i={i} /><Variants i={i} /><ChairCount i={i} />
        {isStairs(i.kind) && <StairOptions i={i} set={one} floorH={plan.wallH + SLAB} />}
        {ELL.has(i.kind) && <button className="btn w-full" onClick={() => one({ flip: !i.flip })}><FlipHorizontal2 size={16} />Corner on the other side</button>}
        {g.length > 0 && !i.locked && <div><h3 className="mb-2 font-medium">Space around it</h3><div className="grid grid-cols-2 gap-2">{(['left', 'right', 'back', 'front'] as const).map((s) => { const q = g.find((x) => x.side === s); return q ? <Size key={s} label={{ left: 'Left', right: 'Right', back: 'Behind', front: 'In front' }[s]} value={q.d} onSet={(d) => { const at = add(i, q.dir, q.d - d); one({ x: at.x, y: at.y }) }} /> : <div key={s}><span className="lab">{{ left: 'Left', right: 'Right', back: 'Behind', front: 'In front' }[s]}</span><p className="py-2 text-muted">Open</p></div> })}</div></div>}
        <Colours value={i.color} onSet={(color) => one({ color })} />
        <Words label="Name" value={i.name} onSet={(name) => name && one({ name })} />
        <button className="btn w-full" onClick={() => { setMine([{ id: uid(), cat: 'My furniture', custom: true, kind: i.kind, name: i.name, w: i.w, d: i.d, h: i.h, z: i.z, color: i.color, opt: { flip: i.flip, steps: i.steps, open: i.open, rail: i.rail, wall: i.wall } }, ...mine]); say(`${i.name} is in My furniture`) }}><BookmarkPlus size={16} />Keep in My furniture</button>
      </Panel>
    )
  }
  if (sel?.type === 'wall') {
    const w = geo.byId.get(sel.ids[0]); if (!w) return null
    const seen = geo.rooms.flatMap((r) => r.edges.filter((e) => e.wall === w.wall.id).map((e) => ({ r, e })))
    const change = (fn: (p: typeof plan) => void) => prefs.lockWalls ? say('The walls are locked. Press L to unlock them.') : edit(fn)
    const shown = seen[0]?.e.len ?? w.len, id = w.wall.id
    // the corner this wall makes with the one before it
    const other = plan.walls.filter((v) => v.id !== id && (v.a === w.wall.a || v.b === w.wall.a))[0]
    const oa = other && angleOf(sub(geo.nodes.get(other.a === w.wall.a ? other.b : other.a)!, w.a))
    const rel = other ? norm360(angleOf(w.dir) - oa! + 180) - 180 : 0
    const bent = isBent(w.wall), bend = w.wall.bend ?? 0, outward = Math.sign(perp(w.dir).x * w.out.x + perp(w.dir).y * w.out.y) || 1
    const painted = seen.map(({ r }) => { const side = sideIn(geo, id, r.key), key = side === 1 ? 'paintR' as const : 'paintL' as const, own = w.wall[key]
      return <div key={r.key} className="space-y-2"><Colours label={seen.length > 1 ? `Colour in ${r.name || 'this room'}` : 'Colour of this wall'} list={PAINTS} value={own ?? r.paint ?? PLASTER} onSet={(c) => edit((p) => { p.walls.find((v) => v.id === id)![key] = c })} />{own && <button className="btn w-full" onClick={() => edit((p) => { delete p.walls.find((v) => v.id === id)![key] })}>Same as the rest of the room</button>}</div> })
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
      <Panel title={w.wall.low ? 'Boundary wall' : 'Wall'} sub={w.wall.low ? 'Outside, on the ground' : seen.length ? `Measured inside ${seen[0].r.name || 'the room'}` : 'Not part of a closed room yet'}>
        <Row><Size label="Length" value={shown} min={5} focus={focusLen} onSet={(n) => change((p) => stretchWall(p, id, n - shown))} />
          {other ? <Angle label="Corner" value={Math.abs(rel)} onSet={(n) => change((p) => { aimWall(p, id, oa! + (rel < 0 ? -n : n)); settle(p) })} /> : <Angle label="Angle" value={norm360(-angleOf(w.dir))} onSet={(n) => change((p) => { aimWall(p, id, -n); settle(p) })} />}</Row>
        {seen.length > 1 && <p className="text-[12px] text-muted">On the other side, in {seen[1].r.name || 'the next room'}, it measures {fmt(seen[1].e.len, u)}.</p>}
        <Size label="Thickness" value={w.wall.t} min={2} max={100} onSet={(t) => change((p) => { p.walls.find((v) => v.id === id)!.t = t })} />
        {seen.length === 0 && <Switch label="Boundary wall" hint="Low, around the garden" on={!!w.wall.low} onSet={(on) => change((p) => { const v = p.walls.find((q) => q.id === id)!; if (on) v.low = 180; else delete v.low })} />}
        {!!w.wall.low && <Size label="Height" value={w.wall.low} min={10} max={500} onSet={(h) => change((p) => { p.walls.find((v) => v.id === id)!.low = h })} />}
        {seen.length !== 1 && <button className="btn w-full" onClick={() => change((p) => { const v = p.walls.find((q) => q.id === id)!; v.flip = !v.flip })}><FlipHorizontal2 size={16} />Thickness on the other side</button>}
        {painted}
        <button className="btn w-full" onClick={() => change((p) => bendWall(p, id, outward * 0.2))}><Spline size={16} />Curve this wall</button>
        {!build && seen.length > 0 && <button className="btn w-full" onClick={() => startKitchen(seen[0].e.at)}><Ruler size={16} />Fit a kitchen here</button>}
        <p className="text-[12px] text-muted">Drag the wall to slide it, its yellow corners to move them, or the round handle beside it to curve it.</p>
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
        <label className="block"><span className="lab">Type</span><select className="field" value={o.kind} onChange={(e) => { const kind = e.target.value as OpeningKind; one((q) => { q.kind = kind; if (kind === 'window' && !q.sill) { q.sill = 90; q.h = 120 } if (kind !== 'window') { q.sill = 0; if (q.h < 180) q.h = 203 } if (kind === 'double' && q.w < 120) q.w = 163; if (kind === 'sliding' && q.w < 120) q.w = 180 }) }}><option value="door">Door</option><option value="double">Double door</option><option value="sliding">Sliding door</option><option value="arch">Open doorway</option><option value="window">Window</option></select></label>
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
    <Panel title={build ? 'Structure' : issues.length || tight.length ? (plan.layouts.length > 1 ? layoutOf(plan).name : 'Your plan') : items.length ? 'Everything fits' : 'Add some furniture'} sub={build ? (!all.some((i) => !isStructure(i)) ? 'Walls, doors, windows and stairs' : prefs.ghosts ? 'The furniture shows faintly. It turns red where the building runs into it.' : 'The furniture is hidden, not gone.') : items.length ? `${items.length} ${items.length === 1 ? 'item' : 'items'} in ${layoutOf(plan).name}` : 'Click something in the list, then click where it goes.'}>
      {!furnish && geo.rooms.some((r) => r.area > 5000000) && <div className="rounded-[14px] bg-hover p-3"><p className="font-medium">These rooms are huge. Did you type millimetres?</p><p className="mt-1 text-[12px] text-soft">Sizes are being read as {{ cm: 'centimetres', m: 'metres', mm: 'millimetres', ft: 'feet' }[u]}. Fixing it makes the walls ten times smaller and switches to millimetres.</p><button className="btn main mt-3 w-full" onClick={() => { edit((p) => rescale(p, 0.1)); useStore.getState().setPrefs({ unit: 'mm' }); requestAnimationFrame(() => window.dispatchEvent(new Event('kamer:fit'))) }}>Yes, fix the sizes</button></div>}
      <Warn /><Tight />
      {build && all.some((i) => !isStructure(i)) && <Switch label="Show the furniture faintly" on={prefs.ghosts} onSet={(ghosts) => useStore.getState().setPrefs({ ghosts })} />}
      {!build && items.length > 0 && <button className="btn w-full" onClick={() => set({ dialog: 'list' })}><ListChecks size={16} />Furniture list</button>}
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
      className={`absolute inset-y-0 right-0 z-30 flex flex-col border-l border-line bg-panel transition-[transform,visibility] duration-200 ease-out ${out ? '' : 'invisible translate-x-full'} ${mode === 'show' ? '' : 'shadow-[-12px_0_32px_rgb(0_0_0/0.28)]'}`}>
      <button className="icon !absolute right-2 top-3 z-10 !h-8 !w-8 bg-panel" title={mode === 'show' ? 'Auto-hide this panel (I)' : 'Keep this panel open (I)'} aria-label={mode === 'show' ? 'Auto-hide this panel' : 'Keep this panel open'} onClick={() => { setPrefs({ panel: mode === 'show' ? 'auto' : 'show' }); set({ peek: false }) }}>{mode === 'show' ? <ChevronsRight size={17} /> : <Pin size={15} />}</button>
      <div className="scroll min-h-0 flex-1" key={sel ? sel.type + sel.ids.join() : 'plan'}><Inspector /></div>
    </aside>
  </>
}
