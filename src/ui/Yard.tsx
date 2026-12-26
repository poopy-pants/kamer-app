import { useId } from 'react'
import { Armchair, Minus, Plus, ArrowDownToLine, ArrowUpToLine, Copy, RotateCw, Trash2 } from 'lucide-react'
import type { FloorLook, Yard, Zone } from '../model/types'
import { uid } from '../model/types'
import { bounds } from '../model/geometry'
import { areaOf, boxOf, dropOf, farSide, GROUND, highOf, KERBS, stepCount, newYard, outline, resizeBox } from '../model/yard'
import { finishId, finishOf, GROUND_KINDS, materialOf, MATERIALS } from '../model/floors'
import { fmt, fmtArea } from '../model/units'
import { joinSteps, removeSelected, useStore } from '../store'
import { FloorPattern } from '../canvas/Drawing'
import { kindOf, ROOM_NAMES } from '../model/rooms'
import { Size, Switch, Words } from './bits'

const Patch = ({ look, h = 34 }: { look: FloorLook; h?: number }) => { const f = finishOf(look), at = useId().replace(/[^a-z0-9]/gi, ''); return <svg viewBox={`0 0 90 ${(90 * h) / 52}`} preserveAspectRatio="xMidYMid slice" className="block w-full rounded-[8px]" style={{ height: h }} aria-hidden><defs><FloorPattern f={f} at={at} /></defs><rect width={90} height={100} fill={`url(#${at}${finishId(f)})`} /></svg> }

/** Picks what the next piece of ground will be, while you draw. */
export function GroundBar() {
  const tool = useStore((s) => s.tool), kind = useStore((s) => s.ground), geo = useStore((s) => s.geo), { set, edit, say } = useStore.getState()
  if (tool !== 'yard') return null
  const all = () => { const b = bounds(geo, [])!, m = 500; edit((p) => { p.yard = [newYard(GROUND[0], [{ x: b.x - m, y: b.y - m }, { x: b.x + b.w + m, y: b.y - m }, { x: b.x + b.w + m, y: b.y + b.h + m }, { x: b.x - m, y: b.y + b.h + m }]), ...(p.yard ?? [])] }); say('A lawn, 5 metres wide all round. Draw driveways and paths on top of it.'); requestAnimationFrame(() => window.dispatchEvent(new Event('kamer:fit'))) }
  return (
    <div className="glass w-full max-w-[620px] rounded-[20px] p-2.5">
      <div className="grid grid-cols-6 gap-1" role="radiogroup" aria-label="Kind of ground">{GROUND.map((g) => <button key={g.id} role="radio" aria-checked={kind === g.id} className="rounded-[11px] p-1 text-center text-[11px] leading-tight hover:bg-hover" style={kind === g.id ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => set({ ground: g.id })}><Patch look={g.look} h={26} /><span className="mt-1 block truncate">{g.name}</span></button>)}</div>
      <div className="mt-2 flex items-center justify-between gap-3 px-1"><p className="text-[12px] text-muted">Drag for a rectangle. Or click corner by corner, and finish on the first one.</p>{geo.walls.length > 0 && <button className="btn flex-none" onClick={all}>Lawn all round</button>}</div>
    </div>
  )
}

/** Everything about one piece of ground. */
export function YardPanel({ y }: { y: Yard }) {
  const u = useStore((s) => s.prefs.unit), many = useStore((s) => (s.plan.yard?.length ?? 0) > 1), { edit, set } = useStore.getState()
  const one = (x: Partial<Yard>) => edit((p) => { p.yard = p.yard!.map((q) => (q.id === y.id ? { ...q, ...x } : q)) })
  const walls = useStore((s) => s.geo.walls).flatMap((w) => w.quad), drop = useStore((s) => dropOf(s.plan)), high = highOf(y, drop), n = stepCount(y, drop)
  const f = finishOf(y), m = materialOf(f), box = boxOf(y.pts), short = Math.min(...y.pts.map((a, k) => { const b = y.pts[(k + 1) % y.pts.length]; return Math.hypot(b.x - a.x, b.y - a.y) }))
  const swap = (floor: FloorLook['floor']) => { const was = GROUND.find((g) => g.name === y.name); one({ floor, color: undefined, size: undefined, turn: undefined, grout: undefined, ...(was ? { name: GROUND.find((g) => g.look.floor === floor)?.name ?? y.name } : {}) }) }
  const order = (up: boolean) => edit((p) => { const l = p.yard!.filter((q) => q.id !== y.id), me = p.yard!.find((q) => q.id === y.id)!; p.yard = up ? [...l, me] : [me, ...l] })
  const Dots = ({ label, list, value, onSet }: { label: string; list: string[]; value: string; onSet: (c: string) => void }) => <div><span className="lab">{label}</span><div className="flex flex-wrap gap-2">{list.map((c) => <button key={c} className="sw" data-on={c === value} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => onSet(c)} />)}<input type="color" aria-label={`${label}: any colour`} title="Any colour" value={value} onFocus={() => joinSteps(true)} onBlur={() => joinSteps(false)} onChange={(e) => onSet(e.target.value)} /></div></div>
  return (
    <div className="p-4 pt-5"><h2 className="pr-8 text-[16px] font-semibold leading-tight">{y.name}</h2><p className="mt-0.5 text-[12px] text-muted">{fmtArea(areaOf(outline(y)), u)} of ground outside</p>
      <div className="mt-4 space-y-4">
        <Words label="Name" value={y.name} onSet={(name) => name && one({ name })} />
        {box ? <div className="flex gap-2"><Size label="Width" value={box.w} min={10} onSet={(w) => one({ pts: resizeBox(y.pts, w, box.h) })} /><Size label="Length" value={box.h} min={10} onSet={(h) => one({ pts: resizeBox(y.pts, box.w, h) })} /></div> : null}
        <div><span className="lab">Surface</span><div className="grid grid-cols-4 gap-1.5">{GROUND_KINDS.map((k) => <button key={k} aria-pressed={f.kind === k} className="self-start rounded-[11px] p-[3px] text-center text-[10.5px] leading-tight hover:bg-hover" style={f.kind === k ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => { if (f.kind !== k) swap(k) }}><Patch look={f.kind === k ? y : { floor: k }} /><span className="mt-1 block">{MATERIALS[k as keyof typeof MATERIALS].name}</span></button>)}</div></div>
        <Dots label="Colour" list={m.colours} value={f.c} onSet={(color) => one({ color })} />
        {(m.sizeName || m.second) && <div className="flex gap-2">{m.sizeName && <Size label={m.sizeName} value={f.size} min={2} max={300} onSet={(size) => one({ size })} />}<div className="flex-1"><span className="lab">Direction</span><button className="btn w-full" onClick={() => one({ turn: ((y.turn ?? 0) + 45) % 180 })}><RotateCw size={15} />Turn 45°</button></div></div>}
        <label className="block"><span className="lab">Rounded corners: {fmt(y.round ?? 0, u)}</span><input type="range" className="w-full accent-tape" min={0} max={Math.max(50, Math.round(short / 2))} step={5} value={y.round ?? 0} onPointerDown={() => joinSteps(true)} onPointerUp={() => joinSteps(false)} onChange={(e) => one({ round: Number(e.target.value) || undefined })} /></label>
        <Switch label="Raised" hint="Above the garden, with steps down" on={!!y.raised} onSet={(on) => one(on ? { raised: true, steps: y.steps?.length ? y.steps : [farSide(y.pts, walls)] } : { raised: undefined, high: undefined, count: undefined })} />
        {y.raised && <div className="space-y-3 rounded-[14px] bg-hover p-3">
          <Size label="Height above the garden" value={high} min={1} max={300} onSet={(h) => (y.high === undefined ? edit((p) => { p.raise = h }) : one({ high: h }))} />
          <Switch label="Level with the house" hint={y.high === undefined ? 'The house goes up and down with it' : 'It has a height of its own'} on={y.high === undefined} onSet={(on) => one({ high: on ? undefined : high })} />
          {y.high !== undefined && <Size label="House above the garden" value={drop} max={300} onSet={(h) => edit((p) => { p.raise = h })} />}
          <div><span className="lab">Steps down</span><div className="field flex items-center justify-between !px-1"><button className="icon !h-7 !w-7" aria-label="Fewer steps" disabled={n <= 0} onClick={() => one({ count: n - 1 })}><Minus size={14} /></button><span>{n}</span><button className="icon !h-7 !w-7" aria-label="More steps" disabled={n >= 16} onClick={() => one({ count: n + 1 })}><Plus size={14} /></button></div>
            {high / (n + 1) > 20 ? <p className="mt-1.5 text-[12px] text-warn">Each step is {fmt(high / (n + 1), u)} high. That’s steep: about 15 to 18 cm is comfortable.</p> : <p className="mt-1.5 text-[12px] text-muted">Each step is {fmt(high / (n + 1), u)} high.</p>}</div>
          <div><span className="lab">Click the sides that get steps</span><Sides y={y} onSet={(steps) => one({ steps })} /></div>
        </div>}
        <Switch label="Edging" hint="A kerb round the outside" on={!!y.kerb} onSet={(on) => one({ kerb: on ? KERBS[0] : undefined })} />
        {y.kerb && <Dots label="Edging colour" list={KERBS} value={y.kerb} onSet={(kerb) => one({ kerb })} />}
        <p className="text-[12px] text-muted">Drag it to move it. Drag a side or a corner to reshape it. Double-click a side to add a corner, or a corner to take it out.</p>
        {many && <div className="flex gap-2"><button className="btn flex-1" onClick={() => order(true)}><ArrowUpToLine size={15} />To the top</button><button className="btn flex-1" onClick={() => order(false)}><ArrowDownToLine size={15} />Underneath</button></div>}
        <button className="btn w-full" onClick={() => { const id = uid(); edit((p) => { p.yard!.push({ ...structuredClone(y), id, pts: y.pts.map((q) => ({ x: q.x + 50, y: q.y + 50 })) }) }); set({ sel: { type: 'yard', ids: [id] } }) }}><Copy size={16} />Duplicate</button>
        <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Delete</button>
      </div>
    </div>
  )
}

/** The outline, small: click a side to give it steps, or take them away. */
function Sides({ y, onSet }: { y: Yard; onSet: (s: number[]) => void }) {
  const xs = y.pts.map((p) => p.x), ys = y.pts.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), k = 100 / Math.max(Math.max(...xs) - x0, (Math.max(...ys) - y0) * 1.6, 1), at = y.pts.map((p) => ({ x: (p.x - x0) * k, y: (p.y - y0) * k })), on = new Set(y.steps)
  return <svg viewBox={`-8 -8 ${(Math.max(...xs) - x0) * k + 16} ${(Math.max(...ys) - y0) * k + 16}`} className="mx-auto block h-[96px] w-full"><path d={'M' + at.map((p) => `${p.x} ${p.y}`).join('L') + 'Z'} fill="rgb(var(--shade) / .08)" />
    {at.map((a, n) => { const b = at[(n + 1) % at.length]; return <g key={n} role="button" tabIndex={0} aria-label={`Side ${n + 1}: ${on.has(n) ? 'steps' : 'no steps'}`} className="group cursor-pointer outline-none" onClick={() => onSet(on.has(n) ? [...on].filter((q) => q !== n) : [...on, n])} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSet(on.has(n) ? [...on].filter((q) => q !== n) : [...on, n]) } }}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} /><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on.has(n) ? 'var(--tape)' : 'var(--muted)'} strokeWidth={on.has(n) ? 6 : 2.5} strokeLinecap="round" className="group-hover:opacity-70" /></g> })}</svg>
}

/** A named part of an open room. */
export function ZonePanel({ z, suggest }: { z: Zone; suggest?: () => void }) {
  const u = useStore((s) => s.prefs.unit), furnish = useStore((s) => s.prefs.mode === 'furnish'), { edit } = useStore.getState(), box = boxOf(z.pts)
  const one = (x: Partial<Zone>) => edit((p) => { p.zones = p.zones!.map((q) => (q.id === z.id ? { ...q, ...x } : q)) }), f = z.floor ? finishOf(z as FloorLook) : null, m = f && materialOf(f)
  return (
    <div className="p-4 pt-5"><h2 className="pr-8 text-[16px] font-semibold leading-tight">{z.name}</h2><p className="mt-0.5 text-[12px] text-muted">{fmtArea(areaOf(outline(z)), u)}, part of an open room</p>
      <div className="mt-4 space-y-4">
        <Words label="Name" value={z.name === 'Area' ? '' : z.name} placeholder="Kitchen, TV room…" onSet={(name) => name && one({ name })} />
        {(z.name === 'Area' || !z.name) && <div className="flex flex-wrap gap-1.5">{[...ROOM_NAMES.filter((n) => !n.includes(' and ')), 'TV room'].map((n) => <button key={n} className="rounded-full bg-hover px-2.5 py-1 text-[12px] text-soft hover:text-ink" onClick={() => one({ name: n })}>{n}</button>)}</div>}
        {suggest && kindOf(z.name) && <button className="btn w-full" onClick={suggest}><Armchair size={16} />Suggest furniture for {z.name}</button>}
        {box && <div className="flex gap-2"><Size label="Width" value={box.w} min={10} onSet={(w) => one({ pts: resizeBox(z.pts, w, box.h) })} /><Size label="Length" value={box.h} min={10} onSet={(h) => one({ pts: resizeBox(z.pts, box.w, h) })} /></div>}
        {!furnish && <div><span className="lab">Floor</span><div className="grid grid-cols-4 gap-1.5"><button aria-pressed={!f} className="self-start rounded-[11px] p-[3px] text-center text-[10.5px] leading-tight hover:bg-hover" style={!f ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => one({ floor: undefined, color: undefined, size: undefined, turn: undefined, grout: undefined })}><span className="grid h-[34px] place-items-center rounded-[8px] bg-hover text-muted">–</span><span className="mt-1 block">Same as the room</span></button>
          {(Object.keys(MATERIALS) as (keyof typeof MATERIALS)[]).filter((k) => MATERIALS[k].group !== 'Outside' && MATERIALS[k].group !== 'Garden').map((k) => <button key={k} aria-pressed={f?.kind === k} className="self-start rounded-[11px] p-[3px] text-center text-[10.5px] leading-tight hover:bg-hover" style={f?.kind === k ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => one({ floor: k, color: undefined, size: undefined, turn: undefined, grout: undefined })}><Patch look={f?.kind === k ? (z as FloorLook) : { floor: k }} /><span className="mt-1 block">{MATERIALS[k].name}</span></button>)}</div></div>}
        {f && m && !furnish && <div><span className="lab">Colour</span><div className="flex flex-wrap gap-2">{m.colours.map((c) => <button key={c} className="sw" data-on={c === f.c} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => one({ color: c })} />)}</div></div>}
        <p className="text-[12px] text-muted">Drag it to move it, or its corners to reshape it.</p>
        <button className="btn bad w-full" onClick={removeSelected}><Trash2 size={16} />Remove this area</button>
      </div>
    </div>
  )
}
