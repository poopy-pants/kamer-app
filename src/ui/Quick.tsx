import type { ReactNode } from 'react'
import { AppWindow, ArrowUpToLine, Blinds, Copy, DoorOpen, FlipHorizontal2, Unlink2, FlipVertical2, Footprints, Group, Pencil, RotateCw, Spline, SquareSplitHorizontal, Trash2 } from 'lucide-react'
import type { Item, Opening, Pt } from '../model/types'
import { uid } from '../model/types'
import { isBent, perp } from '../model/geometry'
import type { WallGeo } from '../model/geometry'
import { bendWall, settle, slot } from '../model/edit'
import { detachWall, isLoose } from '../model/joints'
import { backToWall } from '../model/fit'
import { canHang } from '../model/curtains'
import { ELL } from '../model/parts'
import { isStairs, STAIRS } from '../model/stairs'
import { duplicate, groupSelected, patchItems, removeSelected, turnSelected, useStore } from '../store'

const B = ({ label, onClick, bad, children }: { label: string; onClick: () => void; bad?: boolean; children: ReactNode }) => <div className="has-tip-up relative"><button className={`icon !h-8 !w-8 ${bad ? '!text-warn' : ''}`} aria-label={label} onClick={onClick}>{children}</button><span className="tip-up">{label}</span></div>
const S = 16

/** The few things you'd most want to do with what's chosen, right beside it. */
export function Quick({ items, opening: o, wall: w, room, rename }: { items: Item[]; opening?: Opening; wall?: WallGeo; room?: Pt; rename?: () => void }) {
  const { edit, set, geo, plan, prefs, say } = useStore.getState(), furnish = prefs.mode === 'furnish'
  const bin = <B label="Delete" bad onClick={removeSelected}><Trash2 size={S} /></B>
  if (items.length) {
    const i = items[0], one = items.length === 1, ids = items.map((q) => q.id); if (items.every((q) => q.locked)) return null
    const sided = one && (ELL.has(i.kind) || STAIRS.some((s) => s.kind === i.kind && s.turns))
    return <>
      <B label="Turn it" onClick={() => turnSelected(90)}><RotateCw size={S} /></B>
      {sided && <B label={isStairs(i.kind) ? 'Turn the other way' : 'Corner on the other side'} onClick={() => patchItems(ids, (q) => ({ flip: !q.flip }))}><FlipHorizontal2 size={S} /></B>}
      {one ? <B label="Back against the wall" onClick={() => patchItems(ids, (q) => (q.locked ? {} : backToWall(q, geo) ?? {}))}><ArrowUpToLine size={S} /></B> : <B label="Group" onClick={groupSelected}><Group size={S} /></B>}
      <B label="Duplicate" onClick={duplicate}><Copy size={S} /></B>{bin}
    </>
  }
  if (o) {
    const one = (fn: (q: Opening) => void) => () => edit((p) => { fn(p.openings.find((q) => q.id === o.id)!); settle(p) })
    return <>
      {!furnish && o.kind === 'door' && <B label="Hinge on the other side" onClick={one((q) => { q.hinge = !q.hinge })}><FlipHorizontal2 size={S} /></B>}
      {!furnish && (o.kind === 'door' || o.kind === 'double') && <B label="Open the other way" onClick={one((q) => { q.swing = !q.swing })}><FlipVertical2 size={S} /></B>}
      {!furnish && (o.kind === 'door' || o.kind === 'double') && <B label={o.kind === 'door' ? 'Make it a double door' : 'Make it a single door'} onClick={one((q) => { if (q.kind === 'door') { q.kind = 'double'; q.w = Math.max(q.w, 163) } else { q.kind = 'door'; q.w = 81 } })}><SquareSplitHorizontal size={S} /></B>}
      {canHang(o) && prefs.mode !== 'build' && <B label={o.curtain ? 'Take the curtains down' : 'Add curtains'} onClick={one((q) => { if (q.curtain) delete q.curtain; else q.curtain = { style: 'curtain', open: 0.6, long: true } })}><Blinds size={S} /></B>}
      {!furnish && bin}
    </>
  }
  if (w && !furnish) {
    const put = (kind: 'door' | 'window') => () => edit((p) => { const n: Opening = { id: uid(), wall: w.wall.id, kind, pos: w.total / 2, w: Math.min(kind === 'door' ? 81 : 120, w.total), h: kind === 'door' ? 203 : 120, sill: kind === 'door' ? 0 : 90 }, at = slot(p, n, w.wall.id, w.total / 2); if (at === null) return say('There’s no space left on this wall.'); p.openings.push({ ...n, pos: at }) })
    const n = perp(w.dir), side = Math.sign(n.x * w.out.x + n.y * w.out.y) || 1
    return <><B label="Add a door" onClick={put('door')}><DoorOpen size={S} /></B><B label="Add a window" onClick={put('window')}><AppWindow size={S} /></B>{!prefs.lockWalls && <B label={isBent(w.wall) ? 'Make it straight' : 'Curve it'} onClick={() => edit((p) => bendWall(p, w.wall.id, isBent(w.wall) ? 0 : side * 0.2))}><Spline size={S} /></B>}{!prefs.lockWalls && !isLoose(plan, w.wall.id) && <B label="Detach it, to move it anywhere" onClick={() => { edit((p) => detachWall(p, w.wall.id)); say('It’s loose now. Drag it where you want it, and it joins what it touches.') }}><Unlink2 size={S} /></B>}{bin}</>
  }
  if (room) return <>{rename && <B label="Rename" onClick={rename}><Pencil size={S} /></B>}<B label="Walk in from here" onClick={() => set({ walkAt: room, view: '3d' })}><Footprints size={S} /></B></>
  return null
}
