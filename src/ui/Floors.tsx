import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Copy, CopyPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { addStorey, duplicateStorey, goTo, here, MOST, moveStorey, storeys } from '../model/storeys'
import { removeSelected, useStore } from '../store'

/** Which floor of the house you're on. The tab you're on has a menu: its arrow, or a right-click. */
export function Floors({ down }: { down?: boolean }) {
  const plan = useStore((s) => s.plan), sel = useStore((s) => s.sel), fixed = useStore((s) => s.prefs.mode === 'furnish'), { edit, set, say } = useStore.getState()
  const [menu, setMenu] = useState<null | 'add' | 'floor'>(null), [naming, setNaming] = useState(false), box = useRef<HTMLDivElement>(null)
  const all = storeys(plan), now = here(plan), full = all.length >= MOST, i = all.findIndex((s) => s.id === now.id)
  useEffect(() => { if (!menu) return; const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setMenu(null) }; window.addEventListener('pointerdown', out, true); window.addEventListener('keydown', out); return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', out) } }, [menu])
  useEffect(() => { if (fixed) { setMenu(null); setNaming(false) } }, [fixed])
  const go = (id: string) => { if (id !== now.id) edit((p) => goTo(p, id), false); set({ tool: 'select', sel: { type: 'storey', ids: [id] } }) }
  const more = (copy: boolean) => { setMenu(null); edit((p) => addStorey(p, copy)); set({ sel: null }); say(copy ? 'Same walls and windows as the floor below. Change them as you like.' : 'The floor below shows faintly, so you can line things up.') }
  const Row = ({ icon: I, name, off, bad, onClick }: { icon: typeof Plus; name: string; off?: boolean; bad?: boolean; onClick: () => void }) => <button disabled={off} className={`flex h-9 w-full items-center gap-3 rounded-[12px] px-3 text-left hover:bg-hover ${bad ? 'text-warn' : ''}`} onClick={() => { setMenu(null); onClick() }}><I size={16} className="flex-none opacity-70" />{name}</button>
  return (
    <div ref={box} className="relative">
      <div className="flex items-center gap-1" role="tablist" aria-label="Floors">
        {all.map((s) => s.id === now.id && naming
          ? <input key={s.id} autoFocus className="field !h-8 !w-[130px] !rounded-full !px-4" defaultValue={s.name} maxLength={30} aria-label="Floor name" onFocus={(e) => e.target.select()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }} onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== s.name) edit((p) => { p.floor = { id: s.id, level: s.level, name: n } }); setNaming(false) }} />
          : <button key={s.id} role="tab" aria-selected={s.id === now.id} aria-label={s.name} aria-haspopup={s.id === now.id && !fixed ? 'menu' : undefined} title={s.id === now.id && !fixed ? `${s.name}. Click for more.` : s.name}
            className={`grid h-8 w-8 place-items-center rounded-full font-semibold ${s.id === now.id ? 'text-ink' : 'text-muted hover:bg-hover hover:text-ink'}`} style={{ background: s.id === now.id ? 'rgb(var(--shade) / .14)' : undefined, boxShadow: sel?.type === 'storey' && s.id === now.id ? 'inset 0 0 0 2px var(--tape)' : undefined }}
            onClick={() => { const again = s.id === now.id; go(s.id); setMenu(again && !fixed && menu !== 'floor' ? 'floor' : null) }} onDoubleClick={() => { if (!fixed) { setMenu(null); setNaming(true) } }} onContextMenu={(e) => { e.preventDefault(); go(s.id); if (!fixed) setMenu('floor') }}>{s.level === 0 ? 'G' : s.level}</button>)}
        {!fixed && <button className="icon !h-8 !w-8" title="Add a floor" aria-label="Floors menu" aria-haspopup="menu" onClick={() => setMenu(menu === 'add' ? null : 'add')}><Plus size={16} /></button>}
      </div>
      {menu === 'add' && <div className={`glass absolute ${down ? 'top-[48px]' : 'bottom-[48px]'} left-0 z-30 w-[260px] rounded-[20px] p-2`}>
        {full ? <p className="px-3 py-2 text-muted">{MOST} floors is the most a plan can have.</p> : <>
          {all[all.length - 1].walls.length > 0 && <Row icon={Copy} name="Add a floor with the same walls" onClick={() => more(true)} />}
          <Row icon={ArrowUp} name="Add an empty floor above" onClick={() => more(false)} />
        </>}
      </div>}
      {menu === 'floor' && <div className={`glass absolute ${down ? 'top-[48px]' : 'bottom-[48px]'} left-0 z-30 w-[250px] rounded-[20px] p-2`}>
        <p className="px-3 pb-1.5 pt-1 font-semibold">{now.name}</p>
        <Row icon={Pencil} name="Rename" onClick={() => setNaming(true)} />
        <Row icon={CopyPlus} name="Duplicate, with furniture" off={full} onClick={() => { edit(duplicateStorey); set({ sel: { type: 'storey', ids: [here(useStore.getState().plan).id] } }) }} />
        <Row icon={ArrowUp} name="Move up a floor" off={i === all.length - 1} onClick={() => edit((p) => moveStorey(p, 1))} />
        <Row icon={ArrowDown} name="Move down a floor" off={i === 0} onClick={() => edit((p) => moveStorey(p, -1))} />
        <span className="mx-3 my-1 block h-px bg-line" />
        <Row icon={Trash2} name={all.length > 1 ? `Delete ${now.name.toLowerCase()}` : 'Delete (it’s the only floor)'} bad off={all.length < 2} onClick={() => { set({ sel: { type: 'storey', ids: [now.id] } }); removeSelected() }} />
      </div>}
    </div>
  )
}
