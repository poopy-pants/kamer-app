import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { fmt, parse } from '../model/units'
import { joinSteps, useStore } from '../store'

/** Drag left or right on a number to change it (Shift: ten times as fast). A plain click still types. */
function useScrub(change: (steps: number) => void) {
  const latest = useRef(change); latest.current = change
  const drag = useRef<{ x: number; rest: number; moved: boolean } | null>(null), [on, setOn] = useState(false)
  const end = (e: React.PointerEvent<HTMLInputElement>, typed: boolean) => {
    const d = drag.current; drag.current = null
    if (!d) return
    joinSteps(false); setOn(false)
    if (!d.moved && typed) { e.currentTarget.focus(); e.currentTarget.select() }
  }
  return {
    'data-scrub': on || undefined,
    onPointerDown: (e: React.PointerEvent<HTMLInputElement>) => {
      if (e.button !== 0 || document.activeElement === e.currentTarget) return // already typing: leave the text alone
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, rest: 0, moved: false }
    },
    onMouseDown: (e: React.MouseEvent<HTMLInputElement>) => { if (drag.current) e.preventDefault() },
    onPointerMove: (e: React.PointerEvent<HTMLInputElement>) => {
      const d = drag.current; if (!d) return
      if (!d.moved) { if (Math.abs(e.clientX - d.x) < 4) return; d.moved = true; d.x = e.clientX; joinSteps(true); setOn(true); return }
      d.rest += ((e.clientX - d.x) / 2) * (e.shiftKey ? 10 : 1); d.x = e.clientX
      const n = Math.trunc(d.rest); if (n) { d.rest -= n; latest.current(n) }
    },
    onPointerUp: (e: React.PointerEvent<HTMLInputElement>) => end(e, true),
    onPointerCancel: (e: React.PointerEvent<HTMLInputElement>) => end(e, false),
  }
}

/** A size you can type in any unit. Enter or leaving the box applies it; Esc puts it back. */
export function Size({ label, value, onSet, min = 0, max = 5000, focus = 0 }: { label: string; value: number; onSet: (cm: number) => void; min?: number; max?: number; focus?: number }) {
  const u = useStore((s) => s.prefs.unit), [text, setText] = useState<string | null>(null), box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!focus) return
    const go = () => { box.current?.focus(); box.current?.select() }
    go()
    const t = setTimeout(() => { if (document.activeElement !== box.current) go() }, 60) // the panel may still be sliding out
    return () => clearTimeout(t)
  }, [focus])
  const n = text === null ? value : parse(text, u), bad = text !== null && (n === null || n < min || n > max)
  const scrub = useScrub((k) => { const to = Math.max(min, Math.min(max, value + k * (u === 'ft' ? 1.27 : 1))); if (Math.abs(to - value) > 0.005) onSet(to) })
  const apply = () => { if (text !== null && !bad && n !== null && Math.abs(n - value) > 0.005) onSet(n); setText(null) }
  return (
    <label className="block min-w-0 flex-1"><span className="lab">{label}</span>
      <input ref={box} {...scrub} data-editing={text !== null || undefined} className="field scrub" value={text ?? fmt(value, u, u !== 'ft')} aria-invalid={bad} title={bad ? `Between ${fmt(min, u)} and ${fmt(max, u)}` : 'Drag to change, or click to type'}
        onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={apply}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') { apply(); e.currentTarget.select() }
          if (e.key === 'Escape') { setText(null); e.currentTarget.blur() }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setText(null); onSet(Math.max(min, Math.min(max, Math.round(value) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)))) }
        }} />
    </label>
  )
}
export function Angle({ label, value, onSet }: { label: string; value: number; onSet: (deg: number) => void }) {
  const [text, setText] = useState<string | null>(null), scrub = useScrub((k) => onSet(value + k))
  const apply = () => { const n = Number(text?.replace('°', '').replace(',', '.')); if (text !== null && text.trim() && Number.isFinite(n) && Math.abs(n - value) > 0.005) onSet(n); setText(null) }
  return (
    <label className="block min-w-0 flex-1"><span className="lab">{label}</span>
      <input {...scrub} data-editing={text !== null || undefined} title="Drag to change, or click to type" className="field scrub" value={text ?? `${Math.round(value * 10) / 10}°`} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={apply}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { apply(); e.currentTarget.select() } if (e.key === 'Escape') { setText(null); e.currentTarget.blur() } }} />
    </label>
  )
}
export function Words({ label, value, onSet, placeholder }: { label: string; value: string; onSet: (t: string) => void; placeholder?: string }) {
  const [text, setText] = useState<string | null>(null)
  const apply = () => { if (text !== null && text.trim() !== value) onSet(text.trim()); setText(null) }
  return <label className="block"><span className="lab">{label}</span><input className="field" maxLength={60} placeholder={placeholder} value={text ?? value} onChange={(e) => setText(e.target.value)} onBlur={apply} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setText(null) } }} /></label>
}
export function Switch({ label, on, onSet, hint }: { label: string; on: boolean; onSet: (b: boolean) => void; hint?: string }) {
  return (
    <button role="switch" aria-checked={on} className="flex w-full items-center justify-between gap-3 py-1.5 text-left" onClick={() => onSet(!on)}>
      <span><span className="block">{label}</span>{hint && <span className="block text-[12px] text-muted">{hint}</span>}</span>
      <span className={`relative h-5 w-9 flex-none rounded-full ${on ? 'bg-tape' : 'bg-line'}`}><span className={`absolute top-[3px] h-3.5 w-3.5 rounded-full transition-[left] ${on ? 'left-[19px] bg-ontape' : 'left-[3px] bg-ink'}`} /></span>
    </button>
  )
}
export function Dialog({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus() }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`glass scroll max-h-full w-full rounded-[28px] p-6 outline-none ${wide ? 'max-w-[680px]' : 'max-w-[420px]'}`}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-[20px] font-semibold">{title}</h2>{onClose && <button className="icon -mr-2" aria-label="Close" onClick={onClose}><X size={18} /></button>}</div>
        {children}
      </div>
    </div>
  )
}
