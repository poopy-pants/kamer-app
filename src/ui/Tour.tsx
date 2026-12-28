import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { read, write } from '../model/plans'
import { useStore } from '../store'

/** at: what it's about. When that matches a few things, the light goes round all of them. */
interface Step { title: string; text: string; at: string }
export const TOUR: Step[] = [
  { title: 'Draw your rooms', text: 'Drag out a room with the square, or draw it wall by wall with the tool under it. Type a length while you draw to get it exact.', at: 'nav[aria-label=Tools] [aria-label="Rectangular room"], nav[aria-label=Tools] [aria-label="Draw walls"]' },
  { title: 'Doors and windows', text: 'Pick one, then click a wall. The tool stays on for the next one, until you press Esc.', at: 'nav[aria-label=Tools] [aria-label="Door"], nav[aria-label=Tools] [aria-label="Window"]' },
  { title: 'Put your furniture in', text: 'Click something, then click where it goes. If it turns red, it doesn’t fit there. You can also make your own, at any size.', at: 'aside[aria-label=Furniture]' },
  { title: 'Change anything', text: 'Whatever you pick shows its settings here: sizes, colours, and others like it to swap it for.', at: 'aside[aria-label=Details]' },
  { title: 'Rooms by name', text: 'Click a room’s name for its floor and wall colours. Double-click the name to change it.', at: '[data-name]' },
  { title: 'Floors and layouts', text: 'Add another floor of the house with +. The button beside it keeps different layouts of the same room. X flips between them and Y puts them side by side.', at: '[data-guide=floors]' },
  { title: 'See it in 3D', text: 'Look at it from above, or walk through it: the mouse looks around, the arrow keys move.', at: '[data-guide=views] button:nth-child(3)' },
  { title: 'Your plans', text: 'Kamer saves as you go. In this menu you’ll find your other plans, ways to save and print, and this tutorial.', at: '[data-guide=plan]' },
]
export const startTour = () => useStore.getState().set({ tour: 0, dialog: null })

type Light = { x: number; y: number; w: number; h: number; r: number }
function lightOn(at: string): Light | null {
  const all = [...document.querySelectorAll(at)].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.right > 0 && b.left < innerWidth); if (!all.length) return null
  const list = at === '[data-name]' ? all.slice(0, 1) : all, x0 = Math.min(...list.map((b) => b.left)), y0 = Math.min(...list.map((b) => b.top)), x1 = Math.max(...list.map((b) => b.right)), y1 = Math.max(...list.map((b) => b.bottom))
  const pad = Math.max(2, Math.min(6, x0 - 3, y0 - 3, innerWidth - x1 - 3, innerHeight - y1 - 3)), w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2
  return { x: x0 - pad, y: y0 - pad, w, h, r: Math.min(26, w / 2, h / 2) }
}
const WIDE = 320, GAP = 16

/** A short tutorial that points at one part of the window at a time. By itself the first time, once there's a plan to look at; after that from the plan menu. */
export function Tour() {
  const n = useStore((s) => s.tour), { set, setPrefs } = useStore.getState(), on = n !== null
  const card = useRef<HTMLDivElement>(null), next = useRef<HTMLButtonElement>(null), [light, setLight] = useState<Light | null>(null), [high, setHigh] = useState(190)
  // the very first time
  useEffect(() => {
    if (useStore.getState().dialog !== 'new' || read('kamer:toured', 0)) return
    const t = window.setInterval(() => { const s = useStore.getState(); if (s.dialog || s.tool !== 'select' || !s.geo.rooms.length || s.tour !== null) return; window.clearInterval(t); s.set({ tour: 0 }) }, 900)
    return () => window.clearInterval(t)
  }, [])
  // everything it points at has to be in view, and afterwards the window is as it was
  useEffect(() => {
    if (!on) return
    const s = useStore.getState(), { library, panel, mode, names } = s.prefs, view = s.view
    set({ view: '2d', split: false, tool: 'select', sel: null, carry: null }); setPrefs({ library: true, panel: 'show', mode: 'all', names: true })
    return () => { write('kamer:toured', 1); setPrefs({ library, panel, mode, names }); set({ view }) }
  }, [on])
  const step = n === null ? null : TOUR[n], last = n === TOUR.length - 1
  const go = (to: number) => { let k = to; while (k > 0 && k < TOUR.length && !document.querySelector(TOUR[k].at)) k += to < (n ?? 0) ? -1 : 1; set({ tour: k >= TOUR.length ? null : Math.max(0, k) }) } // nothing there to point at: past it
  useLayoutEffect(() => {
    if (!step) return
    const look = () => { setLight(lightOn(step.at)); if (card.current) setHigh(card.current.offsetHeight) }
    look(); next.current?.focus({ preventScroll: true }); const t = window.setInterval(look, 120)
    return () => window.clearInterval(t)
  }, [step])
  useEffect(() => {
    if (n === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return
      e.stopImmediatePropagation()
      if (e.key === 'Escape') set({ tour: null }); else if (e.key === 'ArrowRight') go(n + 1); else if (e.key === 'ArrowLeft') go(n - 1); else if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault()
    }
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true)
  }, [n])
  if (!step || n === null) return null

  // beside it where there's space, otherwise under or over it
  const W = innerWidth, H = innerHeight, keep = (v: number, hi: number) => Math.max(GAP, Math.min(v, hi - GAP)), l = light, right = l && l.x + l.w + GAP + WIDE < W - GAP, left = l && l.x - GAP - WIDE > GAP
  const spot = !l ? { left: (W - WIDE) / 2, top: (H - high) / 2 }
    : l.y > H - 130 ? { left: keep(l.x + l.w / 2 - WIDE / 2, W - WIDE), top: l.y - GAP - high }
    : l.y + l.h < 130 ? { left: keep(l.x + l.w / 2 - WIDE / 2, W - WIDE), top: l.y + l.h + GAP }
    : right ? { left: l.x + l.w + GAP, top: keep(l.h > H / 2 ? l.y + 24 : l.y + l.h / 2 - high / 2, H - high) } : left ? { left: l.x - GAP - WIDE, top: keep(l.h > H / 2 ? l.y + 80 : l.y + l.h / 2 - high / 2, H - high) } : { left: keep(l.x + l.w / 2 - WIDE / 2, W - WIDE), top: keep(l.y + l.h + GAP, H - high) }
  return (
    <div data-tour role="dialog" aria-modal="true" aria-label="Tutorial" className="fixed inset-0 z-[70]">
      <div className="pointer-events-none absolute transition-all duration-300 ease-out motion-reduce:transition-none" style={{ left: l?.x ?? W / 2, top: l?.y ?? H / 2, width: l?.w ?? 0, height: l?.h ?? 0, borderRadius: l?.r ?? 0, boxShadow: `0 0 0 ${l ? 2.5 : 0}px var(--tape), 0 0 0 200vmax rgb(0 0 0 / .55)` }} />
      <div ref={card} className="glass absolute rounded-[22px] p-5 transition-all duration-300 ease-out motion-reduce:transition-none" style={{ ...spot, width: WIDE }}>
        <div className="flex items-start justify-between gap-3"><h2 className="text-[17px] font-semibold leading-tight">{step.title}</h2><button className="icon !-mr-2 !-mt-1.5 !h-7 !w-7 flex-none" aria-label="Skip the tutorial" title="Skip (Esc)" onClick={() => set({ tour: null })}><X size={15} /></button></div>
        <p className="mt-1.5 leading-relaxed text-soft">{step.text}</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-[12px] tabular-nums text-muted">{n + 1} of {TOUR.length}</span>
          <span className="flex gap-2">{n > 0 && <button className="btn" onClick={() => go(n - 1)}>Back</button>}<button ref={next} className="btn main" onClick={() => go(n + 1)}>{last ? 'Done' : 'Next'}</button></span>
        </div>
      </div>
    </div>
  )
}
