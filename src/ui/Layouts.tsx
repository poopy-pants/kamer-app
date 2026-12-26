import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Columns2, Copy, Plus, Trash2 } from 'lucide-react'
import type { Layout } from '../model/types'
import { uid } from '../model/types'
import { bounds } from '../model/geometry'
import { drawOrder, findIssues, findTight } from '../model/fit'
import { below, stairwells } from '../model/storeys'
import { layoutOf, useStore } from '../store'
import { ItemShape, Rooms, Walls } from '../canvas/Drawing'
import { LOOKS_2D } from '../canvas/look'
import { Dialog } from './bits'

const pick = (id: string) => { const { edit, set } = useStore.getState(); edit((p) => { p.active = id }, false); set({ sel: null, hint: null }) }

/** A new layout for the same rooms: these things again, or nothing yet. */
const more = (copy: boolean) => { const { edit, set } = useStore.getState(); set({ sel: null }); edit((p) => { const l = { id: uid(), name: `Layout ${p.layouts.length + 1}`, items: copy ? structuredClone(layoutOf(p).items).map((i) => ({ ...i, id: uid() })) : [] }; p.layouts.push(l); p.active = l.id }) }

/** Which layout you're on, always in sight. Opens a list to flick through, add to and compare. */
export function Layouts({ down }: { down?: boolean }) {
  const plan = useStore((s) => s.plan), build = useStore((s) => s.prefs.mode === 'build'), { set, say } = useStore.getState(), now = layoutOf(plan)
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!open) return; const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }; window.addEventListener('pointerdown', out, true); window.addEventListener('keydown', out); return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', out) } }, [open])
  if (build) return null
  const row = 'flex h-9 w-full items-center gap-3 rounded-[12px] px-3 text-left hover:bg-hover'
  return (
    <div ref={box} className="relative">
      <button className={open ? 'pill max-w-[170px]' : 'icon !flex !h-8 !w-auto min-w-8 items-center justify-center gap-1 !px-2'} data-on={open || undefined} aria-haspopup="menu" aria-expanded={open} aria-label={`Layouts: ${now.name}`} title={`${now.name}. Try the same rooms with different furniture.`} onClick={() => setOpen(!open)}><Columns2 size={16} className="flex-none" />{open ? <span className="truncate">{now.name}</span> : plan.layouts.length > 1 && <span className="font-semibold">{plan.layouts.indexOf(now) + 1}</span>}</button>
      {open && <div className={`glass absolute ${down ? 'top-[48px]' : 'bottom-[48px]'} left-0 z-30 w-[260px] rounded-[20px] p-2`} aria-label="Layouts">
        <div className="scroll max-h-[240px]">{plan.layouts.map((l) => <button key={l.id} role="menuitemradio" aria-checked={l.id === now.id} className={row} onClick={() => pick(l.id)}><Check size={16} className={`flex-none ${l.id === now.id ? 'text-tape' : 'opacity-0'}`} /><span className="min-w-0 flex-1 truncate">{l.name}</span><span className="text-[12px] text-muted">{l.items.length} {l.items.length === 1 ? 'item' : 'items'}</span></button>)}</div>
        <span className="mx-3 my-1 block h-px bg-line" />
        <button className={row} onClick={() => { more(true); setOpen(false); say('This is a copy. Move things around: the first one stays as it was.') }}><Copy size={16} className="flex-none opacity-70" />Copy this layout</button>
        <button className={row} onClick={() => { more(false); setOpen(false) }}><Plus size={16} className="flex-none opacity-70" />Start an empty layout</button>
        <button className={row} onClick={() => { setOpen(false); set({ dialog: 'compare' }) }}><Columns2 size={16} className="flex-none opacity-70" />Compare and rename</button>
      </div>}
    </div>
  )
}

function Card({ l, close }: { l: Layout; close: () => void }) {
  const { plan, geo, prefs } = useStore(), { edit } = useStore.getState(), look = LOOKS_2D.light, on = l.id === plan.active, [name, setName] = useState(l.name)
  const bad = useMemo(() => findIssues(l.items, geo, stairwells(below(plan))), [l.items, geo, plan]), tight = useMemo(() => (prefs.space ? findTight(l.items, geo).length : 0), [l.items, geo, prefs.space]), red = new Set(bad.flatMap((i) => [i.id, i.other ?? '']))
  const b = bounds(geo, l.items) ?? { x: 0, y: 0, w: 400, h: 300 }, n = l.items.length
  return (
    <div className="rounded-[18px] bg-hover p-2.5" style={on ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined}>
      <button className="block w-full overflow-hidden rounded-[12px]" aria-label={`Use ${l.name}`} style={{ background: 'var(--thumb)' }} onClick={() => { pick(l.id); close() }}><svg viewBox={`${b.x - 15} ${b.y - 15} ${b.w + 30} ${b.h + 30}`} className="pointer-events-none block h-[190px] w-full p-2"><Rooms geo={geo} k={0.1} at={l.id} />{l.items.filter((i) => i.h <= 3).map((i) => <ItemShape key={i.id} i={i} look={look} />)}<Walls geo={geo} look={look} />{drawOrder(l.items).map((i) => <ItemShape key={i.id} i={i} look={look} bad={red.has(i.id)} />)}</svg></button>
      <div className="mt-2 flex items-center gap-1"><input className="field !bg-transparent !px-1.5 font-medium" aria-label="Layout name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={() => { const t = name.trim(); if (!t) setName(l.name); else if (t !== l.name) edit((p) => { p.layouts.find((q) => q.id === l.id)!.name = t }) }} />
        {plan.layouts.length > 1 && <button className="icon !h-8 !w-8" title={`Delete ${l.name}`} aria-label={`Delete ${l.name}`} onClick={() => { useStore.getState().set({ sel: null }); edit((p) => { p.layouts = p.layouts.filter((q) => q.id !== l.id); if (p.active === l.id) p.active = p.layouts[0].id }) }}><Trash2 size={15} /></button>}</div>
      <p className="px-1.5 text-[12px] text-muted">{n} {n === 1 ? 'item' : 'items'}. {bad.length ? <span className="text-warn">{bad.length} {bad.length === 1 ? 'doesn’t' : 'don’t'} fit.</span> : tight ? `${tight} tight.` : n ? 'Everything fits.' : ''}</p>
    </div>
  )
}
/** Every layout next to each other, to choose between. */
export function Compare({ close }: { close: () => void }) {
  const layouts = useStore((s) => s.plan.layouts)
  return (
    <Dialog title={layouts.length > 1 ? 'Compare layouts' : 'Try another layout'} wide onClose={close}>
      <p className="mb-4 text-soft">The same rooms with different furniture. Click a picture to work on that one.</p>
      <div className="scroll grid max-h-[58vh] grid-cols-2 gap-3">
        {layouts.map((l) => <Card key={l.id} l={l} close={close} />)}
        <div className="grid min-h-[190px] content-center justify-items-center gap-2 rounded-[18px] border border-dashed border-line p-4"><button className="btn" onClick={() => more(true)}><Copy size={15} />Copy this layout</button><button className="btn" onClick={() => more(false)}><Plus size={16} />Start an empty layout</button></div>
      </div>
    </Dialog>
  )
}
