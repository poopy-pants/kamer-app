import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, ChevronDown, Columns2, Copy, PencilLine, Plus, SquareSplitHorizontal, Trash2 } from 'lucide-react'
import type { Layout } from '../model/types'
import { uid } from '../model/types'
import { bounds } from '../model/geometry'
import { drawOrder, findIssues, findTight, worth } from '../model/fit'
import { below, stairwells } from '../model/storeys'
import { flipLayout, layoutOf, showLayout, toggleBeside, useStore } from '../store'
import { ItemShape, Rooms, Walls } from '../canvas/Drawing'
import { LOOKS_2D } from '../canvas/look'
import { Dialog } from './bits'

const ALT = /Mac/.test(navigator.userAgent) ? '⌥' : 'Alt+'

/** A new layout for the same rooms: these things again, or nothing yet. */
const more = (copy: boolean) => { const { edit, set } = useStore.getState(); set({ sel: null }); edit((p) => { const l = { id: uid(), name: `Layout ${p.layouts.length + 1}`, items: copy ? structuredClone(layoutOf(p).items).map((i) => ({ ...i, id: uid() })) : [] }; p.layouts.push(l); p.active = l.id }) }

/** A layout in miniature. */
const Mini = memo(function Mini({ l, dark }: { l: Layout; dark: boolean }) {
  const geo = useStore((s) => s.geo), look = LOOKS_2D[dark ? 'dark' : 'light'], b = bounds(geo, l.items) ?? { x: 0, y: 0, w: 400, h: 300 }
  return <svg viewBox={`${b.x - 10} ${b.y - 10} ${b.w + 20} ${b.h + 20}`} className="pointer-events-none h-10 w-14 flex-none" aria-hidden><Walls geo={geo} look={look} />{drawOrder(l.items).map((i) => <ItemShape key={i.id} i={i} look={look} />)}</svg>
})

/** Which layout you're on. Everything else about them is in its menu, which stays open while you click from one to the next. */
export function Layouts() {
  const plan = useStore((s) => s.plan), build = useStore((s) => s.prefs.mode === 'build'), dark = useStore((s) => s.prefs.theme === 'dark'), beside = useStore((s) => !!s.beside), many = plan.layouts.length > 1, { set, say } = useStore.getState(), now = layoutOf(plan)
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!open) return; const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }; window.addEventListener('pointerdown', out, true); window.addEventListener('keydown', out); return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', out) } }, [open])
  if (build) return null
  const row = 'flex h-9 w-full items-center gap-3 rounded-[12px] px-3 text-left hover:bg-hover', key = (k: string) => <kbd className="ml-auto font-sans text-[12px] text-muted">{k}</kbd>, line = <span className="mx-3 my-1 block h-px bg-line" />
  return (
    <div ref={box} className="relative">
      <button className={many || open ? 'pill !h-8 max-w-[190px]' : 'icon !h-8 !w-8'} data-on={open || beside || undefined} aria-haspopup="menu" aria-expanded={open} aria-label={`Layouts: ${now.name}`} title={many ? 'Layouts. X flips between the last two.' : 'Layouts: try the same rooms with different furniture'} onClick={() => setOpen(!open)}><Columns2 size={16} className="flex-none" />{(many || open) && <><span className="truncate">{beside ? 'Side by side' : now.name}</span><ChevronDown size={14} className="flex-none rotate-180" /></>}</button>
      {open && <div className="glass absolute bottom-[48px] left-0 z-30 w-[280px] rounded-[20px] p-2" role="menu" aria-label="Layouts">
        <div className="scroll max-h-[290px]">{plan.layouts.map((l, n) => <button key={l.id} role="menuitemradio" aria-checked={l.id === now.id} className="flex h-[52px] w-full items-center gap-3 rounded-[14px] px-2 text-left hover:bg-hover aria-checked:bg-hover" style={l.id === now.id ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => showLayout(l.id)}><Mini l={l} dark={dark} /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.name}</span><span className="block text-[12px] text-muted">{l.items.length} {l.items.length === 1 ? 'item' : 'items'}</span></span>{many && n < 9 && key(ALT + (n + 1))}</button>)}</div>
        {many && <>{line}
          <button role="menuitem" className={row} onClick={flipLayout}><ArrowLeftRight size={16} className="flex-none opacity-70" />Flip between the last two{key('X')}</button>
          <button role="menuitem" className={row} onClick={() => { setOpen(false); toggleBeside() }}><SquareSplitHorizontal size={16} className="flex-none opacity-70" />{beside ? 'Back to one layout' : 'See them side by side'}{key('Y')}</button></>}
        {line}
        <button role="menuitem" className={row} onClick={() => { more(true); setOpen(false); say('This is a copy. Move things around: the first one stays as it was.') }}><Copy size={16} className="flex-none opacity-70" />Copy this layout</button>
        <button role="menuitem" className={row} onClick={() => { more(false); setOpen(false) }}><Plus size={16} className="flex-none opacity-70" />Start an empty layout</button>
        <button role="menuitem" className={row} onClick={() => { setOpen(false); set({ dialog: 'compare' }) }}><PencilLine size={16} className="flex-none opacity-70" />Rename or delete</button>
      </div>}
    </div>
  )
}

function Card({ l, close }: { l: Layout; close: () => void }) {
  const { plan, geo, prefs } = useStore(), { edit } = useStore.getState(), look = LOOKS_2D.light, on = l.id === plan.active, [name, setName] = useState(l.name)
  const bad = useMemo(() => worth(findIssues(l.items, geo, stairwells(below(plan))), l.items, prefs.warn), [l.items, geo, plan, prefs.warn]), tight = useMemo(() => (prefs.space ? worth(findTight(l.items, geo), l.items, prefs.warn).length : 0), [l.items, geo, prefs.space, prefs.warn]), red = new Set(bad.flatMap((i) => [i.id, i.other ?? '']))
  const b = bounds(geo, l.items) ?? { x: 0, y: 0, w: 400, h: 300 }, n = l.items.length
  return (
    <div className="rounded-[18px] bg-hover p-2.5" style={on ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined}>
      <button className="block w-full overflow-hidden rounded-[12px]" aria-label={`Use ${l.name}`} style={{ background: 'var(--thumb)' }} onClick={() => { showLayout(l.id); close() }}><svg viewBox={`${b.x - 15} ${b.y - 15} ${b.w + 30} ${b.h + 30}`} className="pointer-events-none block h-[190px] w-full p-2"><Rooms geo={geo} k={0.1} at={l.id} />{l.items.filter((i) => i.h <= 3).map((i) => <ItemShape key={i.id} i={i} look={look} />)}<Walls geo={geo} look={look} />{drawOrder(l.items).map((i) => <ItemShape key={i.id} i={i} look={look} bad={red.has(i.id)} />)}</svg></button>
      <div className="mt-2 flex items-center gap-1"><input className="field !bg-transparent !px-1.5 font-medium" aria-label="Layout name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={() => { const t = name.trim(); if (!t) setName(l.name); else if (t !== l.name) edit((p) => { p.layouts.find((q) => q.id === l.id)!.name = t }) }} />
        {plan.layouts.length > 1 && <button className="icon !h-8 !w-8" title={`Delete ${l.name}`} aria-label={`Delete ${l.name}`} onClick={() => { useStore.getState().set({ sel: null }); edit((p) => { p.layouts = p.layouts.filter((q) => q.id !== l.id); if (p.active === l.id) p.active = p.layouts[0].id }) }}><Trash2 size={15} /></button>}</div>
      <p className="px-1.5 text-[12px] text-muted">{n} {n === 1 ? 'item' : 'items'}. {bad.length ? <span className="text-warn">{bad.length} {bad.length === 1 ? 'doesn’t' : 'don’t'} fit.</span> : tight ? `${tight} tight.` : n && prefs.warn ? 'Everything fits.' : ''}</p>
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
