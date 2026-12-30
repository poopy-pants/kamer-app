import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Pencil } from 'lucide-react'
import { bounds, clamp } from '../model/geometry'
import { drawOrder, findIssues, worth } from '../model/fit'
import { below, stairwells } from '../model/storeys'
import { corners, dropOf, yardsOf } from '../model/yard'
import { ItemShape, Rooms, Walls, Yards } from '../canvas/Drawing'
import { LOOKS_2D } from '../canvas/look'
import { pads } from '../canvas/PlanCanvas'
import { cellOf, gridOf, paneAt, lastAt, panesOf, saysNumber, showLayout, useStore } from '../store'
import type { Layout } from '../model/types'

/** Its place in the grid, which counts in half pictures. */
const put = (n: number, i: number) => { const c = cellOf(n, i); return { gridColumn: `${c.col * 2 + 1} / span 2`, gridRow: c.row + 1 } }
/** The name under each picture: swap it for another layout, or go and work on this one. */
function Names({ panes }: { panes: Layout[] }) {
  const plan = useStore((s) => s.plan), set = useStore((s) => s.set), { cols, rows } = gridOf(panes.length), more = plan.layouts.length > panes.length
  return (
    <div className="pointer-events-none absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${cols * 2}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
      {panes.map((l, n) => (
        <div key={l.id} data-pane={n} style={put(panes.length, n)} className={`relative min-w-0 border-line ${n % cols || (panes.length === 3 && n === 2) ? 'border-l' : ''} ${panes.length === 3 && n === 2 ? 'border-r' : ''} ${n >= cols ? 'border-t' : ''}`}>
          <div style={panes.length === 3 && n === 2 ? { bottom: 66 } : undefined} className="glass pointer-events-auto absolute bottom-4 left-1/2 flex h-10 max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full p-1 pl-1.5">
            {(more || !saysNumber(l.name, plan.layouts.indexOf(l) + 1)) && <span className={`grid h-7 min-w-7 flex-none place-items-center rounded-full text-[12px] font-semibold ${l.id === plan.active ? 'bg-tape text-ontape' : 'bg-hover'}`}>{plan.layouts.indexOf(l) + 1}</span>}
            {more ? <label className="relative flex min-w-0 items-center"><select className="min-w-0 cursor-pointer appearance-none truncate bg-transparent py-1 pl-1.5 pr-6 font-medium outline-none" aria-label={`Layout in picture ${n + 1}`} value={l.id} onChange={(e) => { const ids = panes.map((q) => q.id), to = e.target.value, at = ids.indexOf(to); if (at >= 0) ids[at] = l.id; ids[n] = to; set({ beside: ids }) }}>{plan.layouts.map((q) => <option key={q.id} value={q.id}>{q.name}</option>)}</select><ChevronDown size={14} className="pointer-events-none absolute right-1.5" /></label>
              : <span className="min-w-0 truncate px-1.5 font-medium">{l.name}</span>}
            <button className="pill !h-8" onClick={() => { showLayout(l.id); set({ beside: null }) }} aria-label={`Work on ${l.name}`} title={`Close the comparison and work on ${l.name}`}><Pencil size={14} /><span className="hidden min-[1400px]:inline">Work on this</span></button>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Just the names, while you walk: the number takes you to that one. */
function Faint({ panes }: { panes: Layout[] }) {
  const plan = useStore((s) => s.plan), { cols, rows } = gridOf(panes.length)
  return <div className="pointer-events-none absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${cols * 2}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>{panes.map((l, n) => <div key={l.id} style={put(panes.length, n)} className="relative min-w-0"><p style={panes.length === 3 && n === 2 ? { bottom: 66 } : undefined} className="absolute bottom-5 left-1/2 flex max-w-[calc(100%-24px)] -translate-x-1/2 gap-1.5 whitespace-nowrap rounded-full bg-black/25 px-3.5 py-1.5 text-[12px] font-medium text-white/70">{!saysNumber(l.name, plan.layouts.indexOf(l) + 1) && <b>{plan.layouts.indexOf(l) + 1}</b>}<span className="truncate">{l.name}</span></p></div>)}</div>
}

/** Layouts next to each other, moving and zooming together. The 3D ones are drawn by View3D itself. */
export function Beside() {
  const { plan, geo, prefs, view, beside, held, set } = useStore(), panes = panesOf(plan, beside), { cols, rows } = gridOf(panes.length), look = LOOKS_2D[prefs.theme], count = panes.length
  const box = useRef<HTMLDivElement>(null), [from] = useState(() => { const s = useStore.getState(), r = s.view === '2d' ? document.querySelector('[data-canvas]')?.getBoundingClientRect() : null; return r?.width ? { cam: s.cam, r, id: s.plan.id, floor: s.plan.floor?.id } : null }), [cam, setCam] = useState({ x: 0, y: 0, k: 1 }), now = useRef(cam), map = useRef<{ x: number; y: number; px: number; py: number; q: number } | null>(null), pull = useRef<{ x: number; y: number } | null>(null), flat = view === '2d'
  const wells = useMemo(() => stairwells(below(plan)), [plan]), yards = yardsOf(plan)
  const red = useMemo(() => new Map(panes.map((l) => [l.id, new Set(worth(findIssues(l.items, geo, wells), l.items, prefs.warn).flatMap((i) => [i.id, i.other ?? '']))])), [plan, geo, beside, prefs.warn])
  const pane = useCallback(() => { const r = box.current!.getBoundingClientRect(); return { r, w: r.width / cols, h: r.height / rows } }, [cols, rows])
  const fit = useCallback(() => {
    if (!box.current) return
    const s = useStore.getState(), { w, h } = pane(), b = bounds(s.geo, [...panesOf(s.plan, s.beside).flatMap((l) => l.items), ...corners(yardsOf(s.plan))]) ?? { x: 0, y: 0, w: 400, h: 400 }, top = 76, foot = panesOf(s.plan, s.beside).length === 3 ? 120 : 72
    const k = clamp(Math.min((w - 48) / b.w, (h - top - foot) / b.h), 0.05, 3)
    setCam({ k, x: w / 2 - (b.x + b.w / 2) * k, y: top + (h - top - foot) / 2 - (b.y + b.h / 2) * k })
  }, [pane])
  now.current = cam
  // starts with what the plan was showing, as far as it was clear of the panels, and gives it back the same way
  const floor = plan.floor?.id, last = useRef({ floor, w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!box.current) return
    const { w, h } = pane(), was = last.current
    if (!was.w && from) {
      const { r, cam: c } = from, p = r.width > 760 ? pads(useStore.getState().prefs.library) : { l: 40, r: 40, t: 84, b: 92 }, wide = r.width - p.l - p.r, high = r.height - p.t - p.b, q = Math.min(1, (w - 48) / wide, (h - 148) / high), x = p.l + wide / 2, y = p.t + high / 2, px = w / 2, py = 76 + (h - 148) / 2
      map.current = { x, y, px, py, q }; setCam({ k: c.k * q, x: px - (x - c.x) * q, y: py - (y - c.y) * q })
    } else if (!was.w) fit()
    last.current = { floor, w, h }
    const o = new ResizeObserver(() => { const n = pane(), l = last.current; if (n.w !== l.w || n.h !== l.h) setCam((c) => ({ ...c, x: c.x + (n.w - l.w) / 2, y: c.y + (n.h - l.h) / 2 })); if (map.current) { map.current.px += (n.w - l.w) / 2; map.current.py += (n.h - l.h) / 2 } last.current = { ...l, w: n.w, h: n.h } }); o.observe(box.current); return () => o.disconnect()
  }, [fit, pane, floor, from])
  useLayoutEffect(() => () => {
    const s = useStore.getState(), m = map.current, c = now.current; if (!m || !from || s.view !== '2d' || s.beside || s.plan.id !== from.id) return
    lastAt.keep = true; s.set({ cam: { k: c.k / m.q, x: m.x - (m.px - c.x) / m.q, y: m.y - (m.py - c.y) / m.q } })
  }, [from])
  useEffect(() => {
    const el = box.current; if (!el || !flat) return
    const at = (px: number, py: number, by: number) => setCam((c) => { const k = clamp(c.k * by, 0.05, 6), q = k / c.k; return { k, x: px - (px - c.x) * q, y: py - (py - c.y) * q } })
    const wheel = (e: WheelEvent) => { e.preventDefault(); const { r, w, h } = pane(), n = Math.max(0, paneAt(count, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)), c0 = cellOf(count, n); if (e.ctrlKey || e.metaKey) at(e.clientX - r.left - c0.col * w, e.clientY - r.top - c0.row * h, Math.exp(-clamp(e.deltaY, -60, 60) * 0.01)); else setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY })) }
    const zoom = (e: Event) => { const { w, h } = pane(); at(w / 2, h / 2, (e as CustomEvent).detail) }
    el.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('kamer:zoom', zoom); window.addEventListener('kamer:fit', fit)
    return () => { el.removeEventListener('wheel', wheel); window.removeEventListener('kamer:zoom', zoom); window.removeEventListener('kamer:fit', fit) }
  }, [flat, pane, fit, count])
  return <>
    {flat && <div ref={box} data-beside className="absolute inset-0 grid cursor-grab touch-none active:cursor-grabbing" style={{ background: look.bg, gridTemplateColumns: `repeat(${cols * 2}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
      onPointerDown={(e) => { pull.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }} onPointerUp={() => { pull.current = null }} onPointerCancel={() => { pull.current = null }}
      onPointerMove={(e) => { const p = pull.current; if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; pull.current = { x: e.clientX, y: e.clientY }; setCam((c) => ({ ...c, x: c.x + dx, y: c.y + dy })) }}
      onDoubleClick={(e) => { const { r } = pane(), l = panes[paneAt(panes.length, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)]; if (l) { showLayout(l.id); set({ beside: null }) } }}>
      {panes.map((l, n) => <svg key={l.id} style={put(panes.length, n)} className="pointer-events-none block h-full w-full min-w-0 overflow-hidden" aria-label={l.name}><g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
        {yards.length > 0 && <Yards list={yards} k={cam.k} at={'y' + l.id} drop={dropOf(plan)} />}
        <Rooms geo={geo} k={cam.k} at={'r' + l.id} />{l.items.filter((i) => i.h <= 3).map((i) => <ItemShape key={i.id} i={i} look={look} />)}<Walls geo={geo} look={look} />{drawOrder(l.items).map((i) => <ItemShape key={i.id} i={i} look={look} bad={red.get(l.id)?.has(i.id)} />)}
      </g></svg>)}
    </div>}
    {held ? <Faint panes={panes} /> : <Names panes={panes} />}
  </>
}
