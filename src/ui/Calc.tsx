import { useEffect, useRef, useState } from 'react'
import { Delete, Trash2, X } from 'lucide-react'
import { answer, work } from '../model/calc'
import { read, write } from '../model/plans'
import { layoutOf, useStore } from '../store'

type Sum = { q: string; a: string }
const KEYS = ['7', '8', '9', '÷', '(', '4', '5', '6', '×', ')', '1', '2', '3', '−', '%', '0', '.', 'mm', '+', 'm']

/** A calculator that knows its lengths, with everything you worked out before. */
export function Calc() {
  const on = useStore((s) => s.calc), unit = useStore((s) => s.prefs.unit), { set } = useStore.getState()
  const [text, setText] = useState(''), [past, setPast] = useState<Sum[]>(() => read('kamer:sums', [])), box = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null)
  // sizes you can drop in from what's chosen
  const sizes = useStore((s) => { const out: string[] = []; if (s.sel?.type === 'wall') { const e = s.geo.rooms.flatMap((r) => r.edges).find((q) => q.wall === s.sel!.ids[0] && q.len), w = s.geo.byId.get(s.sel.ids[0]); if (w) out.push(`Wall|${e?.len ?? w.len}|1`) } if (s.sel?.type === 'room') { const r = s.geo.rooms.find((q) => q.key === s.sel!.ids[0]); if (r) out.push(`Floor|${r.area}|2`) } if (s.sel?.type === 'item') { const i = layoutOf(s.plan).items.find((q) => q.id === s.sel!.ids[0]); if (i) out.push(`Width|${i.w}|1`, `Depth|${i.d}|1`, `Height|${i.h}|1`) } return out.join('\n') })
  useEffect(() => { if (on) { box.current?.focus(); list.current?.scrollTo({ top: 1e6 }) } }, [on, past.length])
  const fresh = useRef(false) // an answer is showing: a number starts a new sum, a sign carries on from it
  if (!on) return null
  const now = work(text, unit), keep = (l: Sum[]) => { setPast(l); write('kamer:sums', l) }
  const put = (t: string) => { if (fresh.current && /^[\d.(√]/.test(t)) { fresh.current = false; setText(t); requestAnimationFrame(() => { box.current!.focus(); box.current!.setSelectionRange(t.length, t.length) }); return } fresh.current = false; const el = box.current!, a = el.selectionStart ?? text.length, b = el.selectionEnd ?? a; setText(text.slice(0, a) + t + text.slice(b)); requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + t.length, a + t.length) }) }
  const done = () => { if (!now) return; const a = answer(now, unit); if (a !== text.trim()) keep([...past.filter((p) => p.q !== text.trim()).slice(-49), { q: text.trim(), a }]); setText(a); fresh.current = true; requestAnimationFrame(() => box.current?.setSelectionRange(a.length, a.length)) }
  return (
    <section className="glass flex w-[272px] flex-col rounded-[20px] p-3" aria-label="Calculator" onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { if (text) setText(''); else set({ calc: false }) } }}>
      <div className="mb-1 flex items-center justify-between"><h2 className="pl-1 font-semibold">Calculator</h2><span className="flex">{past.length > 0 && <button className="icon !h-8 !w-8" title="Clear the history" aria-label="Clear the history" onClick={() => keep([])}><Trash2 size={14} /></button>}<button className="icon !h-8 !w-8" title="Close (C)" aria-label="Close the calculator" onClick={() => set({ calc: false })}><X size={16} /></button></span></div>
      {past.length > 0 && <div ref={list} className="scroll mb-2 max-h-[190px] min-h-0 space-y-0.5" aria-label="History">{past.map((p, k) => <div key={k} className="rounded-[10px] px-1 text-right tabular-nums hover:bg-hover"><button className="w-full truncate text-right text-[12px] text-muted hover:text-ink" title="Change this sum" onClick={() => { setText(p.q); box.current?.focus() }}>{p.q}</button><button className="w-full truncate text-right font-medium" title="Use this answer" onClick={() => put(p.a)}>{p.a}</button></div>)}</div>}
      <input ref={box} className="field !h-10 text-right !text-[16px]" aria-label="Sum" placeholder="3.2m + 45cm" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); done() } else if (fresh.current && e.key.length === 1 && !e.metaKey && !e.ctrlKey) { fresh.current = false; if (/[\d.(√]/.test(e.key)) setText('') } else if (e.key.length > 1) fresh.current = false }} />
      <p className="h-6 truncate pr-2.5 pt-1 text-right tabular-nums text-soft" aria-live="polite">{now && text.trim() !== answer(now, unit) ? `= ${answer(now, unit)}` : ''}</p>
      {sizes && <div className="mb-2 flex flex-wrap gap-1">{sizes.split('\n').map((s) => { const [name, n, dim] = s.split('|'), a = answer({ n: Number(n), dim: Number(dim) }, unit); return <button key={name} className="rounded-full bg-hover px-2.5 py-1 text-[12px] text-soft hover:text-ink" onClick={() => put(a)}>{name} <b className="font-semibold text-ink">{a}</b></button> })}</div>}
      <div className="grid grid-cols-5 gap-1">{KEYS.map((k) => <button key={k} className="h-9 rounded-[10px] bg-hover font-medium hover:bg-card" onClick={() => put('÷×−+'.includes(k) ? ` ${k} ` : k)}>{k}</button>)}
        <button className="col-span-1 h-9 rounded-[10px] bg-hover" aria-label="Clear" onClick={() => { setText(''); box.current?.focus() }}>C</button><button className="grid h-9 place-items-center rounded-[10px] bg-hover" aria-label="Take back one" onClick={() => { setText(text.trimEnd().slice(0, -1)); box.current?.focus() }}><Delete size={16} /></button><button className="col-span-3 h-9 rounded-[10px] bg-tape font-semibold text-ontape disabled:opacity-40" disabled={!now} onClick={done}>=</button></div>
    </section>
  )
}
