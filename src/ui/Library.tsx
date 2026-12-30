import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Pencil, Plus, Ruler, Search } from 'lucide-react'
import { CATALOG, CATEGORIES } from '../model/catalog'
import type { Preset } from '../model/types'
import { fmt } from '../model/units'
import { inside } from '../model/geometry'
import { mayItem } from '../model/modes'
import { forRoom, kindOf, ROOM_NAMES } from '../model/rooms'
import { addSomewhere, layoutOf, startKitchen, useStore } from '../store'
import { places, seatFor, seatsOf, spread } from '../model/seats'
import { isPicture } from '../model/pics'
import { Front, Shape } from '../canvas/Drawing'
import { Switch } from './bits'

/** Lamps look like something from the front, and like a circle from above. */
const LAMPS = new Set(['lamp', 'tlamp', 'tripod', 'arc', 'dlamp', 'pendant', 'pendants', 'dome', 'chandelier', 'sconce'])
const Card = memo(function Card({ p }: { p: Preset }) {
  const unit = useStore((s) => s.prefs.unit), n = useStore((s) => (s.prefs.seats ? seatsOf(p) : 0)), seat = n ? seatFor(p) : null, all = seat ? spread(p, seat, n) : p, m = Math.max(all.w, all.d) * 1.08
  const { set } = useStore.getState(), held = useStore((s) => !!s.carry?.held && s.carry.preset.id === p.id)
  return (
    <div className="group relative">
      <button className="flex w-full flex-col rounded-[14px] p-1.5 text-left hover:bg-hover" aria-pressed={held} style={{ touchAction: 'none', boxShadow: held ? 'inset 0 0 0 2px var(--tape)' : undefined }}
        onPointerDown={(e) => { (document.activeElement as HTMLElement | null)?.blur?.(); if (e.button === 0) { e.preventDefault(); set({ sel: null, carry: { preset: p, sx: e.clientX, sy: e.clientY, live: false } }) } }}
        onClick={(e) => { const c = useStore.getState().carry; if (e.detail && !c?.held) set({ sel: null, carry: { preset: p, sx: e.clientX, sy: e.clientY, live: true, held: true } }) }} // in case the press itself went to closing a suggestion or leaving the search box
        onKeyDown={(e) => { if (e.key === 'Enter') addSomewhere(p, { x: 0, y: 0 }) }}>
        <span className="relative mb-1.5 grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-[10px] p-2" style={{ background: 'var(--thumb)' }}>{isPicture(p.kind) || LAMPS.has(p.kind) ? <span className="absolute inset-2"><Front i={{ ...p, ...p.opt }} /></span> : <svg viewBox={`${-m / 2} ${-m / 2} ${m} ${m}`} className="h-full w-full" aria-hidden><g strokeWidth={m / 150}>{seat && places(p, seat, n).map((q, k) => <g key={k} transform={`translate(${q.x} ${q.y}) rotate(${q.rot})`}><Shape i={seat} /></g>)}<Shape i={{ ...p, ...p.opt }} /></g></svg>}</span>
        <span className="line-clamp-2 text-[12px] font-medium leading-tight">{p.name}</span>
        <span className="mt-0.5 text-[11px] tabular-nums text-muted">{fmt(p.w, unit, false)} × {fmt(isPicture(p.kind) ? p.h : p.d, unit)}</span>
      </button>
      {p.custom && <button className="icon absolute right-2 top-2 !h-7 !w-7 bg-panel" aria-label={`Change ${p.name}`} onClick={() => set({ dialog: 'custom', editing: p })}><Pencil size={13} /></button>}
    </div>
  )
})

const Chairs = () => { const on = useStore((s) => s.prefs.seats); return <div className="px-3 pb-1.5"><Switch label="Tables come with chairs" on={on} onSet={(seats) => useStore.getState().setPrefs({ seats })} /></div> }

export function Library() {
  const mine = useStore((s) => s.mine), shown = useStore((s) => s.prefs.library && s.tool === 'select'), { set } = useStore.getState()
  const [q, setQ] = useState(''), open = useStore((s) => s.section), setOpen = (section: string) => set({ section }), list = useRef<HTMLDivElement>(null)
  // opened from the toolbar: bring that section into view
  useEffect(() => { if (open === 'Stairs') { setQ(''); requestAnimationFrame(() => list.current?.querySelector('[data-section="Stairs"]')?.scrollIntoView({ block: 'start' })) } }, [open, shown])
  const mode = useStore((s) => s.prefs.mode), sort = useStore((s) => s.prefs.sort), byRoom = sort === 'room' && open !== 'Stairs' && mode !== 'build', { setPrefs } = useStore.getState()
  // the room you're busy with: the one that's chosen, or the one the chosen furniture stands in, or the only one there is
  const room = useStore((s) => { const it = s.sel?.type === 'item' ? layoutOf(s.plan).items.find((i) => i.id === s.sel!.ids[0]) : null; return (s.sel?.type === 'room' ? s.geo.rooms.find((r) => r.key === s.sel!.ids[0]) : it ? s.geo.rooms.find((r) => inside(it, r.poly)) : s.geo.rooms.length === 1 ? s.geo.rooms[0] : undefined) })
  const kind = room ? kindOf(room.name) : null
  useEffect(() => { if (sort === 'room' && kind && useStore.getState().sel?.type === 'room') { setOpen(kind); list.current?.scrollTo({ top: 0 }) } }, [kind, room?.key, sort])
  const only = (l: Preset[]) => l.filter((p) => mayItem(mode, p)), build = mode === 'build'
  const all = useMemo(() => only([...mine, ...CATALOG]), [mine, mode])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = words.length ? all.filter((p) => { const t = `${p.name} ${p.tags ?? ''} ${p.cat}`.toLowerCase(); return words.every((w) => t.includes(w)) }) : null
  return (
    <aside inert={!shown} className={`glass absolute bottom-4 left-[76px] top-[76px] flex w-[272px] flex-col rounded-[20px] transition-[transform,opacity,visibility] duration-200 ease-out ${shown ? '' : 'invisible -translate-x-6 opacity-0'}`} aria-label={build ? 'Stairs and pillars' : 'Furniture'}>
      <div className="p-3 pb-2">
        <label className="relative block"><Search size={15} className="absolute left-3 top-[10px] text-muted" /><input className="field !rounded-full !pl-9" placeholder={`Search ${all.length} items`} aria-label="Search furniture" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { setQ(''); e.currentTarget.blur() } }} /></label>
      </div>
      {!build && <div className="mx-3 mb-2 flex rounded-full bg-hover p-0.5" role="tablist" aria-label="Sort furniture">
        {([['type', 'By type'], ['room', 'By room']] as const).map(([m, name]) => <button key={m} role="tab" aria-selected={sort === m} className="pill !h-7 flex-1 !text-[12px]" data-on={sort === m} onClick={() => { setPrefs({ sort: m }); setOpen(m === 'type' ? 'Seating' : kind ?? 'Lounge') }}>{name}</button>)}
      </div>}
      <div ref={list} className="scroll min-h-0 flex-1 px-2 pb-2">
        {found && 'kitchen counter cupboards'.includes(q.trim().toLowerCase()) && q.trim().length > 2 && <button className="btn main mx-1 mb-2 w-[calc(100%-8px)]" onClick={() => startKitchen()}><Ruler size={16} />Fit a kitchen to a wall</button>}
        {found?.some(seatsOf) && <Chairs />}
        {found ? (found.length ? <div className="grid grid-cols-2 gap-1">{found.map((p) => <Card key={p.id} p={p} />)}</div>
          : <p className="px-3 py-4 text-soft">Nothing called “{q}”. Make it yourself with the button below: all you need is its size.</p>)
          : [...(only(mine).length ? ['My furniture'] : []), ...(byRoom ? [...(kind ? [kind] : []), ...ROOM_NAMES.filter((r) => r !== kind)] : CATEGORIES)].map((c) => {
            const list = only(c === 'My furniture' ? mine : byRoom ? forRoom(c) : CATALOG.filter((p) => p.cat === c)), on = open === c
            if (!list.length) return null
            return (
              <section key={c} data-section={c}>
                <button className="flex h-10 w-full items-center justify-between rounded-[12px] px-3 font-medium hover:bg-hover" aria-expanded={on} onClick={() => setOpen(on ? '' : c)}><span className="min-w-0 truncate">{byRoom && c === kind ? <>Suggested for {room!.name}</> : c}</span><span className="flex items-center gap-2 text-[12px] font-normal text-muted">{list.length}<ChevronDown size={15} className={on ? 'rotate-180' : ''} /></span></button>
                {on && c === 'Kitchen' && <button className="btn main mx-1 mb-2 w-[calc(100%-8px)]" onClick={() => startKitchen()}><Ruler size={16} />Fit a kitchen to a wall</button>}
                {on && list.some(seatsOf) && <Chairs />}
                {on && <div className="grid grid-cols-2 gap-1 pb-2">{list.map((p) => <Card key={p.id} p={p} />)}</div>}
              </section>
            )
          })}
      </div>
      {!build && <div className="border-t border-line p-3"><button className="btn w-full" onClick={() => set({ dialog: 'custom', editing: null })}><Plus size={16} />Make your own</button></div>}
    </aside>
  )
}
