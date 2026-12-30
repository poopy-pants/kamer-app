import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Item, Opening, Plan, Pt, Sel, Tool } from '../model/types'
import { uid } from '../model/types'
import { add, angleOf, bounds, clamp, cross, dist, dot, fromAngle, gapOf, inside, norm360, perp, rotate, solve, sub, toSegment, touching, unit, meet, isBent } from '../model/geometry'
import type { WallGeo } from '../model/geometry'
import type { Geo } from '../model/geometry'
import { fitRoom, type Fitted } from '../model/beside'
import { setRoom, addLoop, addWall, bendWall, gapAt, holding, slot, moveRoom, nodeAt, roomIsFree } from '../model/edit'
import { carryWall, facesOf, fuse, isCorner, isLoose, joinedTo, pullEnd, slideWall, steady } from '../model/joints'
import { rect } from '../model/plans'
import { backToWall, drawOrder, findIssues, footprint, gaps, leaves, magnet, nearestFace, overlap, perchHeight, stackAt, worth } from '../model/fit'
import { ghosts, issuesIn, mayItem, mayOpening } from '../model/modes'
import { fmt, parse } from '../model/units'
import { ContextMenu } from '../ui/ContextMenu'
import type { MenuAt } from '../ui/ContextMenu'
import { createPortal } from 'react-dom'
import { Quick } from '../ui/Quick'
import { areaOf, corners, dropOf, farSide, GROUND, heart, newYard, outline, yardsOf } from '../model/yard'
import type { Side } from '../model/kitchen'
import { fitKitchen, sideAt, sidesOf, WISHES } from '../model/kitchen'
import { ROOM_NAMES } from '../model/rooms'
import { read, write } from '../model/plans'
import { addItem, copies, landingSet, lastAt, layoutOf, patchItems, useItems, useStore, withGroup } from '../store'
import { ItemShape, Names, path, Rooms, Shape, Sizes, tagBox, tagsOf, Tape, Walls, Yards, Zones } from './Drawing'
import type { Tag } from './Drawing'
import { LOOKS_2D } from './look'
import { useImage } from '../services/images'
import { guards } from '../model/guard'
import { below, stairHoles, stairwells } from '../model/storeys'

type Drag =
  | { t: 'pan'; sx: number; sy: number; x: number; y: number }
  | { t: 'items'; from: Pt; start: Item[]; lead: string; moved: boolean; narrow?: string; /** a second click on the same spot goes to what's underneath */ next?: string; copy?: boolean }
  | { t: 'resize'; sx: number; sy: number; start: Item; off: Pt; moved: boolean }
  | { t: 'rotate'; c: Pt; start: Item[]; a0: number; moved: boolean }
  | { t: 'node'; id: string; end: 'a' | 'b'; plan: Plan; moved: boolean }
  | { t: 'bend'; id: string; from: Pt; plan: Plan; bend: number; moved: boolean }
  | { t: 'wall'; id: string; from: Pt; plan: Plan; geo: Geo; loose: boolean; moved: boolean }
  | { t: 'opening'; id: string; grab: number; moved: boolean; copy?: boolean }
  | { t: 'room'; key: string; from: Pt; plan: Plan; geo: Geo; moved: boolean }
  | { t: 'newwall'; sx: number; sy: number; moved: boolean }
  | { t: 'side'; id: string; n: number; pts: Pt[]; from: Pt; moved: boolean }
  | { t: 'box'; from: Pt; to: Pt; add: string[]; had: boolean; floor: boolean }
  | { t: 'newroom'; raw: Pt; fit?: Fitted; from: Pt; to: Pt }
  | { t: 'newyard'; from: Pt; to: Pt } | { t: 'yard'; id: string; from: Pt; pts: Pt[]; moved: boolean } | { t: 'ynode'; id: string; n: number; pts: Pt[]; moved: boolean }
  | { t: 'cook'; room: string; n: number; from: number; to: number; live: boolean } | { t: 'kend'; end: 0 | 1 }
  | { t: 'tape' } | { t: 'known' }
  | { t: 'trace'; from: Pt; x: number; y: number; moved: boolean }

/** The room with room to spare on every side: panels sit over the canvas, so keep the plan clear of them. */
export const pads = (library: boolean) => ({ l: library ? 372 : 100, r: 44, t: 90, b: 92 })

export function PlanCanvas() {
  const { plan, geo, sel, tool, cam, prefs, carry, hint, gap, kitchen, ground, split } = useStore()
  const { set, edit, items: change, mark, say } = useStore.getState()
  const mode = prefs.mode, furnish = mode === 'furnish', may = (i: Item) => mayItem(mode, i)
  const items = useItems(), all = layoutOf(plan).items, faint = useMemo(() => ghosts(mode, prefs.ghosts, all), [mode, prefs.ghosts, all]), look = LOOKS_2D[prefs.theme], u = prefs.unit, k = cam.k
  const svg = useRef<SVGSVGElement>(null), drag = useRef<Drag | null>(null), space = useRef(false)
  const drawn = useMemo(() => (mode === 'build' ? { ...geo, openings: geo.openings.map((g) => (g.o.curtain ? { ...g, o: { ...g.o, curtain: undefined } } : g)) } : geo), [geo, mode])
  const [, redraw] = useState(0), bump = useCallback(() => redraw((n) => n + 1), [])
  const [mouse, setMouse] = useState<Pt>({ x: 0, y: 0 }), [free, setFree] = useState(false)
  const [guides, setGuides] = useState<[Pt, Pt][]>([]), [hold, setHold] = useState(false)
  const [chain, setChain] = useState<Pt[]>([]), [typed, setTyped] = useState({ len: '', ang: '' })
  const [tape, setTape] = useState<[Pt, Pt] | null>(null)
  const [known, setKnown] = useState<[Pt, Pt] | null>(null), [real, setReal] = useState(''), realBox = useRef<HTMLInputElement>(null)
  const photo = useImage(plan.trace?.img), under = useMemo(() => { const s = below(plan); return s ? { geo: solve(s), wells: stairwells(s), holes: stairHoles(s), lower: s } : null }, [plan.others, plan.floor])
  const drawing = tool === 'wall' || tool === 'room' || tool === 'yard' || tool === 'zone', ground2 = tool === 'yard' || tool === 'zone', [square, setSquare] = useState(false), made = useRef<Sel>(null)
  const zones = plan.zones ?? [], yards = yardsOf(plan), [ring, setRing] = useState<Pt[]>([]), ringNow = useRef<Pt[]>([]); ringNow.current = ring
  const [client, setClient] = useState<{ x: number; y: number; over: boolean } | null>(null)
  const [naming, setNaming] = useState<{ key: string; zone?: boolean } | null>(null)
  const [menu, setMenu] = useState<MenuAt | null>(null), closeMenu = useCallback(() => setMenu(null), [])
  const lenBox = useRef<HTMLInputElement>(null)
  const issues = useMemo(() => { const l = [...items, ...faint]; return worth(issuesIn(mode, findIssues(l, geo, under?.wells), l), l, prefs.warn) }, [items, faint, mode, geo, under, prefs.warn])
  const bad = useMemo(() => new Set(issues.flatMap((i) => [i.id, i.other ?? ''])), [issues])
  const picked = sel?.type === 'item' ? items.filter((i) => sel.ids.includes(i.id)) : []

  /** While drawing, Shift keeps to straight lines and 45°, and Alt ignores everything there is to snap to. Otherwise Shift ignores it. */
  const hold2 = (e: { shiftKey: boolean; altKey: boolean }) => { const t = useStore.getState().tool, d = t === 'wall' || t === 'room' || t === 'yard' || t === 'zone'; setFree(d ? e.altKey : e.shiftKey); setSquare(d && e.shiftKey) }
  const world = useCallback((e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current!.getBoundingClientRect(), c = useStore.getState().cam
    return { x: (e.clientX - r.left - c.x) / c.k, y: (e.clientY - r.top - c.y) / c.k }
  }, [])
  const zoomAt = useCallback((px: number, py: number, f: number) => {
    const c = useStore.getState().cam, nk = clamp(c.k * f, 0.08, 8)
    set({ cam: { k: nk, x: px - ((px - c.x) * nk) / c.k, y: py - ((py - c.y) * nk) / c.k } })
  }, [set])
  /** Shows the whole plan. With a point: that too, with space around it to go on drawing. */
  const fit = useCallback((to?: Pt) => {
    const r = svg.current?.getBoundingClientRect()
    if (!r?.width) return
    const s = useStore.getState(), wide = r.width > 760
    const idle = s.tool === 'select', pad = wide ? pads(idle && s.prefs.library) : { l: s.split ? 112 : 40, r: s.split ? 58 : 40, t: 84, b: 92 }, out = s.tool === 'yard'
    if (out) pad.b = 190
    const tr = s.plan.trace, all = bounds(s.geo, [...layoutOf(s.plan).items, ...corners(yardsOf(s.plan)), ...(tr && !s.geo.walls.length ? [{ x: tr.x, y: tr.y, w: tr.w * 0.72, d: tr.h * 0.72 }] : [])]) ?? { x: -250, y: -200, w: 500, h: 400 }
    const x0 = Math.min(all.x, to?.x ?? all.x), y0 = Math.min(all.y, to?.y ?? all.y), b = { x: x0, y: y0, w: Math.max(all.x + all.w, to?.x ?? -Infinity) - x0, h: Math.max(all.y + all.h, to?.y ?? -Infinity) - y0 }
    if (out) { const m = Math.max(b.w, b.h) * 0.35; b.x -= m; b.y -= m; b.w += m * 2; b.h += m * 2 } // space around the house to draw in
    if (to) { const m = Math.max(b.w, b.h, 300) * 0.35; b.x -= m; b.y -= m; b.w += m * 2; b.h += m * 2 }
    const aw = r.width - pad.l - pad.r, ah = r.height - pad.t - pad.b
    const nk = clamp(Math.min(aw / (b.w + 40), ah / (b.h + 40)), 0.08, 3)
    set({ cam: { k: nk, x: pad.l + aw / 2 - (b.x + b.w / 2) * nk, y: pad.t + ah / 2 - (b.y + b.h / 2) * nk } })
  }, [set])

  useLayoutEffect(() => { if (lastAt.keep) lastAt.keep = false; else fit() }, [fit])
  /** Brings furniture into view, clear of the panels, and rings it for a moment. The zoom only changes when it's too small to see or too big to fit. */
  const [ring2, setRing2] = useState<{ pts: Pt[]; n: number } | null>(null)
  useEffect(() => {
    let raf = 0, late = 0
    const go = (e: Event) => {
      const s = useStore.getState(), r = svg.current?.getBoundingClientRect(), i = layoutOf(s.plan).items.find((q) => q.id === (e as CustomEvent<string>).detail); if (!r?.width || !i) return
      const pts = footprint(i).flat(), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), big = Math.max(x1 - x0, y1 - y0, 1), c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
      const pad = r.width > 760 ? pads(s.prefs.library) : { l: s.split ? 112 : 40, r: 40, t: 84, b: 92 }, aw = r.width - pad.l - pad.r, ah = r.height - pad.t - pad.b, from = s.cam
      const most = Math.min(aw / (x1 - x0 + 60), ah / (y1 - y0 + 60)), k = clamp(big * from.k < 70 ? Math.min(130 / big, most) : Math.min(from.k, most), 0.08, 8)
      const sx = c.x * from.k + from.x, sy = c.y * from.k + from.y, hw = ((x1 - x0) / 2) * from.k + 24, hh = ((y1 - y0) / 2) * from.k + 24
      clearTimeout(late); setRing2({ pts, n: Date.now() }); late = window.setTimeout(() => setRing2(null), 1500)
      if (k === from.k && sx - hw >= pad.l && sx + hw <= r.width - pad.r && sy - hh >= pad.t && sy + hh <= r.height - pad.b) return // it's in view already
      const to = { k, x: pad.l + aw / 2 - c.x * k, y: pad.t + ah / 2 - c.y * k }, t0 = performance.now(), quick = matchMedia('(prefers-reduced-motion: reduce)').matches; let mine = from
      cancelAnimationFrame(raf)
      const step = (t: number) => {
        if (useStore.getState().cam !== mine) return // you moved it yourself
        const f = quick ? 1 : Math.min(1, Math.max(0, t - t0) / 320), q = 1 - (1 - f) ** 3, kk = from.k * (to.k / from.k) ** q, mx = sx + (pad.l + aw / 2 - sx) * q, my = sy + (pad.t + ah / 2 - sy) * q
        mine = f === 1 ? to : { k: kk, x: mx - c.x * kk, y: my - c.y * kk }; set({ cam: mine }); if (f < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    window.addEventListener('kamer:show', go); return () => { window.removeEventListener('kamer:show', go); cancelAnimationFrame(raf); clearTimeout(late) }
  }, [set])
  useEffect(() => {
    const el = svg.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect(), c = useStore.getState().cam
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY, -60, 60) * 0.01))
      else set({ cam: { ...c, x: c.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: c.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) } })
    }
    const refit = () => fit()
    const zoom = (e: Event) => { const r = el.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, (e as CustomEvent).detail) }
    const key = (e: KeyboardEvent) => {
      hold2(e)
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select, [role=dialog]')
      if (e.code === 'Space' && !typing) { if (e.type === 'keydown') e.preventDefault(); space.current = e.type === 'keydown'; setHold(space.current) }
      if (e.type === 'keydown' && e.key === 'Enter' && !typing && ringNow.current.length > 2) window.dispatchEvent(new Event('kamer:ring'))
      if (e.type === 'keydown' && e.key === 'Escape') { setTape(null); setRing([]); if (drag.current?.t === 'box' || drag.current?.t === 'newroom' || drag.current?.t === 'newyard') { drag.current = null; bump() } }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('kamer:fit', refit); window.addEventListener('kamer:zoom', zoom)
    window.addEventListener('keydown', key); window.addEventListener('keyup', key)
    return () => { el.removeEventListener('wheel', wheel); window.removeEventListener('kamer:fit', refit); window.removeEventListener('kamer:zoom', zoom); window.removeEventListener('keydown', key); window.removeEventListener('keyup', key) }
  }, [fit, zoomAt, set, bump])

  // tools stay on until you put them down; then the last thing made is chosen, ready to change
  useEffect(() => { if (tool !== 'select') return; const m = made.current; made.current = null; const s = useStore.getState(); if (m && !s.sel && (m.type === 'opening' ? s.plan.openings : s.plan.yard ?? []).some((q) => q.id === m.ids[0])) set({ sel: m }) }, [tool, set])
  /* Drawing walls */
  useEffect(() => { setRing([]); setChain([]); setTyped({ len: '', ang: '' }); setKnown(null); setReal('') }, [tool, plan.floor?.id])
  useEffect(() => { if (chain.length) lenBox.current?.focus() }, [chain.length])
  const step = k > 1.6 ? 1 : 5, snap = (n: number, s = step) => (free ? Math.round(n) : Math.round(n / s) * s)
  const tol = 14 / k
  const garden = prefs.wallKind === 'yard', wallT = garden ? 22 : prefs.wallT
  /** Everything a wall can be level with: corners, and the far side of every wall too, so thickness counts. */
  const marks = (): Pt[] => [...plan.nodes, ...geo.walls.filter((w) => !w.curved).flatMap((w) => [w.quad[2], w.quad[3]])]
  /** An existing corner, or a spot along a wall (mid), close to the pointer. */
  const catchPoint = (p: Pt): (Pt & { mid?: WallGeo }) | null => {
    const n = [...plan.nodes, ...chain.slice(0, 1), ...(under?.geo.nodes.values() ?? [])].filter((q) => dist(q, p) < tol).sort((a, b) => dist(a, p) - dist(b, p))[0]
    if (n) return { x: n.x, y: n.y }
    // anywhere on a wall counts, not only its inside face
    let best: (Pt & { mid?: WallGeo }) | null = null, d = tol * 1.3
    for (const w of geo.walls) {
      if (w.curved) continue
      const s = toSegment(p, w.a, w.b), off = inside(p, w.quad) ? 0 : Math.min(s.d, toSegment(p, w.quad[3], w.quad[2]).d); if (off >= d) continue
      d = off; if (dist(s.at, w.a) < tol) { best = { x: w.a.x, y: w.a.y }; continue } if (dist(s.at, w.b) < tol) { best = { x: w.b.x, y: w.b.y }; continue }
      // in line with the middle of a wall on the other side, so the two carry straight on through
      const here = dot(sub(s.at, w.a), w.dir), on = nearestBy(geo.walls.filter((v) => !v.curved && v !== w && Math.abs(dot(v.dir, w.dir)) < 0.02).map((v) => dot(sub(add(v.a, v.out, v.wall.t / 2), w.a), w.dir)).filter((q) => q > tol && q < w.len - tol), (q) => Math.abs(q - here), tol)
      best = { ...add(w.a, w.dir, on ?? here), mid: w }
    }
    return best
  }
  /** The run of walls being drawn: which they are, and which side the thickness is on, going the way it's drawn. Unknown until the first corner, unless you chose. rev: one that was drawn the other way. */
  const run = useRef<{ ids: string[]; flip?: boolean; keep?: boolean; rev?: string; chosen?: boolean }>({ ids: [] })
  const [flipped, setFlipped] = useState(false) // the thickness on the other side than it would be
  const last = chain[chain.length - 1] as Pt | undefined, before = chain[chain.length - 2] as Pt | undefined
  /** How much wall there is to get through, going this way from a spot on its inside face. */
  const skinAt = (p: Pt, d: Pt, house = false) => Math.max(0, ...geo.walls.filter((w) => !w.curved && !(house && w.wall.low) && dot(d, w.out) > 0.05 && [-0.5, 0.5].some((o) => inside(add(add(p, d, 1), perp(d), o), w.quad))).map((w) => w.wall.t / dot(d, w.out)))
  const aim = (mouse: Pt) => {
    if (tool !== 'wall') return null
    const caught = catchPoint(mouse)
    if (!last) {
      const at = caught ?? { x: snap(mouse.x), y: snap(mouse.y) }, lines: Pt[] = []
      if (!caught && !free) for (const ax of ['x', 'y'] as const) { const q = nearestBy(marks(), (n) => Math.abs(n[ax] - mouse[ax]), tol); if (q) { at[ax] = q[ax]; lines.push(q) } }
      return { at: { x: at.x, y: at.y }, len: 0, ang: 0, corner: null as number | null, caught: !!caught, mid: caught?.mid, lines }
    }
    const back = before ? angleOf(sub(before, last)) : null
    const L = parse(typed.len, u), A = typed.ang.trim() === '' ? NaN : Number(typed.ang.replace(',', '.').replace('°', ''))
    const settles = (a: number) => [Math.round(a / 45) * 45, ...(back === null ? [] : [Math.round((a - back) / 45) * 45 + back])].some((q) => Math.abs(turn(q, a)) < 7)
    // onto a wall at nearly a right angle: make it a right angle, which the wall ahead below takes care of
    if (caught && !(caught.mid && settles(angleOf(sub(caught, last)))) && !free && L === null && Number.isNaN(A) && (!square || Math.abs(turn(angleOf(sub(caught, last)) * 1, Math.round(angleOf(sub(caught, last)) / 45) * 45)) < 0.6)) { const v = sub(caught, last); if (len2(v) > 1) return finish(caught, true, [], caught.mid) }
    const v = sub(mouse, last)
    // Shift: only straight, square and 45°. Without it, any angle, settling on those when it's close
    const raw = angleOf(v), near45 = [Math.round(raw / 45) * 45, ...(back === null ? [] : [Math.round((raw - back) / 45) * 45 + back])].sort((a, b) => Math.abs(turn(a, raw)) - Math.abs(turn(b, raw)))[0]
    let ang = square ? near45 : free ? raw : Math.abs(turn(near45, raw)) < 7 ? near45 : Math.round(raw)
    if (!Number.isNaN(A)) ang = back === null ? -A : back + (turn(angleOf(v), back) >= 0 ? A : -A)
    const d = fromAngle(ang)
    // out through a wall: the length counts from the face you see, not from inside it
    const skin = chain.length === 1 ? skinAt(last, d) : 0
    let l = (L ?? Math.max(step, snap(dot(v, d) - skin))) + skin
    // a wall straight ahead: stop on it
    if (L === null && !free) {
      let hit: number | null = null, onto: WallGeo | undefined
      for (const w of geo.walls) { if (w.curved) continue; const e = sub(w.b, w.a), c = cross(d, e); if (Math.abs(c) < 1e-6) continue; const q = sub(w.a, last), t = cross(q, e) / c, s = cross(q, d) / c; if (t > 1 && s > -0.01 && s < 1.01 && Math.abs(t - dot(v, d)) < tol * 1.6 + w.wall.t && (hit === null || Math.abs(t - dot(v, d)) < Math.abs(hit - dot(v, d)))) { hit = t; onto = s * w.len > 1 && (1 - s) * w.len > 1 ? w : undefined } }
      if (hit !== null) return finish(add(last, d, hit), true, [], onto)
    }
    // stop level with another corner, the one the outline started from first, so it closes square
    const corners = [chain[0], ...marks()].filter((q) => dot(sub(q, last), d) > 5)
    if (L === null && !free) { const q = nearestBy(corners, (n) => Math.abs(dot(sub(n, last), d) - dot(v, d)), tol * 1.3); if (q) l = dot(sub(q, last), d) }
    const level = corners.filter((q) => Math.abs(dot(sub(q, last), d) - l) < 0.3 && dist(q, add(last, d, l)) > 1)
    return finish(add(last, d, l), false, level.slice(0, 1))
    function finish(at: Pt, c: boolean, lines: Pt[] = [], mid?: WallGeo) {
      const ang = angleOf(sub(at, last!)), way = fromAngle(ang), skin = (chain.length === 1 ? skinAt(last!, way) : 0) + (c ? skinAt(at, { x: -way.x, y: -way.y }) : 0)
      return { at: { x: at.x, y: at.y }, mid, len: Math.max(0, dist(at, last!) - skin), ang: norm360(-ang), corner: back === null ? null : Math.abs(turn(ang, back)), caught: c, lines }
    }
  }
  const endAt = useStore((s) => s.end), twoSizes = tool === 'select' && sel?.type === 'wall' && sel.ids.length === 1 && !!geo.byId.get(sel.ids[0]) && !geo.byId.get(sel.ids[0])!.curved
  const next = aim(mouse)
  /** Where the wall will stand. The line you draw is the edge you measure, and the thickness is on its other side. */
  const lay = (to: NonNullable<typeof next>) => {
    if (!last) return null
    const a = last, b = to.at, t = wallT, d = unit(sub(b, a)), n = perp(d), q = run.current, done = (flip: boolean) => { const o = flip ? t : -t; return { a, b, flip, quad: [a, b, add(b, n, o), add(a, n, o)] } }
    if (q.flip !== undefined) return done(q.flip)
    if (chain.length === 1) {
      // in line with a wall that's there already, also one across the wall it starts from: on the same side as that. Otherwise as if the room is on the right
      const far = Math.max(3, skinAt(add(a, d, -60), d) + 3), behind = (s: number) => [0.25, 0.5, 0.75].reduce((c, f) => c + [add(add(a, d, -3), n, s * t * f), add(add(a, d, -far - 25), n, s * t * f), add(add(b, d, 3), n, s * t * f)].filter((p) => geo.walls.some((w) => Math.abs(cross(w.dir, d)) < 0.05 && inside(p, w.quad))).length, 0)
      const r = behind(1), l = behind(-1), flip = r === l ? prefs.measure === 'out' : r > l
      return done(flip !== flipped)
    }
    const c = before ? cross(unit(sub(a, before)), d) : 0
    return done(Math.abs(c) < 0.05 ? !!q.keep : (c < 0) !== (prefs.measure === 'out'))
  }
  const laid = tool === 'wall' && next && last && (next.len > 1 || next.caught) ? lay(next) : null
  /** Puts the thickness on the other side: of the wall being drawn, and of the ones it carries on from. */
  const swapSide = useRef(() => {}); swapSide.current = () => {
    const q = run.current; if (chain.length < 2 || !laid) return setFlipped(!flipped)
    const flip = !laid.flip; q.flip = q.keep = flip; q.chosen = true
    edit((p) => { for (const w of p.walls) if (q.ids.includes(w.id)) { delete w.as; w.flip = !w.flip } })
  }
  useEffect(() => { const go = () => swapSide.current(); window.addEventListener('kamer:side', go); return () => window.removeEventListener('kamer:side', go) }, [])
  useEffect(() => setFlipped(false), [tool, prefs.measure])

  /** What the wall or room being drawn right now would run into. */
  const struck = (() => {
    const g = drag.current, lines: [Pt, Pt][] = []
    if (tool === 'wall' && last && next && next.len > 1) lines.push([last, next.at])
    if (g?.t === 'newroom') { const a = g.from, c = g.to; if (Math.abs(a.x - c.x) > 1 && Math.abs(a.y - c.y) > 1) { const q = [a, { x: c.x, y: a.y }, c, { x: a.x, y: c.y }]; q.forEach((p, i) => lines.push([p, q[(i + 1) % 4]])) } }
    if (!lines.length) return new Set<string>()
    const thick = lines.map(([a, b]) => { const n = perp(unit(sub(b, a))); return [add(a, n, 1), add(b, n, 1), add(b, n, -1), add(a, n, -1)] })
    return new Set([...items, ...faint].filter((i) => prefs.warn && !i.fine && i.h > 3 && footprint(i).some((f) => thick.some((q) => overlap(f, q) > 0.6))).map((i) => i.id))
  })()
  const red = (i: Item) => bad.has(i.id) || struck.has(i.id)

  const place = (click?: Pt, solo = false) => {
    if (click && last && !typed.len && dist(click, last) * k < 9) return setChain([]) // the same spot again: that's the end of it
    const next = aim(click ?? mouse)
    if (!next) return
    if (typed.len && parse(typed.len, u) === null) return say('That length isn’t a size. Try 320, 3.2 m or 10\'6".')
    if (!last) {
      // from the loose end of a wall: carry on from it, so the corner comes out clean
      const n = next.caught && !next.mid ? plan.nodes.find((q) => dist(q, next.at) < 0.5) : undefined, at = n ? plan.walls.filter((w) => w.a === n.id || w.b === n.id) : [], w = at.length === 1 && !isBent(at[0]) ? at[0] : null, other = w && plan.nodes.find((q) => q.id === (w.a === n!.id ? w.b : w.a))
      if (w && other) {
        const ids = joinedTo(plan, w.id).filter((id) => !geo.byId.get(id)?.rooms), rev = w.b !== n!.id, flip = rev ? !w.flip : !!w.flip, open = ids.length === 1 && !!w.as
        run.current = { ids, keep: flip, flip: open ? undefined : flip, rev: rev ? w.id : undefined, chosen: !open }; return setChain([{ x: other.x, y: other.y }, next.at])
      }
      run.current = { ids: [] }; return setChain([next.at])
    }
    if (dist(next.at, last) < 1) return setChain([])
    const l = lay(next)!, at = l.b, q = run.current, t = wallT, turned = before && chain.length > 1 && Math.abs(cross(unit(sub(last, before)), unit(sub(at, last)))) > 0.05
    if (chain.length === 1 && flipped) { q.flip = l.flip; q.chosen = true }
    const closes = chain.length > 1 && dist(at, chain[0]) < 0.5
    const joins = closes || next.caught || plan.nodes.some((n) => dist(n, at) < 0.5)
    edit((p) => steady(p, () => {
      // the first corner shows which way the room is, for the walls before it too. The line that was measured stays put
      if (turned && q.flip === undefined) for (const w of p.walls) if (q.ids.includes(w.id)) { if (l.flip !== (q.rev === w.id)) w.flip = true; else delete w.flip }
      // a garden wall stops against the outside of the house, and leaves the house's own walls whole
      const way = unit(sub(l.b, l.a)), a = garden ? add(l.a, way, skinAt(l.a, way, true)) : l.a, b = garden ? add(l.b, way, -skinAt(l.b, { x: -way.x, y: -way.y }, true)) : l.b
      const id = addWall(p, nodeAt(p, a, 0.5), nodeAt(p, b, 0.5), t, l.flip, garden ? 180 : undefined); if (id) { q.ids.push(id); if (!q.chosen) p.walls.find((w) => w.id === id)!.as = prefs.measure }
    }))
    if (turned && q.flip === undefined) q.flip = l.flip
    q.keep = l.flip
    setTyped({ len: '', ang: '' })
    if (joins || solo) { setChain([]); const r = useStore.getState().geo.rooms.length; if (r > geo.rooms.length) say('Room closed.') }
    else {
      setChain([...chain, at])
      const r = svg.current!.getBoundingClientRect(), x = at.x * k + cam.x, y = at.y * k + cam.y
      // near the edge: move along, at the same zoom, so there's room to go on
      const mx = Math.min(260, r.width / 3), my = Math.min(220, r.height / 3)
      if (x < 130 || y < 110 || x > r.width - 110 || y > r.height - 110) set({ cam: { ...cam, x: cam.x + clamp(x, mx, r.width - mx) - x, y: cam.y + clamp(y, my, r.height - my) - y } })
    }
  }

  /** The room being drawn, fitted to the walls that are there already. */
  const roomFrom = (raw: Pt, p: Pt, square: boolean): Extract<Drag, { t: 'newroom' }> => {
    const f = fitRoom(raw, p, free ? [] : [...geo.walls, ...(under?.geo.walls ?? [])], tol, prefs.wallT, (v) => snap(v), square), left = p.x < raw.x, up = p.y < raw.y
    return { t: 'newroom', raw, fit: f, from: { x: left ? f.x1 : f.x0, y: up ? f.y1 : f.y0 }, to: { x: left ? f.x0 : f.x1, y: up ? f.y0 : f.y1 } }
  }
  /* Doors and windows */
  const hang = (kind: 'door' | 'window', mouse: Pt): { o: Opening; c: Pt } | null => {
    const f = nearestFace(mouse, geo)
    if (!f || f.d > 40 / k + 12) return null
    const w = Math.min(kind === 'door' ? 81 : 120, f.w.total)
    const pos = clamp(snap(f.w.start + f.s), w / 2, f.w.total - w / 2)
    return { c: f.at, o: { id: 'new', wall: f.w.wall.id, kind, pos, w, h: kind === 'door' ? 203 : 120, sill: kind === 'door' ? 0 : 90 } }
  }
  /* The ground outside */
  const yardSnap = (p: Pt, but?: string): Pt => {
    if (free) return { x: Math.round(p.x), y: Math.round(p.y) }
    const near = nearestBy([...geo.walls.flatMap((w) => w.quad), ...yards.filter((y) => y.id !== but).flatMap((y) => y.pts), ...zones.filter((y) => y.id !== but).flatMap((y) => y.pts), ...geo.rooms.flatMap((r) => (r.poly.length < 24 ? r.poly : [])), ...ring], (q) => dist(q, p), tol); if (near) return { x: near.x, y: near.y }
    let best: Pt | null = null, d = tol * 0.8
    for (const w of geo.walls) if (!w.curved) for (const [a, b] of [[w.quad[0], w.quad[1]], [w.quad[3], w.quad[2]]]) { const s = toSegment(p, a, b); if (s.d < d) { d = s.d; best = s.at } }
    if (best) return best
    const at = { x: snap(p.x, 10), y: snap(p.y, 10) }, from = ring[ring.length - 1]
    if (from && square) { const v = sub(p, from), a = Math.round(angleOf(v) / 45) * 45, d = fromAngle(a), l = snap(dot(v, d), 10); return add(from, d, l) }
    if (from) for (const ax of ['x', 'y'] as const) for (const q of [from, ring[0]]) if (Math.abs(q[ax] - p[ax]) < tol) { at[ax] = q[ax]; break }
    return at
  }
  const putYard = (pts: Pt[]) => {
    setRing([])
    if (tool === 'zone') { const z = { id: uid(), name: 'Area', pts }; edit((p) => { p.zones = [...(p.zones ?? []), z] }); return set({ tool: 'select', sel: { type: 'zone', ids: [z.id] }, peek: true }) } // it needs a name first
    const y = newYard(GROUND.find((g) => g.id === ground) ?? GROUND[0], pts); if (y.raised) y.steps = [farSide(pts, geo.walls.flatMap((w) => w.quad))]
    edit((p) => { p.yard = [...(p.yard ?? []), y] }); made.current = { type: 'yard', ids: [y.id] };
  }
  const closeRing = useRef(() => {}); closeRing.current = () => { if (ring.length > 2) putYard(ring) }
  useEffect(() => { const f = () => closeRing.current(); window.addEventListener('kamer:ring', f); return () => window.removeEventListener('kamer:ring', f) }, [])
  const setPts = (id: string, pts: Pt[], step = false) => edit((p) => { p.zones = p.zones?.map((y) => (y.id === id ? { ...y, pts } : y)); p.yard = p.yard?.map((y) => (y.id === id ? { ...y, pts } : y)) }, step)
  /** Steps are counted by side, so an extra corner, or one less, moves them along. */
  const shiftSteps = (id: string, at: number, by: 1 | -1) => edit((p) => { const y = p.yard?.find((q) => q.id === id); if (y?.steps) y.steps = [...new Set(y.steps.map((e) => (e > at || (by < 0 && e === at) ? Math.max(0, e + by) : e)))] }, false)
  const reach = ground2 ? yardSnap(mouse) : null, selYard = tool !== 'select' ? undefined : sel?.type === 'yard' ? yards.find((y) => y.id === sel.ids[0]) : sel?.type === 'zone' ? zones.find((y) => y.id === sel.ids[0]) : undefined

  /* A kitchen, shown along the wall that's been picked, or the one the pointer is near */
  const near = tool === 'kitchen' && !kitchen ? sideAt(geo, mouse, 90) : null, cook = drag.current?.t === 'cook' ? { room: geo.rooms.find((r) => r.key === (drag.current as { room: string }).room), n: drag.current.n } : kitchen ? { room: geo.rooms.find((r) => r.key === kitchen.room), n: kitchen.n } : near
  const pull = drag.current?.t === 'cook' ? drag.current : null, wallSide = (key: string, n: number) => { const r = geo.rooms.find((q) => q.key === key); return r && sidesOf(r)[n] }
  /** How far along the wall, stopping at its ends and at doors and windows. */
  const cookAt = (s: Side, p: Pt) => { const x = dot(sub(p, s.a), s.t), marks = [0, s.len, ...geo.openings.filter((g) => toSegment(g.c, s.a, s.b).d < 30).flatMap((g) => { const c = dot(sub(g.c, s.a), s.t); return [c - g.o.w / 2, c + g.o.w / 2] })]; return clamp((free ? null : nearestBy(marks, (m) => Math.abs(m - x), tol)) ?? snap(x), 0, s.len) }
  const range = pull?.live ? ([Math.min(pull.from, pull.to), Math.max(pull.from, pull.to)] as [number, number]) : kitchen?.range
  const cooking = useMemo(() => (tool === 'kitchen' && cook?.room ? fitKitchen(geo, cook.room, cook.n, all, kitchen?.want ?? read('kamer:kitchen', WISHES), range).items : []), [tool, cook?.room, cook?.n, kitchen?.want, range?.[0], range?.[1], geo, all])

  const over = (at: Pt) => geo.openings.some((g) => inside(at, gapOf(g, g.o.w, 6)) || leaves(g).some((l) => toSegment(at, l.hinge, l.open).d < 5))
  const ghost = (tool === 'door' || tool === 'window') && !drag.current && !over(mouse) ? hang(tool, mouse) : null

  const hit = (e: React.PointerEvent) => {
    const el = e.target as Element, get = (n: string) => el.closest(`[data-${n}]`)?.getAttribute(`data-${n}`) ?? null
    return { item: get('item'), wall: get('wall'), opening: get('opening'), room: get('room'), name: get('name'), size: get('size'), node: get('node'), ground: get('ground'), tag: get('tag'), spin: get('spin'), bend: get('bend'), rs: get('rs'), yard: get('yard'), ynode: get('ynode'), ymid: get('ymid'), zone: get('zone'), kend: get('kend') }
  }
  const down = (e: React.PointerEvent) => {
    if (e.button === 0) lastAt.at = world(e)
    set({ peek: false })
    if (e.ctrlKey && e.button === 0 && MAC) return // that's a right-click on a Mac
    if (tool === 'wall') e.preventDefault() // keep the length box ready for typing
    else (document.activeElement as HTMLElement | null)?.blur?.()
    const p = world(e)
    if (e.button === 1 || space.current) { drag.current = { t: 'pan', sx: e.clientX, sy: e.clientY, x: cam.x, y: cam.y }; svg.current!.setPointerCapture(e.pointerId); return }
    if (e.button !== 0) return
    if (carry?.held) { addItem(carry.preset, p, carry.turn); return set({ carry: e.shiftKey ? carry : null }) } // Shift keeps hold of it, to put down more
    svg.current!.setPointerCapture(e.pointerId)
    if (tool === 'kitchen') { const end = hit(e).kend; if (end && kitchen) { drag.current = { t: 'kend', end: Number(end) as 0 | 1 }; return } const s = sideAt(geo, p, 90); if (!s) return say('Start close to a wall, on the inside of the room.'); const at = cookAt(s.side, p); drag.current = { t: 'cook', room: s.room.key, n: s.n, from: at, to: at, live: false }; return bump() }
    if (ground2) { const at = yardSnap(p); setMouse(p); if (ring.length) { if (ring.length > 2 && dist(at, ring[0]) < 0.5) return putYard(ring); if (dist(at, ring[ring.length - 1]) > 1) setRing([...ring, at]); return } drag.current = { t: 'newyard', from: at, to: at }; return bump() }
    if (tool === 'wall') { setMouse(p); if (!chain.length) drag.current = { t: 'newwall', sx: e.clientX, sy: e.clientY, moved: false }; return place(p) }
    if (tool === 'room') { drag.current = { t: 'newroom', raw: p, from: p, to: p }; return bump() }
    if (tool === 'scale') { drag.current = { t: 'known' }; setReal(''); return setKnown([p, p]) }
    if (tool === 'tape') { const at = tapeSnap(p); drag.current = { t: 'tape' }; return setTape([at, at]) }
    if (tool === 'door' || tool === 'window') {
      const old = hit(e).opening, g = old && geo.openings.find((q) => q.o.id === old); if (g) { made.current = { type: 'opening', ids: [old] }; set({ sel: made.current, peek: true }); drag.current = { t: 'opening', id: old, grab: dot(sub(p, g.c), g.w.dir), moved: false, copy: false }; return } // one that's there already
      const ghost = hang(tool, p)
      if (!ghost) return say(geo.walls.length ? `Click a wall to put the ${tool} there.` : 'Draw a room first, then add doors and windows to its walls.')
      const o = { ...ghost.o, id: uid() }
      edit((pl) => { pl.openings.push(o) }); made.current = { type: 'opening', ids: [o.id] }; return set({ sel: made.current, peek: true })
    }
    const lead = useStore.getState().sel, moving = lead?.type === 'trace' && !plan.trace?.locked
    const h = moving ? {} as ReturnType<typeof hit> : hit(e) // while the photo is picked, dragging moves the photo and nothing else
    if ((h.rs || h.spin) && e.altKey && picked[0]) { h.item = picked[0].id; h.rs = h.spin = null } // Alt always means a copy
    if (h.ynode && selYard) { drag.current = { t: 'ynode', id: selYard.id, n: Number(h.ynode), pts: selYard.pts, moved: false }; return }
    if (h.ymid && selYard) { drag.current = { t: 'side', id: selYard.id, n: Number(h.ymid), pts: selYard.pts, from: p, moved: false }; return }
    if (furnish) { h.yard = null; h.wall = h.size = h.node = h.bend = null; const o = geo.openings.find((q) => q.o.id === h.opening)?.o; if (!o || !mayOpening(mode, o)) h.opening = null } // the building stays put
    if (h.rs && picked[0]) { const [sx, sy] = h.rs.split(',').map(Number); const s = picked[0], q = rotate(sub(p, s), -s.rot); drag.current = { t: 'resize', sx, sy, start: s, off: { x: sx ? q.x - (sx * s.w) / 2 : 0, y: sy ? q.y - (sy * s.d) / 2 : 0 }, moved: false }; return }
    if (h.spin) { const c = middle(picked); drag.current = { t: 'rotate', c, start: picked.filter((i) => !i.locked), a0: angleOf(sub(p, c)), moved: false }; return }
    if (h.bend && !prefs.lockWalls) { drag.current = { t: 'bend', id: h.bend, from: p, plan, bend: plan.walls.find((w) => w.id === h.bend)?.bend ?? 0, moved: false }; return }
    if (h.node && !prefs.lockWalls) { drag.current = { t: 'node', id: sel!.ids[0], end: h.node as 'a' | 'b', plan, moved: false }; return }
    if (h.item) {
      let ids = lead?.type === 'item' ? lead.ids : [], narrow: string | undefined, next: string | undefined
      // what's chosen stays chosen when it's under something else, so you can drag it from there
      if (!(e.shiftKey || e.metaKey || e.ctrlKey) && picked.length) { const pile = stackAt(p, items.filter(may)), mine = pile.find((i) => i.id === h.item && ids.includes(i.id)) ?? pile.find((i) => ids.includes(i.id)); if (mine) { h.item = mine.id; const n = pile.findIndex((i) => i === mine), rest = [...pile.slice(n + 1), ...pile.slice(0, n)].find((i) => !ids.includes(i.id)); next = rest?.id } }
      if (e.shiftKey || e.metaKey || e.ctrlKey) { const all = withGroup([h.item], items); ids = ids.includes(h.item) ? ids.filter((i) => !all.includes(i)) : [...ids, ...all] }
      else if (!ids.includes(h.item)) ids = withGroup([h.item], items)
      else if (ids.length > 1) narrow = h.item
      ids = ids.filter((id) => items.some((i) => i.id === id && may(i)))
      set({ sel: ids.length ? { type: 'item', ids } : null })
      if (ids.includes(h.item)) drag.current = { t: 'items', from: p, start: items.filter((i) => ids.includes(i.id) && (e.altKey || !i.locked)), lead: h.item, moved: false, narrow, next, copy: e.altKey }
      return
    }
    if (h.size) return set({ sel: { type: 'wall', ids: [h.size] }, focusLen: Date.now(), focusNear: (e.target as Element).closest('[data-face]')?.getAttribute('data-face') !== 'far', peek: true })
    if (h.opening) { const g = geo.openings.find((q) => q.o.id === h.opening)!; set({ sel: { type: 'opening', ids: [h.opening] } }); if (!furnish) drag.current = { t: 'opening', id: h.opening, grab: dot(sub(p, g.c), g.w.dir), moved: false, copy: e.altKey }; return }
    if (h.wall) { set({ sel: { type: 'wall', ids: [h.wall] }, focusLen: 0 }); if (!prefs.lockWalls) drag.current = { t: 'wall', id: h.wall, from: p, plan, geo, loose: isLoose(plan, h.wall), moved: false }; return }
    // the name of what's chosen is its handle
    const grip = nameAt(p); if (grip && grip.key === main && !(furnish && grip.yard) && !(h.item || h.opening || h.wall || h.size || h.node || h.rs || h.spin || h.bend)) { if (grip.yard) { h.yard = grip.key; h.tag = '1' } else if (grip.zone) { h.zone = grip.key; h.tag = '1' } else h.name = grip.key }
    if (h.name) { set({ sel: { type: 'room', ids: [h.name] } }); if (!prefs.lockWalls && !furnish) drag.current = { t: 'room', key: h.name, from: p, plan, geo, moved: false }; return }
    if (h.ground) { set({ sel: { type: 'yard', ids: [h.ground] }, peek: true }); const y = yards.find((q) => q.id === h.ground)!; drag.current = { t: 'yard', id: y.id, from: p, pts: y.pts, moved: false }; return }
    if (h.yard && h.tag) { set({ sel: { type: 'yard', ids: [h.yard] } }); const y = yards.find((q) => q.id === h.yard)!; drag.current = { t: 'yard', id: y.id, from: p, pts: y.pts, moved: false }; return }
    if (h.zone && h.tag) { set({ sel: { type: 'zone', ids: [h.zone] } }); const z = zones.find((q) => q.id === h.zone)!; drag.current = { t: 'yard', id: z.id, from: p, pts: z.pts, moved: false }; return }
    const tr = plan.trace
    if (lead?.type === 'trace' && tr && !tr.locked) { const q = rotate(sub(p, tr), -tr.rot); if (Math.abs(q.x) < tr.w / 2 && Math.abs(q.y) < tr.h / 2) { drag.current = { t: 'trace', from: p, x: tr.x, y: tr.y, moved: false }; return } }
    if ((h.zone ?? h.yard) && selYard?.id === (h.zone ?? h.yard)) { drag.current = { t: 'yard', id: selYard.id, from: p, pts: selYard.pts, moved: false }; return }
    drag.current = { t: 'box', had: !!sel, floor: !e.shiftKey && !!(h.room ?? h.yard ?? h.zone), from: p, to: p, add: e.shiftKey && lead?.type === 'item' ? lead.ids : [] }
    if (!e.shiftKey) set({ sel: null, gap: null })
  }
  const tapeSnap = (p: Pt): Pt => {
    if (free) return p
    const pts = [...geo.walls.flatMap((w) => w.quad), ...items.flatMap((i) => footprint(i).filter((f) => f.length === 4).flat())]
    const n = pts.filter((q) => dist(q, p) < tol).sort((a, b) => dist(a, p) - dist(b, p))[0]
    if (n) return n
    let best: Pt | null = null, d = tol * 0.7
    for (const poly of [...geo.walls.map((w) => w.quad), ...items.flatMap(footprint)]) poly.forEach((a, i) => { const s = toSegment(p, a, poly[(i + 1) % poly.length]); if (s.d < d) { d = s.d; best = s.at } })
    return best ?? p
  }
  const move = (e: React.PointerEvent) => {
    const p = world(e), g = drag.current
    hold2(e)
    if (!g) { if (tool !== 'select') setMouse(p); return }
    const first = () => { if ('moved' in g && !g.moved) { g.moved = true; mark() } }
    switch (g.t) {
      case 'pan': set({ cam: { ...cam, x: g.x + e.clientX - g.sx, y: g.y + e.clientY - g.sy } }); break
      case 'items': {
        const by = sub(p, g.from)
        if (!g.moved && len2(by) * k < 3) return
        const fresh = !g.moved && g.copy ? copies(g.start) : null
        first()
        if (fresh) { // Alt: leave the original where it is and take a copy along
          g.lead = fresh[Math.max(0, g.start.findIndex((i) => i.id === g.lead))].id; g.start = fresh; g.narrow = undefined
          change((l) => [...l, ...fresh], false); set({ sel: { type: 'item', ids: fresh.map((i) => i.id) } })
        }
        const lead0 = g.start.find((i) => i.id === g.lead) ?? g.start[0]
        if (!lead0) return
        const rest = items.filter((i) => !g.start.some((s) => s.id === i.id))
        let at: Pt = { x: Math.round(lead0.x + by.x), y: Math.round(lead0.y + by.y) }, lines: [Pt, Pt][] = []
        if (prefs.magnet && !e.shiftKey) { const m = magnet({ ...lead0, x: lead0.x + by.x, y: lead0.y + by.y }, geo, rest, 9 / k); if (m.lines.length) at = m; lines = m.lines }
        // a picture goes from wall to wall, and turns to face the room
        const hung = lead0.kind === 'art' && g.start.length === 1 && prefs.magnet && !e.shiftKey ? backToWall({ ...lead0, x: lead0.x + by.x, y: lead0.y + by.y }, geo, 120) : null
        if (hung) { setGuides([]); change((l) => l.map((i) => (i.id === lead0.id ? { ...i, ...hung } : i)), false); break }
        setGuides(lines)
        const d = sub(at, lead0)
        change((l) => l.map((i) => { const s = g.start.find((q) => q.id === i.id); if (!s) return i; const n = { ...i, x: s.x + d.x, y: s.y + d.y }; const stood = perchHeight(s, rest, true), on = s.z > 0.5 && stood !== null && Math.abs(stood - s.z) < 1; n.z = perchHeight(n, rest, on) ?? (on ? 0 : i.z); return n }), false)
        break
      }
      case 'resize': {
        const s = g.start, q = sub(rotate(sub(p, s), -s.rot), g.off), ax = (-g.sx * s.w) / 2, ay = (-g.sy * s.d) / 2 // the opposite side stays where it is
        first()
        let w = g.sx ? Math.max(2, Math.round(g.sx * (q.x - ax))) : s.w, d = g.sy ? Math.max(2, Math.round(g.sy * (q.y - ay))) : s.d
        if (e.shiftKey) { const f = Math.max(g.sx ? w / s.w : 0, g.sy ? d / s.d : 0); w = Math.round(s.w * f * 10) / 10; d = Math.round(s.d * f * 10) / 10 }
        const at = add(s, rotate({ x: g.sx ? ax + (g.sx * w) / 2 : 0, y: g.sy ? ay + (g.sy * d) / 2 : 0 }, s.rot))
        change((l) => l.map((i) => (i.id === s.id ? { ...i, w, d, x: at.x, y: at.y } : i)), false)
        break
      }
      case 'rotate': {
        first()
        let by = angleOf(sub(p, g.c)) - g.a0
        const r0 = g.start[0].rot
        // freely, settling on square when it's close; Shift goes in 15° steps, as in other design tools
        const to = r0 + by, square = Math.round(to / 90) * 90
        by = (e.shiftKey ? Math.round(to / 15) * 15 : prefs.magnet && Math.abs(to - square) < 2.5 ? square : Math.round(to)) - r0
        change((l) => l.map((i) => { const s = g.start.find((q) => q.id === i.id); if (!s || s.locked) return i; const at = add(g.c, rotate(sub(s, g.c), by)); return { ...i, x: at.x, y: at.y, rot: Math.round(norm360(s.rot + by) * 10) / 10 } }), false)
        break
      }
      case 'node': {
        first()
        const w0 = g.plan.walls.find((q) => q.id === g.id)!, id = w0[g.end], both = e.altKey || isCorner(g.plan, g.id, g.end)
        let at = both ? { x: snap(p.x), y: snap(p.y) } : { ...p }; const lines: [Pt, Pt][] = []
        if (!e.shiftKey && both) for (const n of g.plan.nodes) if (n.id !== id) { if (Math.abs(n.x - p.x) < tol * 0.7) { at.x = n.x; lines.push([n, at]) } if (Math.abs(n.y - p.y) < tol * 0.7) { at.y = n.y; lines.push([n, at]) } }
        setGuides(lines)
        edit((pl) => { pl.nodes = structuredClone(g.plan.nodes); pl.openings = structuredClone(g.plan.openings); pl.walls = structuredClone(g.plan.walls)
          if (e.altKey) holding(pl, () => Object.assign(pl.nodes.find((n) => n.id === id)!, at)) // everything that's joined there, at any angle
          else pullEnd(pl, g.id, g.end, at, { reach: tol, step, free: e.shiftKey }) }, false)
        break
      }
      case 'bend': {
        const w = geo.byId.get(g.id)
        if (!w) return
        first()
        let bend = g.bend + dot(sub(p, g.from), perp(w.dir)) / w.len
        if (!e.shiftKey) { if (Math.abs(bend) * w.len * k < 7) bend = 0; if (Math.abs(Math.abs(bend) - 0.5) * w.len * k < 7) bend = Math.sign(bend) * 0.5 }
        edit((pl) => { pl.walls = structuredClone(g.plan.walls); pl.openings = structuredClone(g.plan.openings); bendWall(pl, g.id, bend) }, false)
        break
      }
      case 'wall': {
        const w = g.geo.byId.get(g.id)
        if (!w) return
        if (g.loose) { // not joined to anything: anywhere you like
          const by = sub(p, g.from); if (!g.moved && len2(by) * k < 4) return
          first(); edit((pl) => { pl.nodes = structuredClone(g.plan.nodes); pl.openings = structuredClone(g.plan.openings); pl.walls = structuredClone(g.plan.walls); carryWall(pl, g.id, { x: snap(by.x), y: snap(by.y) }, { reach: tol, step, free: e.shiftKey }) }, false); break
        }
        const n = perp(w.dir), far = dot(sub(p, g.from), n), near = g.geo.walls.filter((q) => q.wall.id !== g.id && !q.curved && Math.abs(cross(q.dir, w.dir)) < 0.01).flatMap((q) => [q.quad[0], q.quad[3]]), was = { a: g.plan.nodes.find((q) => q.id === w.wall.a)! }
        const level = free ? null : nearestBy(near.map((q) => dot(sub(q, was.a), n)).flatMap((o) => [o, o - dot(w.out, n) * w.wall.t]), (o) => Math.abs(o - far), tol * 0.7), by = level ?? snap(far)
        if (!g.moved && Math.abs(dot(sub(p, g.from), n)) * k < 4) return
        first()
        edit((pl) => { pl.nodes = structuredClone(g.plan.nodes); pl.openings = structuredClone(g.plan.openings); pl.walls = structuredClone(g.plan.walls); slideWall(pl, g.id, { x: n.x * by, y: n.y * by }) }, false)
        break
      }
      case 'opening': {
        const f = nearestFace(p, geo)
        if (!f) return
        const id = !g.moved && g.copy ? uid() : null
        first()
        if (id) { edit((pl) => { pl.openings.push({ ...pl.openings.find((q) => q.id === g.id)!, id }) }, false); g.id = id; set({ sel: { type: 'opening', ids: [id] } }) }
        edit((pl) => {
          const o = pl.openings.find((q) => q.id === g.id)!
          if (f.w.wall.id !== o.wall) { if (f.d * k > 26 || f.w.total < o.w) return; const s = slot(pl, o, f.w.wall.id, f.w.start + f.s); if (s === null) return; o.pos = s; o.wall = f.w.wall.id; g.grab = 0 }
          const L = f.w.total
          let pos = snap(f.w.start + f.s - g.grab)
          if (!e.shiftKey && Math.abs(pos - L / 2) < 8 / k) pos = L / 2
          o.pos = slot(pl, o, o.wall, pos) ?? clamp(pos, o.w / 2, L - o.w / 2)
        }, false)
        break
      }
      case 'room': {
        const r = g.geo.rooms.find((q) => q.key === g.key)!, raw = sub(p, g.from)
        if (!g.moved && len2(raw) * k < 4) return
        if (!roomIsFree(g.geo, r)) { drag.current = null; return say('This room shares a wall with another one, so they stay together.') }
        first()
        const by = { x: snap(raw.x), y: snap(raw.y) }
        if (!e.shiftKey) {
          const box = (q: typeof r) => { const xs = q.poly.map((a) => a.x), ys = q.poly.map((a) => a.y); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] }
          const me = box(r), t = prefs.wallT
          for (const [ax, i0] of [['x', 0], ['y', 2]] as const) {
            let best = 12 / k
            for (const q of g.geo.rooms) if (q !== r) { const o = box(q); for (const goal of [o[i0] - t - me[i0 + 1], o[i0 + 1] + t - me[i0], o[i0] - me[i0], o[i0 + 1] - me[i0 + 1]]) if (Math.abs(goal - raw[ax]) < best) { best = Math.abs(goal - raw[ax]); by[ax] = goal } }
          }
        }
        edit((pl) => { const c = structuredClone(g.plan); moveRoom(c, r, by); pl.nodes = c.nodes; pl.rooms = c.rooms; pl.layouts = c.layouts }, false)
        break
      }
      case 'box': g.to = p; bump(); break
      case 'newwall': if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 10) return; g.moved = true; setMouse(p); break
      case 'newroom': drag.current = roomFrom(g.raw, p, e.shiftKey); bump(); break
      case 'cook': { const s = wallSide(g.room, g.n); if (!s) break; g.to = cookAt(s, p); if (Math.abs(g.to - g.from) * k > 8) g.live = true; bump(); break }
      case 'kend': { const s = kitchen && wallSide(kitchen.room, kitchen.n); if (!s) break; const r: [number, number] = [...(kitchen.range ?? [0, s.len])], x = cookAt(s, p); r[g.end] = g.end ? Math.max(x, r[0] + 60) : Math.min(x, r[1] - 60); set({ kitchen: { ...kitchen, range: r } }); break }
      case 'newyard': g.to = yardSnap(p); bump(); break
      case 'yard': { const by = sub(p, g.from); if (!g.moved && len2(by) * k < 4) return; first(); const d = free ? by : { x: snap(by.x), y: snap(by.y) }; setPts(g.id, g.pts.map((q) => add(q, d))); break }
      case 'side': { if (!g.moved && dist(p, g.from) * k < 3) return; first(); setPts(g.id, slideSide(g.pts, g.n, (a, n) => { const by = dot(sub(p, g.from), n), to = yardSnap(add(a, n, by), g.id), s = dot(sub(to, a), n); return Math.abs(s - by) < tol ? s : free ? by : snap(by) })); break }
      case 'ynode': { first(); const at = yardSnap(p, g.id), pts = [...g.pts]; pts[g.n] = at; if (!e.shiftKey) for (const q of g.pts.filter((_, n) => n !== g.n)) { if (Math.abs(q.x - p.x) < tol * 0.6) at.x = q.x; if (Math.abs(q.y - p.y) < tol * 0.6) at.y = q.y } setPts(g.id, pts); break }
      case 'known': setKnown((t) => t && [t[0], p]); break
      case 'trace': first(); edit((pl) => { if (pl.trace) Object.assign(pl.trace, add(g, sub(p, g.from))) }, false); break
      case 'tape': setTape((t) => t && [t[0], tapeSnap(p)]); break
    }
  }
  /** Right-click: choose what's there, and offer what can be done with it. */
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    if (carry) return set({ carry: null })
    if (ring.length) return ring.length > 2 ? putYard(ring) : setRing([])
    if (tool === 'wall' && chain.length) return setChain([]) // right-click finishes a run of walls
    if (tool !== 'select') set({ tool: 'select' })
    drag.current = null
    const h = hit(e as unknown as React.PointerEvent); if (furnish) h.wall = h.size = null
    const pick = (type: 'item' | 'wall' | 'opening' | 'room' | 'yard' | 'zone', id: string) => { if (!(sel?.type === type && sel.ids.includes(id))) set({ sel: { type, ids: type === 'item' ? withGroup([id], items) : [id] } }) }
    if ((h.rs || h.spin) && picked[0]) pick('item', picked[0].id); else if (h.item) pick('item', h.item); else if (h.opening) pick('opening', h.opening); else if (h.wall ?? h.size) pick('wall', (h.wall ?? h.size)!); else if (h.zone) pick('zone', h.zone); else if (h.room ?? h.name) pick('room', (h.room ?? h.name)!); else if (h.yard && !furnish) pick('yard', h.yard); else set({ sel: null })
    setMenu({ x: e.clientX, y: e.clientY, at: world(e) })
  }
  const up = () => {
    const g = drag.current
    drag.current = null; setGuides([])
    if ((g?.t === 'wall' || g?.t === 'node') && g.moved) edit((pl) => { const l = [g.plan, pl].flatMap((q) => { const w = q.walls.find((v) => v.id === g.id); return w ? [w.a, w.b] : [] }), n = new Set([...l, ...pl.walls.filter((v) => l.includes(v.a) || l.includes(v.b)).flatMap((v) => [v.a, v.b])]); fuse(pl, [...n], g.id) }, false)
    if (g?.t === 'newwall' && g.moved) place(undefined, true) // dragged out: one wall, and done
    if (g?.t === 'items' && !g.moved && g.next && !g.copy) set({ sel: { type: 'item', ids: withGroup([g.next], items) } })
    else if (g?.t === 'items' && !g.moved && g.narrow) set({ sel: { type: 'item', ids: withGroup([g.narrow], items) } })
    if (g?.t === 'known') { if (known && dist(known[0], known[1]) * k > 12) realBox.current?.focus(); else setKnown(null) }
    if (g?.t === 'box') {
      const a = g.from, b = g.to, x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y)
      if ((x1 - x0) * k > 4 || (y1 - y0) * k > 4) { const q = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]; const ids = withGroup([...new Set([...g.add, ...items.filter((i) => footprint(i).some((f) => overlap(f, q) > 0)).map((i) => i.id)])], items); set({ sel: ids.length ? { type: 'item', ids } : null }) }
      // a click on a floor only lets go of what you had: its name, or a double-click, picks the room itself
      else if (!g.add.length && nameAt(g.from) && !(furnish && nameAt(g.from)!.yard)) { const t = nameAt(g.from)!; set({ sel: { type: t.yard ? 'yard' : t.zone ? 'zone' : 'room', ids: [t.key] }, peek: true }) }
      else { const open = furnish || g.add.length || geo.rooms.some((r) => inside(g.from, r.poly)) ? null : gapAt(plan, g.from); if (open) set({ gap: open, peek: true }); else if (g.floor && !g.had && !read('kamer:told', 0)) { write('kamer:told', 1); say('To change a floor, click its name or double-click it.') } }
      bump()
    }
    if (g?.t === 'cook') { const wide = Math.abs(g.to - g.from); set({ kitchen: { room: g.room, n: g.n, want: kitchen?.want ?? read('kamer:kitchen', WISHES), range: g.live && wide >= 60 ? [Math.min(g.from, g.to), Math.max(g.from, g.to)] : undefined }, peek: true }) }
    if (g?.t === 'newyard') {
      const w = Math.abs(g.to.x - g.from.x), h = Math.abs(g.to.y - g.from.y)
      if (w * k >= 8 && h * k >= 8 && w >= 20 && h >= 20) putYard(rect(Math.min(g.from.x, g.to.x), Math.min(g.from.y, g.to.y), w, h)); else setRing([g.from]) // a click starts an outline
      bump()
    }
    if (g?.t === 'newroom') {
      const w = Math.abs(g.to.x - g.from.x), h = Math.abs(g.to.y - g.from.y)
      if (w >= 50 && h >= 50) {
        const t = g.fit?.t
        edit((pl) => addLoop(pl, rect(Math.min(g.from.x, g.to.x), Math.min(g.from.y, g.to.y), w, h), t ? [t.top, t.right, t.bottom, t.left] : prefs.wallT))
      } else say('Drag from corner to corner to draw a room.')
      bump()
    }
  }

  const resize = () => {
    const L = parse(real, u), t = plan.trace
    if (!known || !t) return
    if (!L) return say('That length isn’t a size. Try 320, 3.2 m or 10\'6".')
    const f = L / dist(known[0], known[1])
    edit((p) => { Object.assign(p.trace!, add(known[0], sub(t, known[0]), f), { w: t.w * f, h: t.h * f }) })
    set({ tool: 'select' }); say('The photo is to scale. Press W and draw the walls over it.'); requestAnimationFrame(() => fit())
  }

  /* Something dragged in from the library: listen everywhere, since it starts outside the canvas. */
  // always listening, so that even the quickest tap is noticed: it can be over before the screen has caught up with it starting
  useEffect(() => {
    const over = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-canvas]') && e.clientX > r.left }
    const mv = (e: PointerEvent) => { const c = useStore.getState().carry; if (!c) return; setMouse(world(e)); setClient({ x: e.clientX, y: e.clientY, over: !!over(e) }); if (!c.held && e.pointerType === 'mouse' && !e.buttons) return set({ carry: { ...c, live: true, held: true } }); /* let go without a word: still a click */ const live = c.live || Math.hypot(e.clientX - c.sx, e.clientY - c.sy) > 6; if (live !== c.live) set({ carry: { ...c, live } }) }
    const end = (e: PointerEvent) => {
      const c = useStore.getState().carry; if (!c || c.held) return // waiting for the click that puts it down
      const near = !over(e) && Math.hypot(e.clientX - c.sx, e.clientY - c.sy) < 40 // a click with a bit of a wobble is still a click
      if ((!c.live || near) && (e.type !== 'pointercancel' || e.pointerType === 'mouse')) { setClient({ x: e.clientX, y: e.clientY, over: false }); return set({ carry: { ...c, live: true, held: true } }) } // a plain click picks it up
      set({ carry: null }); if (e.type === 'pointercancel') return
      if (over(e)) addItem(c.preset, world(e), c.turn)
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end)
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end) }
  }, [set, world])
  const coming = carry?.live && client?.over ? landingSet(carry.preset, mouse, carry.turn) : null, lead0 = coming?.[0]
  const wrong = useMemo(() => { const s = new Set<string>(); if (coming) { const ids = new Set(coming.map((i) => i.id)); for (const n of worth(findIssues([...all, ...coming], geo, under?.wells), [...all, ...coming], prefs.warn)) for (const id of [n.id, n.other ?? '']) if (ids.has(id)) s.add(id) } return coming?.map((i) => s.has(i.id)) ?? [] }, [lead0?.x, lead0?.y, lead0?.rot, coming?.length, all, geo, under, prefs.warn])

  const one = picked.length === 1 ? picked[0] : null
  const busy = drag.current?.t
  const clear = useMemo(() => (one && one.h > 3 ? gaps(one, geo, items).filter((g) => g.d > 0.5) : []), [one, geo, items])
  const selWall = sel?.type === 'wall' ? geo.byId.get(sel.ids[0]) : undefined
  const selOpen = sel?.type === 'opening' ? geo.openings.find((g) => g.o.id === sel.ids[0]) : undefined
  const nodesShown = tool === 'select' && !prefs.lockWalls && selWall ? (['a', 'b'] as const).map((end) => ({ end, ...geo.nodes.get(selWall.wall[end])! })) : []
  // names step aside for furniture, but hold still while something's being dragged
  const lastTags = useRef<Tag[]>([]), tags = useMemo(() => (busy && lastTags.current.length && busy !== 'pan' ? lastTags.current : tagsOf(geo, zones, [...items, ...faint], k, prefs.dims, yards)), [geo, plan.zones, plan.yard, plan.floor?.id, items, faint, k, busy, prefs.dims]); lastTags.current = tags
  // out of the way while you build or move something, and stronger for the room you point at
  const [onName, setOnName] = useState(false), [hot, setHot] = useState<string | null>(null), going = drag.current && 'moved' in drag.current ? drag.current.moved : !!busy, away = ['wall', 'room', 'yard', 'kitchen', 'scale'].includes(tool) || (going && !['pan', 'box', 'tape', 'known', 'newyard'].includes(busy!))
  const main = sel?.type === 'room' || sel?.type === 'zone' || sel?.type === 'yard' ? sel.ids[0] : null, fore = (t: Tag) => t.key === main || t.key === hot
  const point = (e: React.PointerEvent) => {
    let to: string | null = null
    if (prefs.names && tool === 'select' && !drag.current && !carry && !(e.target as Element).closest('[data-item]')) { const p = world(e); to = zones.find((z) => inside(p, outline(z)))?.id ?? geo.rooms.find((r) => inside(p, r.poly))?.key ?? yards.filter((y) => inside(p, outline(y))).pop()?.id ?? null }
    if (to !== hot) setHot(to)
    const on = !!to && !!main && !prefs.lockWalls && !furnish && nameAt(world(e))?.key === main; if (on !== onName) setOnName(on)
  }
  /** The name at a spot: they let every click through, so this is for a double-click. */
  const nameAt = (p: Pt) => (prefs.names && !away ? tags.find((t) => { if (t.covered && !fore(t)) return false; const q = tagBox(t, k), m = 5 / k; return p.x > q.x0 - m && p.x < q.x1 + m && p.y > q.y0 - m && p.y < q.y1 + m }) : undefined)
  /** Where the quick buttons go: just under what's chosen. */
  const quick = (() => {
    if (busy || menu || carry || naming || (tool !== 'select' && !((tool === 'door' || tool === 'window') && selOpen)) || gap) return null
    const o = selOpen, pts = picked.length ? [...picked.flatMap((i) => footprint(i).flat()), ...(one ? [{ x: one.x, y: one.y - 28 / k }, { x: one.x, y: one.y + 28 / k }] : [])] : o ? [...gapOf(o, o.o.w, 3), ...leaves(o).flatMap((l) => [l.closed, l.open])] : selWall ? selWall.quad : null, room = sel?.type === 'room' ? geo.rooms.find((r) => r.key === sel.ids[0]) : undefined, tag = room && tags.find((t) => t.key === room.key)
    if (!pts && !tag) return null
    const xs = (pts ?? [tag!.at]).map((q) => q.x), ys = (pts ?? [tag!.at]).map((q) => q.y), W = svg.current?.clientWidth ?? 900, H = svg.current?.clientHeight ?? 600, x = ((Math.min(...xs) + Math.max(...xs)) / 2) * k + cam.x, low = Math.max(...ys) * k + cam.y + (tag ? 34 : selWall ? 66 : 30), high = Math.min(...ys) * k + cam.y - 82
    return { left: clamp(x, prefs.library ? 460 : 190, W - 110), top: low < H - 110 ? Math.max(76, low) : Math.max(76, high), room: room?.label }
  })()
  /** How far from the middle the handles stand: at the edge, or a little outside something small, so there's always space for every one of them. */
  const reach2 = (size: number) => Math.max(size / 2, 25 / k)
  const line = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none' }
  const round = picked.length > 1 ? picked.flatMap((i) => footprint(i).flat()) : [], loose = picked.some((i) => !i.locked)
  const spinAt = one ? add(one, rotate({ x: 0, y: -(reach2(one.d) + 26 / k) }, one.rot)) : round.length ? { x: middle(picked).x, y: Math.min(...round.map((q) => q.y)) - 26 / k } : null
  /** Puts a box next to a point, on whichever side there's room, so it never sits on top of it. */
  const beside = (x: number, y: number, wide = 330) => {
    const w = svg.current?.clientWidth ?? 900, h = svg.current?.clientHeight ?? 600
    return { left: clamp(x + 22 + wide > w ? x - 12 - wide : x + 22, 76, Math.max(76, w - wide)), top: clamp(y + 22 + 60 > h - 60 ? y - 22 - 50 : y + 22, 76, h - 120) }
  }
  const gridStep = k > 0.9 ? 50 : 100
  const box = drag.current?.t === 'box' || drag.current?.t === 'newroom' || drag.current?.t === 'newyard' ? drag.current : null

  return (
    <div className="absolute inset-0" data-canvas>
      <svg ref={svg} className="h-full w-full touch-none" style={{ background: look.bg, cursor: hold ? 'grab' : carry?.held ? 'copy' : tool === 'select' ? (onName ? 'move' : 'default') : 'crosshair' }}
        onMouseDown={(e) => e.preventDefault()} onPointerDown={down} onPointerMove={(e) => { point(e); move(e) }} onPointerLeave={() => setHot(null)} onPointerUp={up} onPointerCancel={up}
        onDoubleClick={(e) => { if (tool === 'wall') setChain([]); if (ground2) closeRing.current(); const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-ynode]')?.getAttribute('data-ynode'); if (c && selYard && selYard.pts.length > 3) { setPts(selYard.id, selYard.pts.filter((_, n) => n !== Number(c)), true); return shiftSteps(selYard.id, Number(c), -1) } const m = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-ymid]')?.getAttribute('data-ymid'); if (m && selYard) { const n = Number(m), at = world(e), a = selYard.pts[n], s = toSegment(at, a, selYard.pts[(n + 1) % selYard.pts.length]); useStore.getState().mark(); shiftSteps(selYard.id, n, 1); return setPts(selYard.id, [...selYard.pts.slice(0, n + 1), s.at, ...selYard.pts.slice(n + 1)]) } const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-item]')?.getAttribute('data-item'); if (tool !== 'select') return; if (id) return items.find((i) => i.id === id)?.group && !stackAt(world(e), items.filter(may)).length ? set({ sel: { type: 'item', ids: [id] } }) : undefined; const named = nameAt(world(e)); if (named && !(furnish && named.yard)) return setNaming({ key: named.key, zone: named.zone || named.yard }); const under = document.elementFromPoint(e.clientX, e.clientY); if (!under) return; const h = hit({ target: under } as unknown as React.PointerEvent); if (h.name || h.tag) return setNaming({ key: (h.name ?? h.zone ?? h.yard)!, zone: !h.name }); if (h.wall || h.opening || h.size || h.node || h.name || h.ground || h.ymid || h.rs || h.spin) return; if (h.zone) set({ sel: { type: 'zone', ids: [h.zone] }, peek: true }); else if (h.room) set({ sel: { type: 'room', ids: [h.room] }, peek: true }); else if (h.yard && !furnish) set({ sel: { type: 'yard', ids: [h.yard] }, peek: true }) }} onContextMenu={openMenu} role="application" aria-label="Floor plan">
        <defs><pattern id="dots" width={gridStep * k} height={gridStep * k} x={cam.x} y={cam.y} patternUnits="userSpaceOnUse"><circle cx={1} cy={1} r={1} fill={look.grid} /></pattern></defs>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={`translate(${cam.x} ${cam.y}) scale(${k})`}>
          {yards.length > 0 && <g pointerEvents={furnish ? 'none' : undefined}><Yards list={yards} k={k} picked={selYard?.id} drop={dropOf(plan)} /></g>}
          <Rooms geo={geo} k={k} />
          {zones.length > 0 && <Zones list={zones} k={k} look={look} picked={selYard?.id} />}
          {plan.trace && photo && <image href={photo} x={-plan.trace.w / 2} y={-plan.trace.h / 2} width={plan.trace.w} height={plan.trace.h} preserveAspectRatio="none" opacity={tool === 'scale' ? 1 : plan.trace.op} transform={`translate(${plan.trace.x} ${plan.trace.y}) rotate(${plan.trace.rot})`} pointerEvents="none" />}
          {under && <g pointerEvents="none">
            {[...under.geo.byId.values()].map((w) => <path key={w.wall.id} d={path(w.quad)} fill={look.soft} fillOpacity={0.16} stroke={look.soft} strokeOpacity={0.7} strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />)}
            {under.holes.map((w, n) => <g key={n}><path d={path(w)} fill={look.bg} stroke={look.soft} strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" /><path d={w.length === 4 ? `M${w[0].x} ${w[0].y}L${w[2].x} ${w[2].y}M${w[1].x} ${w[1].y}L${w[3].x} ${w[3].y}` : ''} {...line} stroke={look.soft} strokeOpacity={0.5} /><g data-stairs transform={`translate(${w.reduce((s, q) => s + q.x, 0) / w.length} ${w.reduce((s, q) => s + q.y, 0) / w.length}) scale(${Math.min(1 / k, Math.min(Math.max(...w.map((q) => q.x)) - Math.min(...w.map((q) => q.x)), Math.max(...w.map((q) => q.y)) - Math.min(...w.map((q) => q.y))) / 50)})`}><rect x={-24} y={-31} width={48} height={62} rx={16} fill={look.bg} /><path d="M3 20h4.500v-4.500H12V11h4.500V6.500H21" transform="translate(-15.6 -28.500) scale(1.3)" fill="none" stroke={look.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /><text textAnchor="middle" y={20} fontSize={13} fontWeight={600} fill={look.ink}>Stairs</text></g></g>)}
            {guards(under.lower, geo, items).map((l, n) => <path key={n} data-guard d={`M${l.map((q) => `${q.x} ${q.y}`).join('L')}`} fill="none" stroke={look.wall} strokeWidth={4} strokeLinejoin="round" />)}
          </g>}
          {items.filter((i) => i.h <= 3).map((i) => <g key={i.id} pointerEvents={may(i) ? undefined : 'none'}><ItemShape i={i} look={look} /></g>)}
          <Walls geo={drawn} look={look} />
          {prefs.names && <g data-names style={{ opacity: away ? 0 : 1, transition: 'opacity .15s' }}><Names tags={tags.filter((t) => !fore(t) && !t.covered)} k={k} unit={u} /></g>}
          {faint.length > 0 && <g pointerEvents="none" data-ghosts>{[...faint.filter((i) => i.h <= 3), ...drawOrder(faint)].map((i) => <g key={i.id} opacity={red(i) ? 0.8 : 0.34}><ItemShape i={i} look={look} bad={red(i)} /></g>)}</g>}
          {drawOrder(items).map((i) => <g key={i.id} pointerEvents={may(i) ? undefined : 'none'}><ItemShape i={i} look={look} bad={red(i)} /></g>)}
          {prefs.dims && <g pointerEvents={furnish ? 'none' : undefined}><Sizes geo={geo} k={k} look={look} unit={u} outer={prefs.measure === 'out'} skip={twoSizes ? [selWall!.wall.id] : undefined} /></g>}
          {twoSizes && facesOf(geo, selWall!.wall.id).filter((f) => f.len > 1).map((f) => <Tape key={String(f.near)} {...add(f.at, f.n, 16 / k)} angle={angleOf(selWall!.dir)} text={fmt(f.len, u)} k={k} look={look} data-size={selWall!.wall.id} data-face={f.near ? 'near' : 'far'} style={{ cursor: 'pointer' }} />)}
          {prefs.names && <g data-front style={{ opacity: away ? 0 : 1, transition: 'opacity .15s' }}><Names strong tags={tags.filter(fore)} k={k} unit={u} /></g>}

          <g pointerEvents="none">
            {sel?.type === 'trace' && plan.trace && <rect x={-plan.trace.w / 2} y={-plan.trace.h / 2} width={plan.trace.w} height={plan.trace.h} transform={`translate(${plan.trace.x} ${plan.trace.y}) rotate(${plan.trace.rot})`} {...line} stroke="#d79a00" strokeWidth={2} strokeDasharray={plan.trace.locked ? '5 4' : undefined} />}
            {sel?.type === 'room' && geo.rooms.filter((r) => r.key === sel.ids[0]).map((r) => <path key={r.key} d={path(r.poly)} fill="none" stroke="#d79a00" strokeWidth={3} vectorEffect="non-scaling-stroke" />)}
            {ring2 && (() => { const xs = ring2.pts.map((p) => p.x), ys = ring2.pts.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys); return <rect key={ring2.n} data-ring className="ring" x={x - 9 / k} y={y - 9 / k} width={Math.max(...xs) - x + 18 / k} height={Math.max(...ys) - y + 18 / k} rx={8 / k} {...line} stroke={look.tape} strokeWidth={4} /> })()}
            {selWall && <path d={path(selWall.quad)} {...line} stroke={look.pick === '#23262c' ? '#d79a00' : look.pick} strokeWidth={3} />}
            {selOpen && <>
              <path d={path(gapOf(selOpen, selOpen.o.w, 3))} {...line} stroke="#d79a00" strokeWidth={2.5} />
              {endAt !== null && !selOpen.host.curved && (() => { const w = selOpen.w, end = endAt ? w.b : w.a, at = add(selOpen.c, w.dir, ((endAt ? 1 : -1) * selOpen.o.w) / 2), v = (q: Pt, f: number) => add(q, w.out, f); return <g data-mark={endAt} stroke={look.tape} strokeLinecap="round"><path d={path([end, at, v(at, w.wall.t), v(end, w.wall.t)])} fill={look.tape} fillOpacity={0.75} stroke="none" /><line x1={v(end, -9).x} y1={v(end, -9).y} x2={v(end, w.wall.t + 9).x} y2={v(end, w.wall.t + 9).y} strokeWidth={5} vectorEffect="non-scaling-stroke" /></g> })()}
              {!selOpen.host.curved && [-1, 1].map((s) => { const w = selOpen.w, end = s < 0 ? w.a : w.b, at = add(selOpen.c, w.dir, (s * selOpen.o.w) / 2), d = dist(end, at); return d * k > 40 ? <Tape key={s} {...add({ x: (end.x + at.x) / 2, y: (end.y + at.y) / 2 }, w.out, -14 / k)} text={fmt(d, u)} k={k} look={look} angle={angleOf(w.dir)} /> : null })}
            </>}
            {picked.map((i) => <g key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`}><rect x={-i.w / 2 - 3 / k} y={-i.d / 2 - 3 / k} width={i.w + 6 / k} height={i.d + 6 / k} rx={4 / k} {...line} stroke={look.halo} strokeWidth={5} strokeOpacity={0.55} /><rect x={-i.w / 2 - 3 / k} y={-i.d / 2 - 3 / k} width={i.w + 6 / k} height={i.d + 6 / k} rx={4 / k} {...line} stroke={look.pick} strokeWidth={2} strokeDasharray={i.locked ? '5 4' : undefined} /></g>)}
            {one && busy !== 'rotate' && busy !== 'resize' && clear.map((g) => { const a = angleOf(g.dir); return <g key={g.side}><line x1={g.from.x} y1={g.from.y} x2={g.to.x} y2={g.to.y} stroke="#23262c" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />{[g.from, g.to].map((q, n) => { const s = add(q, perp(g.dir), 5 / k), t = add(q, perp(g.dir), -5 / k); return <line key={n} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="#23262c" strokeWidth={1.4} vectorEffect="non-scaling-stroke" /> })}{g.d * k > 26 && <Tape x={(g.from.x + g.to.x) / 2} y={(g.from.y + g.to.y) / 2} text={fmt(g.d, u)} k={k} look={look} angle={g.d * k > 64 ? a : 0} />}</g> })}
            {selYard && <><path d={path(outline(selYard))} {...line} stroke="#d79a00" strokeWidth={3} />{selYard.pts.map((a, n) => { const b = selYard.pts[(n + 1) % selYard.pts.length], l = dist(a, b); return l * k > 60 ? <Tape key={n} {...add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, perp(unit(sub(b, a))), 20 / k)} angle={angleOf(sub(b, a))} text={fmt(l, u)} k={k} look={look} /> : null })}</>}
            {gap && <g stroke={look.tape} strokeWidth={5} strokeLinecap="round"><line x1={gap.from.x} y1={gap.from.y} x2={gap.to.x} y2={gap.to.y} strokeDasharray="10 9" vectorEffect="non-scaling-stroke" />{[gap.from, gap.to].map((q, n) => <circle key={n} cx={q.x} cy={q.y} r={7 / k} fill={look.tape} stroke={look.tapeInk} strokeWidth={2} vectorEffect="non-scaling-stroke" />)}</g>}
            {hint && (hint.zone ? hint.zone.map((z, n) => <g key={n}><path d={path(z)} fill={look.bad} fillOpacity={0.3} stroke={look.bad} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" /><Tape x={(z[0].x + z[2].x) / 2} y={(z[0].y + z[2].y) / 2} text={hint.need ?? ''} k={k} look={look} bad /></g>) : [...items, ...faint].filter((i) => i.id === hint.id || i.id === hint.other).flatMap((i) => footprint(i).map((f, n) => <path key={i.id + n} d={path(f)} fill={look.bad} fillOpacity={0.35} stroke={look.bad} strokeWidth={3} vectorEffect="non-scaling-stroke" />)))}
            {guides.map(([a, b], n) => <line key={n} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d13a28" strokeWidth={2} vectorEffect="non-scaling-stroke" />)}
          </g>
          {loose && spinAt && !busy && <g data-spin="1" style={{ cursor: 'grab' }}><circle cx={spinAt.x} cy={spinAt.y} r={13 / k} fill="transparent" /><circle cx={spinAt.x} cy={spinAt.y} r={7 / k} fill={look.tape} stroke={look.tapeInk} strokeWidth={2} vectorEffect="non-scaling-stroke" /></g>}
          {one && !one.locked && (!busy || busy === 'resize') && ([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([x, y]) => {
            const o = 3 / k, at = add(one, rotate({ x: x * (reach2(one.w) + o), y: y * (reach2(one.d) + o) }, one.rot)), dir = Math.round((norm360(angleOf(rotate({ x, y }, one.rot))) % 180) / 45) % 4, z = (x && y ? 9 : 7) / k
            return <g key={`${x},${y}`} data-rs={`${x},${y}`} style={{ cursor: ['ew', 'nwse', 'ns', 'nesw'][dir] + '-resize' }}><circle cx={at.x + (x * 3) / k} cy={at.y + (y * 3) / k} r={10 / k} fill="transparent" /><rect x={-z / 2} y={-z / 2} width={z} height={z} rx={2 / k} transform={`translate(${at.x} ${at.y}) rotate(${one.rot})`} fill={x && y ? '#ffffff' : look.tape} stroke={look.tapeInk} strokeWidth={1.5} vectorEffect="non-scaling-stroke" /></g>
          })}
          {busy === 'resize' && one && <><Tape {...add(one, rotate({ x: 0, y: -(one.d / 2 + 18 / k) }, one.rot))} angle={one.rot} text={fmt(one.w, u)} k={k} look={look} /><Tape {...add(one, rotate({ x: -(one.w / 2 + 18 / k), y: 0 }, one.rot))} angle={one.rot + 90} text={fmt(one.d, u)} k={k} look={look} /></>}
          {busy === 'rotate' && one && <Tape {...add(one, { x: 0, y: -(Math.max(one.w, one.d) / 2 + 40 / k) })} text={`${Math.round(one.rot)}°`} k={k} look={look} />}
          {selWall && !prefs.lockWalls && tool === 'select' && (() => {
            // the handle that bends the wall: beside its middle, so the wall itself can still be dragged
            const b = selWall.wall.bend ?? 0, n = perp(selWall.dir), mid = add({ x: (selWall.a.x + selWall.b.x) / 2, y: (selWall.a.y + selWall.b.y) / 2 }, n, b * selWall.len)
            const at = add(mid, selWall.out, selWall.wall.t + 44 / k), t = angleOf(selWall.dir) + (dot(n, selWall.out) > 0 ? 180 : 0)
            return <g data-bend={selWall.wall.id} style={{ cursor: 'grab' }}><title>Drag to curve this wall</title><circle cx={at.x} cy={at.y} r={15 / k} fill="transparent" /><circle cx={at.x} cy={at.y} r={10 / k} fill={look.tape} stroke={look.tapeInk} strokeWidth={2} vectorEffect="non-scaling-stroke" /><path d="M-5 3Q0 -6 5 3" transform={`translate(${at.x} ${at.y}) rotate(${t}) scale(${1 / k})`} fill="none" stroke={look.tapeInk} strokeWidth={2} strokeLinecap="round" /></g>
          })()}
          {selYard && <>{selYard.pts.map((a, n) => { const b = selYard.pts[(n + 1) % selYard.pts.length], L = dist(a, b), g = angleOf(sub(b, a)); return L * k > 50 ? <g key={'m' + n} data-ymid={n} style={{ cursor: ['ns', 'nesw', 'ew', 'nwse'][Math.round(norm360(-g) / 45) % 4] + '-resize' }}><title>Drag this side. Double-click it to add a corner.</title><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} vectorEffect="non-scaling-stroke" /><rect x={-13} y={-3.5} width={26} height={7} rx={3.5} transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${g}) scale(${1 / k})`} fill="#ffffff" stroke={look.tapeInk} strokeWidth={1.5} /></g> : null })}{selYard.pts.map((a, n) => <g key={n} data-ynode={n} style={{ cursor: 'move' }}><circle cx={a.x} cy={a.y} r={13 / k} fill="transparent" /><circle cx={a.x} cy={a.y} r={6 / k} fill={look.tape} stroke={look.tapeInk} strokeWidth={2} vectorEffect="non-scaling-stroke" /></g>)}</>}
          {tool === 'kitchen' && cook?.room && (kitchen || pull?.live) && (() => { const s = sidesOf(cook.room)[cook.n]; if (!s) return null; const [x0, x1] = range ?? [0, s.len], at = (x: number, v: number) => add(add(s.a, s.t, x), s.in, v); return <>{x1 - x0 > 30 && <Tape {...at((x0 + x1) / 2, 60 + 18 / k)} angle={angleOf(s.t)} text={fmt(x1 - x0, u)} k={k} look={look} pointerEvents="none" />}{kitchen && [x0, x1].map((x, n) => { const q = at(x, 60 + 18 / k), z = at(x, 0); return <g key={n} data-kend={n} style={{ cursor: 'grab' }}><line x1={z.x} y1={z.y} x2={q.x} y2={q.y} stroke={look.tape} strokeWidth={3} vectorEffect="non-scaling-stroke" /><circle cx={q.x} cy={q.y} r={15 / k} fill="transparent" /><circle cx={q.x} cy={q.y} r={7 / k} fill={look.tape} stroke={look.tapeInk} strokeWidth={2} vectorEffect="non-scaling-stroke" /></g> })}</> })()}
          {nodesShown.map((n) => <g key={n.end} data-node={n.end} style={{ cursor: 'move' }}><circle cx={n.x} cy={n.y} r={14 / k} fill="transparent" /><circle cx={n.x} cy={n.y} r={6 / k} fill={look.tape} stroke={look.tapeInk} strokeWidth={2} vectorEffect="non-scaling-stroke" /></g>)}

          <g pointerEvents="none">
            {box && (() => { const x = Math.min(box.from.x, box.to.x), y = Math.min(box.from.y, box.to.y), w = Math.abs(box.to.x - box.from.x), h = Math.abs(box.to.y - box.from.y); return box.t === 'box'
              ? <rect x={x} y={y} width={w} height={h} fill={look.tape} fillOpacity={0.12} stroke={look.tape} vectorEffect="non-scaling-stroke" />
              : <><rect x={x} y={y} width={w} height={h} fill={look.tape} fillOpacity={0.1} />{box.t === 'newroom' && box.fit ? <><path data-newwalls fillRule="evenodd" fill={look.wall} d={`M${x - box.fit.t.left} ${y - box.fit.t.top}H${x + w + box.fit.t.right}V${y + h + box.fit.t.bottom}H${x - box.fit.t.left}ZM${x} ${y}H${x + w}V${y + h}H${x}Z`} />{geo.walls.filter((q) => box.fit!.on.includes(q.wall.id)).map((q, n) => <path key={n} d={'M' + q.quad.map((c) => `${c.x} ${c.y}`).join('L') + 'Z'} fill={look.tape} fillOpacity={0.55} />)}</> : <rect x={x} y={y} width={w} height={h} fill="none" stroke={look.wall} strokeWidth={3} vectorEffect="non-scaling-stroke" />}{w * k > 30 && <Tape x={x + w / 2} y={y - 15 / k} text={fmt(w, u)} k={k} look={look} />}{h * k > 30 && <Tape x={x - 15 / k} y={y + h / 2} angle={90} text={fmt(h, u)} k={k} look={look} />}</> })()}
            {ground2 && reach && !box && <>{ring.length > 0 && <path d={'M' + [...ring, reach].map((q) => `${q.x} ${q.y}`).join('L') + (ring.length > 1 ? 'Z' : '')} fill={look.tape} fillOpacity={0.15} stroke={look.tape} strokeWidth={3} vectorEffect="non-scaling-stroke" />}{ring.map((q, n) => <circle key={n} cx={q.x} cy={q.y} r={(n ? 4 : 8) / k} fill={n ? look.tape : 'none'} stroke={look.tape} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />)}<circle cx={reach.x} cy={reach.y} r={5 / k} fill={look.tape} />{ring.length > 0 && dist(ring[ring.length - 1], reach) * k > 40 && <Tape {...add({ x: (ring[ring.length - 1].x + reach.x) / 2, y: (ring[ring.length - 1].y + reach.y) / 2 }, perp(unit(sub(reach, ring[ring.length - 1]))), 16 / k)} angle={angleOf(sub(reach, ring[ring.length - 1]))} text={fmt(dist(ring[ring.length - 1], reach), u)} k={k} look={look} />}</>}
            {cooking.length > 0 && <g data-cooking opacity={kitchen ? 0.95 : 0.6}>{drawOrder(cooking).map((i) => <ItemShape key={i.id} i={i} look={look} />)}</g>}
            {tool === 'wall' && next && <>
              {next.lines.map((q, n) => {
                // a line to the corner it's level with, and the mark for a right angle
                const to = unit(sub(q, next.at)), along = last ? unit(sub(last, next.at)) : null, s = 12 / k
                return <g key={n} stroke="#ff7a66" {...line}><line x1={next.at.x} y1={next.at.y} x2={q.x} y2={q.y} strokeWidth={2} strokeDasharray="7 5" vectorEffect="non-scaling-stroke" /><circle cx={q.x} cy={q.y} r={7 / k} strokeWidth={2} vectorEffect="non-scaling-stroke" />{along && <path d={`M${add(next.at, to, s).x} ${add(next.at, to, s).y}L${add(add(next.at, to, s), along, s).x} ${add(add(next.at, to, s), along, s).y}L${add(next.at, along, s).x} ${add(next.at, along, s).y}`} strokeWidth={2} vectorEffect="non-scaling-stroke" />}</g>
              })}
              {chain.length > 0 && <circle cx={chain[0].x} cy={chain[0].y} r={5 / k} fill={look.tape} />}
              {laid && <path data-laid d={path(laid.quad)} fill={look.wall} fillOpacity={0.8} stroke={look.soft} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
              {laid && <line data-edge x1={laid.a.x} y1={laid.a.y} x2={laid.b.x} y2={laid.b.y} stroke={look.tape} strokeWidth={5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />}
              {last && !laid && <line x1={last.x} y1={last.y} x2={next.at.x} y2={next.at.y} stroke={look.tape} strokeWidth={4} vectorEffect="non-scaling-stroke" strokeLinecap="round" />}
              {before && last && next.corner !== null && next.len * k > 30 && (() => { const r = Math.min(26 / k, next.len, dist(before, last)), a = add(last, unit(sub(before, last)), r), b = add(last, unit(sub(next.at, last)), r), turnv = cross(sub(a, last), sub(b, last)) > 0 ? 1 : 0; return <path d={`M${a.x} ${a.y}A${r} ${r} 0 0 ${turnv} ${b.x} ${b.y}`} {...line} stroke={look.soft} strokeWidth={1.5} /> })()}
              <circle cx={next.at.x} cy={next.at.y} r={(next.caught ? 9 : 5) / k} fill={next.caught ? 'none' : look.tape} stroke={look.tape} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
            </>}
            {ghost && (() => { const whole = geo.byId.get(ghost.o.wall)!, q = whole.curved ? touching(geo.walls, ghost.o) : { w: whole, c: add(whole.a, whole.dir, ghost.o.pos), near: 0, far: whole.wall.t, host: whole }; return <path d={path(gapOf(q, ghost.o.w, 2))} fill={look.tape} /> })()}
            {coming && drawOrder(coming).map((i) => <g key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`} opacity={0.85}><Shape i={i} />{wrong[coming.indexOf(i)] && <rect x={-i.w / 2} y={-i.d / 2} width={i.w} height={i.d} fill={look.bad} fillOpacity={0.3} stroke={look.bad} strokeWidth={2} vectorEffect="non-scaling-stroke" />}</g>)}
            {known && <><line x1={known[0].x} y1={known[0].y} x2={known[1].x} y2={known[1].y} stroke="#23262c" strokeWidth={6} vectorEffect="non-scaling-stroke" /><line x1={known[0].x} y1={known[0].y} x2={known[1].x} y2={known[1].y} stroke={look.tape} strokeWidth={3} vectorEffect="non-scaling-stroke" />{known.map((q, n) => <circle key={n} cx={q.x} cy={q.y} r={5 / k} fill={look.tape} stroke="#23262c" strokeWidth={2} vectorEffect="non-scaling-stroke" />)}</>}
            {tape && dist(tape[0], tape[1]) > 0.5 && <><line x1={tape[0].x} y1={tape[0].y} x2={tape[1].x} y2={tape[1].y} stroke={look.tapeInk} strokeWidth={7} vectorEffect="non-scaling-stroke" /><line x1={tape[0].x} y1={tape[0].y} x2={tape[1].x} y2={tape[1].y} stroke={look.tape} strokeWidth={5} vectorEffect="non-scaling-stroke" /><Tape {...add({ x: (tape[0].x + tape[1].x) / 2, y: (tape[0].y + tape[1].y) / 2 }, { x: 0, y: -18 / k })} text={fmt(dist(tape[0], tape[1]), u)} k={k} look={look} /></>}
          </g>
        </g>
      </svg>

      {carry?.live && client && !client.over && createPortal(<svg data-held className="pointer-events-none fixed z-[60]" style={{ left: client.x, top: client.y, transform: 'translate(-50%, -50%)', opacity: 0.85 }} width={Math.min(150, carry.preset.w * k)} height={Math.min(150, carry.preset.d * k)} viewBox={`${-carry.preset.w / 2} ${-carry.preset.d / 2} ${carry.preset.w} ${carry.preset.d}`}><Shape i={{ ...carry.preset, ...carry.preset.opt }} /></svg>, document.body)}
      {carry?.held && <p className="pointer-events-none absolute left-1/2 top-[76px] z-20 -translate-x-1/2 rounded-full bg-ink px-4 py-2 font-medium text-panel">Click to put it down. Q and E turn it, Esc lets go.</p>}
      {quick && <div data-quick className="glass absolute z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-full p-1 empty:hidden" style={{ left: quick.left, top: quick.top }}><Quick items={picked} opening={selOpen?.o} wall={selWall} room={quick.room} rename={sel?.type === 'room' ? () => setNaming({ key: sel.ids[0] }) : undefined} /></div>}
      {tool !== 'select' && !carry && HINTS[tool] && <div className={`glass absolute top-[72px] z-10 flex w-max items-center gap-3 py-1 pl-4 pr-1 text-[12px] ${split ? 'left-[76px] max-w-[calc(100%-88px)] flex-wrap rounded-[20px] !gap-x-2 !gap-y-1' : 'left-1/2 -translate-x-1/2 rounded-full'}`}>{tool === 'wall' && <div className="-ml-3 flex rounded-full bg-hover p-0.5" role="radiogroup" aria-label="What kind of wall">{([['in', 'Wall', `${fmt(prefs.wallT, u)} thick. Settings has the thickness of new walls`], ['yard', 'Garden wall', `Low, around the garden. ${fmt(22, u)} thick, ${fmt(180, u)} high. It doesn’t make rooms.`]] as const).map(([v, name, size]) => <button key={v} role="radio" aria-checked={garden === (v === 'yard')} title={size} className="h-7 whitespace-nowrap rounded-full px-3 font-medium text-muted aria-checked:bg-tape aria-checked:text-ontape" onClick={() => { setChain([]); useStore.getState().setPrefs({ wallKind: v }) }}>{name}</button>)}</div>}{tool === 'wall' ? <div className="-ml-1 flex items-center gap-2"><span className="whitespace-nowrap text-soft">Measure</span><div className="flex rounded-full bg-hover p-0.5" role="radiogroup" aria-label="Which side you measure">{([['in', 'Inside', 'The yellow line is the inside of the room, and the thickness goes outwards'], ['out', 'Outside', 'The yellow line is the outside of the wall, and the thickness goes inwards']] as const).map(([v, name, hint]) => <button key={v} role="radio" aria-checked={prefs.measure === v} title={hint} className="h-7 whitespace-nowrap rounded-full px-3 font-medium text-muted aria-checked:bg-tape aria-checked:text-ontape" onClick={() => { setChain([]); useStore.getState().setPrefs({ measure: v }) }}>{name}</button>)}</div></div> : <span className="whitespace-nowrap text-soft">{HINTS[tool]}</span>}<button className="btn !min-h-[28px] !px-3" onClick={() => set({ tool: 'select', kitchen: null })}>Done</button></div>}
      {naming && (() => {
        // the name itself becomes a box to type in, right where it stands
        const t = tags.find((q) => q.key === naming.key), r = geo.rooms.find((q) => q.key === naming.key), z = zones.find((q) => q.id === naming.key) ?? yards.find((q) => q.id === naming.key), was = naming.zone ? z?.name : r?.name; if (!t || was === undefined) return null
        const done = (name: string) => { setNaming(null); if (name === was || (naming.zone && !name)) return; edit((p) => { if (naming.zone) [...(p.zones ?? []), ...(p.yard ?? [])].find((q) => q.id === naming.key)!.name = name; else setRoom(p, r!, { name }) }) }
        return <input key={naming.key} autoFocus aria-label="Room name" className="absolute z-20 h-8 w-[190px] -translate-x-1/2 -translate-y-1/2 rounded-[10px] bg-white px-3 text-center font-semibold text-[#23262c] shadow-lg outline-none ring-2 ring-tape" style={{ left: t.at.x * k + cam.x, top: t.at.y * k + cam.y }} defaultValue={was} placeholder="Name this room" maxLength={60} list={yards.some((q) => q.id === naming.key) ? 'yard-names' : 'room-names'} onFocus={(e) => e.target.select()} onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = was; e.currentTarget.blur() } }} onBlur={(e) => done(e.target.value.trim())} />
      })()}
      <datalist id="yard-names">{['Garden', 'Front garden', 'Back garden', 'Driveway', 'Parking', 'Patio', 'Braai area', 'Pool area', 'Vegetable garden', 'Path', 'Courtyard', 'Play area'].map((n) => <option key={n} value={n} />)}</datalist>
      <datalist id="room-names">{ROOM_NAMES.filter((n) => !n.includes(' and ')).map((n) => <option key={n} value={n} />)}</datalist>
      {menu && <ContextMenu key={`${menu.x},${menu.y}`} menu={menu} close={closeMenu} />}
      {tool === 'scale' && known && (
        <form className="glass absolute flex items-center gap-2 rounded-[16px] p-2" style={beside(known[1].x * k + cam.x, known[1].y * k + cam.y)} onSubmit={(e) => { e.preventDefault(); resize() }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') setKnown(null) }}>
          <label className="hud">Real length{u === 'ft' ? '' : ` (${u})`}<input ref={realBox} value={real} placeholder={u === 'ft' ? '10\'6"' : fmt(400, u, false)} onChange={(e) => setReal(e.target.value)} /></label><button className="btn main">Set size</button>
        </form>
      )}
      {tool === 'wall' && last && next && (
        <div className="glass pointer-events-none absolute flex items-center gap-2 rounded-[16px] p-2" style={beside(mouse.x * k + cam.x, mouse.y * k + cam.y, 480)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key.toLowerCase() === 'x' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); return swapSide.current() } if (e.key === 'Enter') { e.preventDefault(); place() } if (e.key === 'Escape') { if (typed.len || typed.ang) setTyped({ len: '', ang: '' }); else setChain([]) } }}>
          <label className="hud">Length{u === 'ft' ? '' : ` (${u})`}<input ref={lenBox} value={typed.len} placeholder={fmt(next.len, u, false)} onChange={(e) => setTyped({ ...typed, len: e.target.value })} /></label>
          <label className="hud">{next.corner === null ? 'Angle' : 'Corner'}<input value={typed.ang} placeholder={`${Math.round((next.corner ?? next.ang) * 10) / 10}°`} onChange={(e) => setTyped({ ...typed, ang: e.target.value })} /></label>
          <span className="whitespace-nowrap pr-1 text-[12px] text-muted"><kbd>X</kbd> other side <kbd className="ml-1.5">Esc</kbd> stop</span>
        </div>
      )}
    </div>
  )
}
const HINTS: Partial<Record<Tool, string>> = {
  wall: 'Click corner by corner.', room: 'Drag out a room. Shift makes it square.', door: 'Click a wall for each door.', window: 'Click a wall for each window.',
  yard: 'Drag, or click corner by corner. Shift keeps it straight or at 45°.', zone: 'Drag over the part of the room you want to name.', kitchen: 'Click a wall to fill it, or drag along it for part of it.', tape: 'Drag to measure.',
}
const MAC = /Mac/.test(navigator.userAgent)
/** The one with the smallest score, if any is under the limit. The first wins a tie. */
const nearestBy = <T,>(l: T[], score: (t: T) => number, limit: number) => l.reduce<{ t: T | null; s: number }>((b, t) => { const s = score(t); return s < b.s - 0.01 ? { t, s } : b }, { t: null, s: limit }).t
const len2 = (p: Pt) => Math.hypot(p.x, p.y)
/** The shortest way round from b to a, in degrees. */
const turn = (a: number, b: number) => ((a - b + 540) % 360 + 360) % 360 - 180
const middle = (l: Item[]): Pt => ({ x: l.reduce((s, i) => s + i.x, 0) / l.length, y: l.reduce((s, i) => s + i.y, 0) / l.length })
/** Moves one side of an outline straight out or in, the sides next to it growing along. by: how far, given a corner and the way out. */
function slideSide(pts: Pt[], n: number, by: (a: Pt, out: Pt) => number): Pt[] {
  const L = pts.length, a = pts[n], b = pts[(n + 1) % L], d = unit(sub(b, a)), out = perp(d), s = by(a, out), at = add(a, out, s), go = (p: Pt, q: Pt) => { const e = unit(sub(p, q)); return Math.abs(cross(d, e)) > 0.2 ? meet(at, d, q, e)! : add(p, out, s) }
  return pts.map((p, k) => (k === n ? go(a, pts[(n - 1 + L) % L]) : k === (n + 1) % L ? go(b, pts[(n + 2) % L]) : p))
}
