import { useMemo } from 'react'
import { create } from 'zustand'
import type { Item, Layout, Plan, Preset, Pt, Sel, Tool, Unit } from './model/types'
import { uid } from './model/types'
import { dist, inside, rotate, solve } from './model/geometry'
import type { Geo } from './model/geometry'
import type { Gap } from './model/edit'
import { removeWalls } from './model/joints'
import { CEILING, backToWall, findIssues, magnet, perchHeight, STANDS } from './model/fit'
import { below, here, removeStorey, SLAB, stairwells, storeys } from './model/storeys'
import { chairsAt, SEAT, seatFor, seatsOf, spread } from './model/seats'
import { isStairs } from './model/stairs'
import type { Issue } from './model/fit'
import { sideAt, swapUnit, WISHES } from './model/kitchen'
import type { Wishes } from './model/kitchen'
import { isStructure, mayItem, mayOpening, mayTool, seen } from './model/modes'
import type { Mode } from './model/modes'
import { mend, emptyPlan, keepPlan, lastPlan, read, write } from './model/plans'

export interface Prefs { unit: Unit; theme: 'dark' | 'light'; magnet: boolean; lockWalls: boolean; dims: boolean; wallT: number; autoUpdate: boolean; library: boolean; panel: 'show' | 'auto'; sort: 'type' | 'room'; mode: Mode; ghosts: boolean; space: boolean; /** say when something doesn't fit */ warn: boolean; names: boolean; wallKind: 'in' | 'yard'; /** which edge of a wall you're measuring as you draw */ measure: 'in' | 'out'; seats: boolean; tall: boolean; /** how much of a split view the plan gets */ splitAt: number; /** the app's icon while it's open. Yellow is the one it's installed with. */ icon: 'yellow' | 'light' | 'orange' | 'navy' }
const defaults: Prefs = { unit: 'cm', theme: 'dark', magnet: true, lockWalls: false, dims: true, wallT: 11, autoUpdate: true, library: true, panel: 'show', sort: 'type', mode: 'all', ghosts: true, space: true, warn: true, names: true, wallKind: 'in', measure: 'in', seats: true, tall: false, splitAt: 0.5, icon: 'yellow' }

interface State {
  plan: Plan; geo: Geo; past: Plan[]; future: Plan[]
  sel: Sel; tool: Tool; view: '2d' | '3d'; /** the plan with 3D next to it */ split: boolean; cam: { x: number; y: number; k: number }
  prefs: Prefs; mine: Preset[]
  dialog: null | 'compare' | 'new' | 'plans' | 'custom' | 'settings' | 'keys' | 'print'; editing: Preset | null; toast: string | null
  /** furniture on its way in. held: it was clicked, so it follows the pointer until the next click. turn: how far it's been turned meanwhile. */
  carry: { preset: Preset; sx: number; sy: number; live: boolean; held?: boolean; turn?: number } | null
  /** a message being pointed at, to show on the plan */
  hint: Issue | null
  /** an open space that was clicked, and what would close it */
  gap: Gap | null
  /** the kitchen being fitted: which room and wall, and what goes in it */
  kitchen: { room: string; n: number; want: Wishes; range?: [number, number] } | null
  /** where to start walking, when that's been pointed out */
  walkAt: Pt | null
  /** the sort of ground that's drawn next */
  ground: string
  focusLen: number; /** which side's length it is */ focusNear: boolean
  /** the side panel is out for now, though it isn't set to stay */
  peek: boolean
  calc: boolean
  /** the layouts being looked at next to each other */
  beside: string[] | null
  /** which step of the tutorial is showing */
  tour: number | null
  /** the end of the wall a measurement in the side panel is about, while you point at it */
  end: 0 | 1 | null
  walking: boolean
  /** walking with the mouse held: there's no cursor to click with, so nothing to click on either */
  held: boolean
  apart: boolean
  /** the open section of the furniture list */
  section: string
  set: (p: Partial<State>) => void
  setPrefs: (p: Partial<Prefs>) => void
  setMine: (m: Preset[]) => void
  /** Change the plan as one undo step. Pass false for the in-between steps of a drag, after a mark(). */
  edit: (fn: (p: Plan) => void, step?: boolean) => void
  items: (fn: (i: Item[]) => Item[], step?: boolean) => void
  mark: () => void
  undo: () => void; redo: () => void
  load: (p: Plan) => void
  say: (t: string) => void
}
/** What's chosen, if it's still there after an undo or redo. */
function still({ sel, plan, geo }: State): Sel {
  if (!sel) return null
  if (sel.type === 'trace') return plan.trace ? sel : null
  if (sel.type === 'zone') return plan.zones?.some((y) => y.id === sel.ids[0]) ? sel : null
  if (sel.type === 'yard') return plan.yard?.some((y) => y.id === sel.ids[0]) ? sel : null
  const there = new Set(sel.type === 'item' ? layoutOf(plan).items.map((i) => i.id) : sel.type === 'wall' ? plan.walls.map((w) => w.id) : sel.type === 'opening' ? plan.openings.map((o) => o.id) : sel.type === 'storey' ? [here(plan).id] : geo.rooms.map((r) => r.key))
  const ids = sel.ids.filter((i) => there.has(i))
  return ids.length ? { ...sel, ids } : null
}
/** Only lets go through what this mode works on, so nothing hidden or out of bounds is ever chosen. */
function allowed(p: Partial<State>, s: State): Partial<State> {
  const m = s.prefs.mode, sel = p.sel, out = { ...p }
  if (m === 'all') return p
  if (p.tool && !mayTool(m, p.tool)) out.tool = 'select'
  if (!sel) return out
  if (sel.type === 'item') { const l = layoutOf(s.plan).items, ids = sel.ids.filter((id) => { const i = l.find((q) => q.id === id); return i && mayItem(m, i) }); out.sel = ids.length ? { type: 'item', ids } : null }
  else if (m === 'furnish') { const o = sel.type === 'opening' && s.plan.openings.find((q) => q.id === sel.ids[0]); if (sel.type !== 'room' && sel.type !== 'zone' && !(o && mayOpening(m, o))) out.sel = null }
  return out
}
const first = lastPlan()
/** While a number is being dragged, all its changes make one undo step: the first change adds it. */
let joining: 'off' | 'first' | 'on' = 'off'
export const joinSteps = (on: boolean) => { joining = on ? 'first' : 'off' }
const newStep = (asked: boolean) => { if (!asked || joining === 'on') return false; if (joining === 'first') joining = 'on'; return true }
let toastTimer = 0, saveTimer = 0

export const useStore = create<State>((set, get) => {
  const put = (plan: Plan, geoToo: boolean, past?: Plan[]) => {
    plan.updated = Date.now()
    set({ plan, ...(geoToo ? { geo: solve(plan), gap: null } : {}), ...(past ? { past, future: [] } : {}) })
    clearTimeout(saveTimer); saveTimer = window.setTimeout(flush, 400)
  }
  const step = () => [...get().past.slice(-99), get().plan]
  const plan = first ?? emptyPlan()
  return {
    plan, geo: solve(plan), past: [], future: [], sel: null, tool: 'select', view: '2d', split: false, cam: { x: 0, y: 0, k: 1 },
    prefs: { ...defaults, ...read('kamer:prefs', {}), panel: 'show' /* there every time you start, hidden only until next time */ }, mine: read('kamer:mine', []), dialog: first ? null : 'new', editing: null, toast: null, carry: null, hint: null, gap: null, kitchen: null, walkAt: null, ground: 'brick', focusLen: 0, focusNear: true, peek: false, calc: false, beside: null, held: false, tour: null, end: null, walking: false, apart: false, section: 'Seating',
    set: (p) => set({ ...((p.sel || p.tool) && !p.gap ? { gap: null } : {}), ...allowed(p, get()) }),
    setPrefs: (p) => { const prefs = { ...get().prefs, ...p }; write('kamer:prefs', prefs); set({ prefs }) },
    setMine: (mine) => { write('kamer:mine', mine); set({ mine }) },
    edit: (fn, s = true) => { const next = structuredClone(get().plan); mend(next); fn(next); put(next, true, newStep(s) ? step() : undefined) },
    items: (fn, s = true) => { const p = get().plan; put({ ...p, layouts: p.layouts.map((l) => (l.id === p.active ? { ...l, items: fn(l.items) } : l)) }, false, newStep(s) ? step() : undefined) },
    mark: () => set({ past: step(), future: [] }),
    undo: () => { const { past, plan: now, future } = get(); if (past.length) { put(past[past.length - 1], true); set({ past: past.slice(0, -1), future: [now, ...future], ...allowed({ sel: still(get()) }, get()) }) } },
    redo: () => { const { past, plan: now, future } = get(); if (future.length) { put(future[0], true); set({ past: [...past, now], future: future.slice(1), ...allowed({ sel: still(get()) }, get()) }) } },
    load: (p) => { flush(); set({ past: [], future: [], sel: null, tool: 'select', beside: null, dialog: null, carry: null, hint: null, kitchen: null }); mend(p); put(p, true); window.dispatchEvent(new Event('kamer:fit')) },
    say: (toast) => { clearTimeout(toastTimer); set({ toast }); toastTimer = window.setTimeout(() => set({ toast: null }), 4000) },
  }
})
let warned = false
/** Keep the plan now, for when the window is about to close. */
export function flush() {
  clearTimeout(saveTimer)
  const { plan, say } = useStore.getState()
  if (!plan.others?.length && !plan.trace && !plan.yard?.length && !plan.zones?.length && !plan.walls.length && plan.layouts.every((l) => !l.items.length)) return
  if (!keepPlan(plan) && !warned) { warned = true; say('This plan can’t be kept here automatically. Use Save to file so you don’t lose it.') }
}
window.addEventListener('pagehide', flush)
window.addEventListener('beforeunload', flush)

export const layoutOf = (p: Plan): Layout => p.layouts.find((l) => l.id === p.active) ?? p.layouts[0]
/** The items this mode shows. */
export const useItems = () => { const items = useStore((s) => layoutOf(s.plan).items), mode = useStore((s) => s.prefs.mode); return useMemo(() => seen(mode, items), [mode, items]) }
const S = () => useStore.getState()
const shownItems = () => { const { plan, prefs } = S(); return seen(prefs.mode, layoutOf(plan).items) }
/** "Layout 2" is the second one already: no need for its number in front as well. */
export const saysNumber = (name: string, n: number) => new RegExp(`(^|\\D)${n}$`).test(name.trim())
/* Going between the layouts of the same rooms */
let before: string | null = null
/** Shows another layout: its name, or its number counted from 0. The view stays where it is. */
export function showLayout(to: string | number, tell = false) {
  const { plan, edit, set, say } = S(), l = typeof to === 'number' ? plan.layouts[to] : plan.layouts.find((q) => q.id === to)
  if (!l) return say(plan.layouts.length < 2 ? 'There’s only one layout so far. Copy it from the layouts button, then flip between the two.' : `There are ${plan.layouts.length} layouts.`)
  if (l.id !== plan.active) { before = plan.active; edit((p) => { p.active = l.id }, false); set({ sel: null, hint: null, kitchen: null }) }
  const n = plan.layouts.indexOf(l) + 1; if (tell) say(saysNumber(l.name, n) ? l.name : `${n}. ${l.name}`)
}
/** Back to the one you were on before, again and again. */
export function flipLayout() {
  const { layouts, active } = S().plan, at = layouts.findIndex((l) => l.id === active), was = layouts.findIndex((l) => l.id === before && l.id !== active)
  showLayout(layouts.length < 2 ? 1 : was >= 0 ? was : (at + 1) % layouts.length, true)
}
/** Which layouts are next to each other: the ones asked for that are still there, filled up to four. */
export const panesOf = (p: Plan, ids: string[] | null): Layout[] => {
  const picked = (ids ?? []).map((id) => p.layouts.find((l) => l.id === id)).filter((l): l is Layout => !!l), rest = p.layouts.filter((l) => !picked.includes(l)).sort((a, b) => Number(b.id === p.active) - Number(a.id === p.active))
  const all = [...picked, ...rest].slice(0, 4); return ids?.length ? all : all.sort((a, b) => p.layouts.indexOf(a) - p.layouts.indexOf(b))
}
export const gridOf = (n: number) => ({ cols: n > 1 ? 2 : 1, rows: n > 2 ? 2 : 1 })
/** Where picture i of n goes, in columns and rows. The last of three stands in the middle of its row. */
export const cellOf = (n: number, i: number) => ({ col: n === 3 && i === 2 ? 0.5 : i % gridOf(n).cols, row: Math.floor(i / gridOf(n).cols) })
/** Which picture is at a spot, given as a part of the whole width and height. -1 beside the last of three. */
export const paneAt = (n: number, x: number, y: number) => { const { cols, rows } = gridOf(n); return Array.from({ length: n }, (_, i) => cellOf(n, i)).findIndex((c) => x * cols >= c.col && x * cols < c.col + 1 && Math.floor(y * rows) === c.row) }
export function toggleBeside() {
  const { plan, beside, set, say, prefs } = S()
  if (beside) return set({ beside: null })
  if (prefs.mode === 'build') return say('Layouts are furniture. Switch to Everything or Furniture.')
  if (plan.layouts.length < 2) return showLayout(1)
  set({ beside: [], tool: 'select', sel: null, carry: null, hint: null, kitchen: null })
}
export function setMode(mode: Mode) {
  const { setPrefs, set, section, sel, tool } = S()
  setPrefs({ mode }); set({ ...(mode === 'build' ? { beside: null } : {}), sel, tool, carry: null, hint: null, kitchen: null, section: mode === 'build' ? 'Stairs' : section === 'Stairs' || section === 'Building parts' ? 'Seating' : section })
}

export const itemFrom = (p: Preset, at: Pt): Item => ({ id: uid(), kind: p.kind, name: p.name, w: p.w, d: p.d, h: p.h, z: p.z ?? 0, color: p.color, rot: 0, x: at.x, y: at.y, ...p.opt })
/** Where a new item would land: against a wall when it's near one. */
export function landing(p: Preset, at: Pt, turn = 0): Item {
  const { geo, prefs, plan, cam } = S(), i = itemFrom(p, at), items = layoutOf(plan).items
  i.rot = ((turn % 360) + 360) % 360
  if (CEILING.has(i.kind)) i.z = Math.max(0, plan.wallH - i.h)
  // with its chairs round it, it's the chairs that come up against things
  const n = prefs.seats ? seatsOf(p) : 0; if (n) Object.assign(i, spread(p, seatFor(p), n))
  if (prefs.magnet) {
    if (!turn && n) Object.assign(i, backToWall(i, geo, i.d / 2) ?? {}) // pushed into a wall: chairs and all, up against it
    else if (!turn && !isStairs(p.kind) && !['rug', 'rrug', 'person', 'round', 'chair', 'office', 'stool', 'highchair', 'umbrella', ...CEILING].includes(p.kind)) Object.assign(i, backToWall(i, geo, i.d / 2 + (p.kind === 'art' ? 150 : 25)) ?? {})
    const m = magnet(i, geo, items, 10 / cam.k); i.x = m.x; i.y = m.y
  }
  i.w = p.w; i.d = p.d; i.z = perchHeight(i, items) ?? (STANDS.has(i.kind) ? 0 : i.z)
  if (isStairs(p.kind) && !p.custom) i.h = plan.wallH + SLAB // up to the next floor
  return i
}
export function addItem(p: Preset, at: Pt, turn = 0) {
  const [i, ...chairs] = landingSet(p, at, turn)
  S().items((l) => (i.h <= 3 ? [i, ...l] : [...l, i, ...chairs]))
  S().set({ sel: { type: 'item', ids: [i.id, ...chairs.map((c) => c.id)] }, tool: 'select' })
}
/** The same, with the chairs that come with a table. */
export function landingSet(p: Preset, at: Pt, turn = 0): Item[] {
  const i = landing(p, at, turn), n = S().prefs.seats ? seatsOf(p) : 0; if (!n) return [i]
  i.group = uid(); return [i, ...chairsAt(i, seatFor(p), n, i.group)]
}
/** Puts this many chairs round a table, in place of the ones it has. change: something else about the table, like its size. */
export function setChairs(id: string, n: number, change: Partial<Item> = {}) {
  const { items, plan, sel, set } = S(), was = layoutOf(plan).items.find((i) => i.id === id); if (!was) return
  const old = was.group ? layoutOf(plan).items.filter((i) => i.group === was.group && SEAT.has(i.kind)) : [], group = was.group ?? uid(), t = { ...was, ...change, group: n || was.group ? group : undefined }, fresh = chairsAt(t, old[0] ?? seatFor(t), n, group).map((c, k) => (old[k] ? { ...old[k], x: c.x, y: c.y, rot: c.rot } : c)), gone = new Set(old.map((i) => i.id))
  items((l) => [...l.filter((i) => !gone.has(i.id)).map((i) => (i.id === id ? t : i)), ...fresh])
  if (sel?.type === 'item' && (sel.ids.length > 1 || !old.length)) set({ sel: { type: 'item', ids: withGroup([id], layoutOf(S().plan).items) } })
}
/** Adds something without being told where: the clear spot nearest the middle of the biggest room, against a wall if it's that sort of thing. */
export function addSomewhere(p: Preset, middle: Pt) {
  const { geo, plan } = S(), items = layoutOf(plan).items, room = [...geo.rooms].sort((a, b) => b.area - a.area)[0], c = room?.label ?? middle
  const spots: Pt[] = [], wells = stairwells(below(plan))
  for (let x = -10; x <= 10; x++) for (let y = -10; y <= 10; y++) { const q = { x: c.x + x * 35, y: c.y + y * 35 }; if (!room || inside(q, room.poly)) spots.push(q) }
  spots.sort((a, b) => dist(a, c) - dist(b, c))
  const clear = p.h <= 3 ? c : spots.find((q) => { const l = landingSet(p, q); if (l.length > 1) l.push({ ...l[0], id: 'all', kind: 'box', ...spread(p, seatFor(p), l.length - 1), group: undefined }); const ids = new Set(l.map((i) => i.id)); return (!room || l.every((i) => inside(i, room.poly))) && !findIssues([...items, ...l], geo, wells).some((n) => (ids.has(n.id) || ids.has(n.other ?? '')) && !(ids.has(n.id) && ids.has(n.other ?? ''))) })
  addItem(p, clear ?? c)
}
let hadLibrary = false
/** The plan on the left and 3D on the right. The furniture list would cover half the plan, so it steps aside until you ask for it. */
export function setSplit(on: boolean) {
  const { split, prefs, set, setPrefs } = S(); if (on === split) return set({ view: '2d' })
  if (on) { hadLibrary = prefs.library; setPrefs({ library: false }) } else if (hadLibrary) setPrefs({ library: true })
  set({ view: '2d', split: on, ...(on ? { beside: null } : {}) }); requestAnimationFrame(() => requestAnimationFrame(() => window.dispatchEvent(new Event('kamer:fit'))))
}
/** Drawing is done on the plan. From 3D that means both next to each other, so you can still see what you had. */
export function toPlan() { if (S().view === '3d') { S().set({ walking: false }); setSplit(true) } }
export function patchItems(ids: string[], fn: (i: Item) => Partial<Item>, step = true) {
  S().items((l) => {
    const now = l.map((i) => (ids.includes(i.id) ? { ...i, ...fn(i) } : i))
    if (!now.some((i, n) => i.h !== l[n].h || i.z !== l[n].z)) return now
    // made higher or lower: what stands on it goes along
    return now.map((i, n) => { if (ids.includes(i.id) || i.z <= 0.5) return i; const was = perchHeight(l[n], l, true); return was !== null && Math.abs(was - i.z) < 1 ? { ...i, z: perchHeight(i, now, true) ?? i.z } : i })
  }, step)
}

export function removeSelected() {
  const { sel, edit, items, set, prefs, say, plan } = S()
  if (!sel) return
  if (sel.type === 'zone') { edit((p) => { p.zones = p.zones?.filter((y) => !sel.ids.includes(y.id)); if (!p.zones?.length) delete p.zones }); return set({ sel: null }) }
  if (prefs.mode === 'furnish' && sel.type !== 'item') { // the building stays, but its curtains can go
    if (sel.type === 'opening' && plan.openings.some((o) => sel.ids.includes(o.id) && o.curtain)) edit((p) => { for (const o of p.openings) if (sel.ids.includes(o.id)) delete o.curtain })
    return
  }
  if (sel.type === 'item') items((l) => l.filter((i) => !sel.ids.includes(i.id) || i.locked))
  if (sel.type === 'storey') {
    if (storeys(plan).length < 2) return say('This is the only floor, so it has to stay.')
    const name = here(plan).name; edit(removeStorey); say(`${name} deleted. Undo brings it back.`)
  }
  if (sel.type === 'yard') edit((p) => { p.yard = p.yard?.filter((y) => !sel.ids.includes(y.id)); if (!p.yard?.length) delete p.yard })
  if (sel.type === 'trace') edit((p) => { delete p.trace })
  if (sel.type === 'opening') edit((p) => { p.openings = p.openings.filter((o) => !sel.ids.includes(o.id)) })
  if (sel.type === 'wall' || sel.type === 'room') {
    if (prefs.lockWalls) return say('The walls are locked. Press L to unlock them.')
    if (sel.type === 'wall') edit((p) => removeWalls(p, sel.ids))
    else { const g = S().geo, r = g.rooms.find((q) => q.key === sel.ids[0]); if (r) { const shared = new Set(g.rooms.filter((q) => q !== r).flatMap((q) => q.edges.map((e) => e.wall))); edit((p) => { removeWalls(p, r.edges.map((e) => e.wall).filter((w) => !shared.has(w))); p.rooms = p.rooms.filter((m) => m.id !== r.metaId) }) } }
  }
  set({ sel: null })
}
/** Starts fitting a kitchen. With a point, along the wall nearest to it. */
export function startKitchen(at?: Pt) {
  const { set, geo, say, prefs } = S(); if (!geo.rooms.length) return say('Draw a room first. Then pick the wall the kitchen stands against.')
  toPlan(); const s = at && sideAt(geo, at, 60); set({ view: '2d', tool: 'kitchen', sel: null, carry: null, kitchen: s ? { room: s.room.key, n: s.n, want: read('kamer:kitchen', WISHES) } : null, peek: prefs.panel !== 'show' })
}
export function putKitchen(fresh: Item[]) {
  const { items, set, say, kitchen } = S(); if (kitchen) write('kamer:kitchen', { ...kitchen.want, left: false, right: false })
  items((l) => [...l, ...fresh]); set({ tool: 'select', kitchen: null, sel: null }); say('The kitchen is in. Click any unit to change it for another.')
}
export function swapSelected(to: string) {
  const { sel, geo, plan, items, set, say } = S(); if (sel?.type !== 'item') return
  const all = layoutOf(plan).items, wells = stairwells(below(plan)), got = swapUnit(all, sel.ids[0], to, (q, but) => !findIssues([...all.filter((i) => !but.includes(i.id)), q], geo, wells).some((n) => n.id === q.id || n.other === q.id))
  if (typeof got === 'string') return say(got)
  items(() => got.items); set({ sel: { type: 'item', ids: [got.id] } })
}
let clip: Item[] = []
export function copySelected() { const { sel, plan } = S(); if (sel?.type === 'item') clip = layoutOf(plan).items.filter((i) => sel.ids.includes(i.id)) }
/** What was copied, less anything this mode keeps out of sight. */
const fitting = (l: Item[]) => { const { prefs, say } = S(), ok = l.filter((i) => mayItem(prefs.mode, i)); if (l.length && !ok.length) say(isStructure(l[0]) ? 'That belongs to the building. Switch to Everything or Structure to paste it.' : 'That’s furniture. Switch to Everything or Furniture to paste it.'); return ok }
export function paste(l = clip) {
  const from = fitting(l); if (!from.length) return
  const fresh = copies(from, { x: 20, y: 20 })
  S().items((l) => [...l, ...fresh]); S().set({ sel: { type: 'item', ids: fresh.map((i) => i.id) } }); clip = clip.length ? fresh : clip
}
export function cutSelected() { copySelected(); if (S().sel?.type === 'item') removeSelected() }
export function selectAll() { const l = shownItems(); S().set({ sel: l.length ? { type: 'item', ids: l.map((i) => i.id) } : null, tool: 'select' }) }
/** Copies with new names, still knowing which of each other they go under. */
export function copies(from: Item[], by: Pt = { x: 0, y: 0 }): Item[] {
  const ids = new Map(from.map((i) => [i.id, uid()])), swap = (l?: string[]) => l?.map((x) => ids.get(x) ?? x)
  const groups = new Map([...new Set(from.flatMap((i) => i.group ?? []))].map((g) => [g, uid()]))
  return from.map((i) => ({ ...i, group: i.group && groups.get(i.group), id: ids.get(i.id)!, x: i.x + by.x, y: i.y + by.y, locked: false, under: swap(i.under), over: swap(i.over) }))
}
/** Puts what was copied with its middle at a point. False when there's nothing copied. */
export function pasteAt(at: Pt): boolean {
  if (!clip.length) return false
  const from = fitting(clip); if (!from.length) return true
  const mid = { x: from.reduce((s, i) => s + i.x, 0) / from.length, y: from.reduce((s, i) => s + i.y, 0) / from.length }, fresh = copies(from, { x: at.x - mid.x, y: at.y - mid.y })
  S().items((l) => [...l, ...fresh]); S().set({ sel: { type: 'item', ids: fresh.map((i) => i.id) }, tool: 'select' }); return true
}
export function duplicate() { const { sel, plan } = S(); if (sel?.type === 'item') paste(layoutOf(plan).items.filter((i) => sel.ids.includes(i.id))) }
/** Turns what's chosen, several things as one about their middle. */
export function turnSelected(by: number) {
  const { sel, plan } = S(); if (sel?.type !== 'item') return
  const l = layoutOf(plan).items.filter((i) => sel.ids.includes(i.id) && !i.locked); if (!l.length) return
  const c = { x: l.reduce((s, i) => s + i.x, 0) / l.length, y: l.reduce((s, i) => s + i.y, 0) / l.length }
  patchItems(l.map((i) => i.id), (i) => { const at = rotate({ x: i.x - c.x, y: i.y - c.y }, by); return { x: c.x + at.x, y: c.y + at.y, rot: (((i.rot + by) % 360) + 360) % 360 } })
}
/** Everything that's in a group with any of these. */
export function withGroup(ids: string[], items: Item[]): string[] { const g = new Set(items.filter((i) => ids.includes(i.id) && i.group).map((i) => i.group)); return g.size ? items.filter((i) => ids.includes(i.id) || g.has(i.group)).map((i) => i.id) : ids }
export function groupSelected() { const { sel, say } = S(); if (sel?.type !== 'item' || sel.ids.length < 2) return say('Choose two or more things to group: Shift+click them, or drag a box round them.'); const group = uid(); patchItems(sel.ids, () => ({ group })); say('Grouped. Double-click one to change it on its own.') }
export function ungroupSelected() { const { sel } = S(); if (sel?.type === 'item') patchItems(sel.ids, () => ({ group: undefined })) }

/** at: where you last clicked on the plan, the room you're busy in. keep: the plan comes back showing what it's told to, not everything. */
export const lastAt: { at: Pt | null; keep: boolean } = { at: null, keep: false }
