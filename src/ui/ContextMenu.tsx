import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Opening, Pt } from '../model/types'
import { uid } from '../model/types'
import { clamp, inside, isBent, perp } from '../model/geometry'
import { bendWall, settle } from '../model/edit'
import { detachWall, isLoose, kindOf, makeKind } from '../model/joints'
import { isUnit, UNITS, unitOf } from '../model/kitchen'
import { canHang } from '../model/curtains'
import { seen } from '../model/modes'
import { backToWall, drawOrder, holds, nearestFace, putOver, putUnder, stackAt, touchingItems } from '../model/fit'
import { copySelected, cutSelected, duplicate, groupSelected, layoutOf, paste, patchItems, pasteAt, removeSelected, selectAll, startKitchen, swapSelected, turnSelected, ungroupSelected, useStore, withGroup } from '../store'

export interface MenuAt { x: number; y: number; at: Pt }
type Line = { name: string; keys?: string; bad?: boolean; off?: boolean; do: () => void } | null
const MOD = typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent) ? '⌘' : 'Ctrl+'

/** What you can do with whatever's chosen, where you right-clicked. A null draws a line. */
function lines(at: Pt): Line[] {
  const s = useStore.getState(), { sel, plan, geo, edit, items: change, set, prefs, setPrefs } = s, items = seen(prefs.mode, layoutOf(plan).items)
  const mode = prefs.mode, furnish = mode === 'furnish', build = mode === 'build'
  const locked = () => { if (prefs.lockWalls) s.say('The walls are locked. Press L to unlock them.'); return prefs.lockWalls }
  const place = (kind: 'door' | 'window') => {
    const f = nearestFace(at, geo); if (!f) return
    const w = Math.min(kind === 'door' ? 81 : 120, f.w.total), o: Opening = { id: uid(), wall: f.w.wall.id, kind, pos: clamp(f.w.start + f.s, w / 2, f.w.total - w / 2), w, h: kind === 'door' ? 203 : 120, sill: kind === 'door' ? 0 : 90 }
    edit((p) => { p.openings.push(o) }); set({ sel: { type: 'opening', ids: [o.id] } })
  }
  const indoors = geo.rooms.some((r) => inside(at, r.poly)), walk: Line[] = indoors ? [{ name: 'Walk in from here', do: () => set({ walkAt: at, view: '3d' }) }, { name: 'Name a part of this room', keys: 'A', do: () => set({ tool: 'zone', sel: null }) }] : []
  const del: Line = { name: 'Delete', keys: '⌫', bad: true, do: removeSelected }
  if (sel?.type === 'item') {
    const chosen = items.filter((i) => sel.ids.includes(i.id)), i = chosen[0], out: Line[] = []
    if (chosen.length === 1) {
      const order = drawOrder(items)
      for (const j of touchingItems(i, items).slice(0, 2)) {
        const under = order.indexOf(i) < order.indexOf(j)
        out.push(under ? { name: `Bring on top of ${j.name}`, do: () => change((l) => putOver(l, i.id, j.id)) } : { name: `Go under ${j.name}`, do: () => change((l) => putUnder(l, i.id, j.id)) })
        if (holds(j) && Math.abs(i.z - (j.z + j.h)) > 0.5) out.push({ name: `Stand on ${j.name}`, do: () => patchItems([i.id], () => ({ z: j.z + j.h })) })
      }
      if (i.z > 0.5) out.push({ name: 'Put on the floor', do: () => patchItems([i.id], () => ({ z: 0 })) })
      if (out.length) out.push(null)
    }
    const pile = stackAt(at, items).filter((q) => !sel.ids.includes(q.id)); if (pile.length) out.unshift(...pile.map((q) => ({ name: `Choose ${q.name}`, do: () => set({ sel: { type: 'item', ids: withGroup([q.id], items) } }) })), null)
    if (chosen.length === 1 && isUnit(i) && !i.locked) out.unshift(...UNITS.filter((q) => ['cupboard', 'sink', 'single', 'twin', 'dish', 'stove'].includes(q.id) && q.id !== unitOf(i)).map((q) => ({ name: `Change to a ${q.name.toLowerCase()}`, do: () => swapSelected(q.id) })), null)
    const all = chosen.every((q) => q.locked), grouped = chosen.some((q) => q.group)
    return [...out,
      { name: 'Duplicate', keys: `${MOD}D`, do: duplicate }, { name: 'Copy', keys: `${MOD}C`, do: copySelected }, { name: 'Cut', keys: `${MOD}X`, do: cutSelected }, ...(chosen.length > 1 && !(grouped && new Set(chosen.map((q) => q.group)).size === 1) ? [{ name: 'Group', keys: `${MOD}G`, do: groupSelected }] : []), ...(grouped ? [{ name: 'Ungroup', keys: `⇧${MOD}G`, do: ungroupSelected }] : []), null,
      { name: 'Turn right', keys: 'E', off: all, do: () => turnSelected(90) }, { name: 'Turn left', keys: 'Q', off: all, do: () => turnSelected(-90) },
      { name: 'Back against the wall', keys: 'B', off: all, do: () => patchItems(sel.ids, (q) => (q.locked ? {} : backToWall(q, geo) ?? {})) },
      { name: all ? 'Unlock' : 'Lock in place', do: () => patchItems(sel.ids, () => ({ locked: !all })) },
      ...(prefs.warn ? [chosen.every((q) => q.fine) ? { name: 'Warn if it doesn’t fit', do: () => patchItems(sel.ids, () => ({ fine: undefined })) } : { name: 'Don’t warn about this', do: () => patchItems(sel.ids, () => ({ fine: true })) }] : []), null, { ...del, off: all }]
  }
  if (sel?.type === 'wall') {
    const w = geo.byId.get(sel.ids[0]); if (!w) return []
    const n = perp(w.dir), out = Math.sign(n.x * w.out.x + n.y * w.out.y) || 1, bent = isBent(w.wall)
    const kinds: Line[] = ([['in', 'Make it an ordinary wall'], ['yard', 'Make it a garden wall']] as const).filter(([k]) => k !== kindOf(w.wall)).map(([k, name]) => ({ name, do: () => { if (!locked()) edit((p) => makeKind(p, [w.wall.id], k, prefs.wallT)) } }))
    return [{ name: 'Add a door here', do: () => place('door') }, { name: 'Add a window here', do: () => place('window') }, ...(build ? [] : [{ name: 'Fit a kitchen here', do: () => startKitchen(at) }]), null,
      { name: bent ? 'Make it straight' : 'Curve this wall', do: () => { if (!locked()) edit((p) => bendWall(p, w.wall.id, bent ? 0 : out * 0.2)) } }, ...(isLoose(plan, w.wall.id) ? [] : [{ name: 'Detach it', do: () => { if (!locked()) edit((p) => detachWall(p, w.wall.id)) } }]), null, ...kinds, null, del]
  }
  if (sel?.type === 'zone') return [...walk, null, { ...del, name: 'Remove this area' }]
  if (sel?.type === 'yard') return [{ name: 'Bring to the top', do: () => edit((p) => { const y = p.yard!.find((q) => q.id === sel.ids[0])!; p.yard = [...p.yard!.filter((q) => q !== y), y] }) }, { name: 'Put underneath', do: () => edit((p) => { const y = p.yard!.find((q) => q.id === sel.ids[0])!; p.yard = [y, ...p.yard!.filter((q) => q !== y)] }) }, null, del]
  if (sel?.type === 'opening') {
    const o = plan.openings.find((q) => q.id === sel.ids[0]); if (!o) return []
    const one = (fn: (q: Opening) => void) => () => edit((p) => { fn(p.openings.find((q) => q.id === o.id)!); settle(p) })
    const curtains: Line[] = canHang(o) && !build ? [o.curtain ? { name: 'Take the curtains down', do: one((q) => { delete q.curtain }) } : { name: 'Add curtains', do: one((q) => { q.curtain = { style: 'curtain', open: 0.6, long: true } }) }] : []
    if (furnish) return curtains
    return [...(o.kind === 'door' ? [{ name: 'Hinge on the other side', do: one((q) => { q.hinge = !q.hinge }) }] : []), ...(o.kind === 'door' || o.kind === 'double' ? [{ name: 'Open the other way', do: one((q) => { q.swing = !q.swing }) }, null] : []), ...(curtains.length ? [...curtains, null] : []), del]
  }
  const general: Line[] = build ? [] : [{ name: 'Paste here', keys: `${MOD}V`, do: () => { if (!pasteAt(at)) s.say('Nothing copied yet.') } }, { name: 'Choose all furniture', keys: `${MOD}A`, do: selectAll }, null]
  const add: Line = { name: 'Add furniture', keys: 'F', do: () => setPrefs({ library: true }) }
  if (sel?.type === 'room') return furnish ? [...general, ...walk, add] : [...general, ...walk, { name: 'Change the floor', do: () => set({ peek: true }) }, ...(build ? [] : [add]), null, { ...del, name: 'Delete room' }]
  return [...general, ...(furnish ? [] : [{ name: 'Draw walls', keys: 'W', do: () => set({ tool: 'wall', sel: null }) }, { name: 'Rectangular room', keys: 'R', do: () => set({ tool: 'room', sel: null }) }, null]), { name: 'Undo', keys: `${MOD}Z`, off: !s.past.length, do: s.undo }, { name: 'Redo', keys: `⇧${MOD}Z`, off: !s.future.length, do: s.redo }, null, { name: 'Show everything', keys: '0', do: () => window.dispatchEvent(new Event('kamer:fit')) }]
}

export function ContextMenu({ menu, close }: { menu: MenuAt; close: () => void }) {
  const box = useRef<HTMLDivElement>(null), [list] = useState(() => lines(menu.at)), [pos, setPos] = useState({ left: menu.x, top: menu.y })
  useLayoutEffect(() => { const b = box.current!.getBoundingClientRect(); setPos({ left: Math.min(menu.x, innerWidth - b.width - 8), top: Math.max(8, Math.min(menu.y, innerHeight - b.height - 8)) }); box.current!.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }) }, [menu])
  useEffect(() => {
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => {
      const all = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')], n = all.indexOf(document.activeElement as HTMLElement)
      if (e.key === 'Escape') close()
      else if (e.key === 'ArrowDown') all[(n + 1) % all.length]?.focus()
      else if (e.key === 'ArrowUp') all[(n - 1 + all.length) % all.length]?.focus()
      else if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Tab') return close() // a shortcut: let it through
      else return
      e.preventDefault(); e.stopPropagation()
    }
    window.addEventListener('pointerdown', out, true); window.addEventListener('wheel', out, true); window.addEventListener('blur', close); window.addEventListener('keydown', key, true)
    return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('wheel', out, true); window.removeEventListener('blur', close); window.removeEventListener('keydown', key, true) }
  }, [close])
  return (
    <div ref={box} role="menu" className="glass fixed z-50 min-w-[210px] max-w-[300px] rounded-[16px] p-1.5" style={pos} onContextMenu={(e) => e.preventDefault()}>
      {list.map((l, k) => l === null ? <span key={k} className="mx-2.5 my-1 block h-px bg-line" /> : <button key={k} role="menuitem" disabled={l.off} className={`flex h-8 w-full items-center justify-between gap-6 rounded-[10px] px-2.5 text-left outline-none focus:bg-hover ${l.bad ? 'text-warn' : ''}`} onPointerEnter={(e) => e.currentTarget.focus({ preventScroll: true })} onClick={() => { close(); l.do() }}><span className="truncate">{l.name}</span>{l.keys && <span className="flex-none text-[12px] text-muted">{l.keys}</span>}</button>)}
    </div>
  )
}
