import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Preset, Unit } from '../model/types'
import { uid } from '../model/types'
import { addLoop, addRound, setRoom } from '../model/edit'
import { solve } from '../model/geometry'
import { dropPlan, ell, emptyPlan, examplePlan, listPlans, rect } from '../model/plans'
import { LOOKS, SWATCHES } from '../model/catalog'
import { isStairs, STAIRS } from '../model/stairs'
import { fmt, fmtArea } from '../model/units'
import { shopping, table } from '../model/list'
import { addSomewhere, setMode, useStore } from '../store'
import { path, Shape } from '../canvas/Drawing'
import { canSave, isDesktop, save, tell } from '../services/files'
import { seenPlan } from '../model/modes'
import { fits, page, PAPER, pdf, printable, SCALES } from '../services/print'
import type { Paper } from '../services/print'
import { Compare } from './Layouts'
import { Dialog, Size, Switch } from './bits'
import { checkForUpdatesNow } from './UpdatePrompt'

const close = () => useStore.getState().set({ dialog: null, editing: null })

function NewPlan() {
  const { plan, geo, load, set, setPrefs, prefs } = useStore(), hasWork = geo.walls.length > 0
  const [shape, setShape] = useState<'rect' | 'ell' | 'round' | 'draw'>('rect'), [name, setName] = useState('')
  const [w, setW] = useState(420), [h, setH] = useState(360), [cw, setCw] = useState(160), [ch, setCh] = useState(140)
  const L = shape === 'ell', pts = L ? ell(0, 0, w, h, Math.min(cw, w - 20), Math.min(ch, h - 20)) : rect(0, 0, w, h), pad = Math.max(w, h) * 0.06
  const go = () => {
    const p = emptyPlan(name.trim() || 'My room')
    if (shape !== 'draw') { if (shape === 'round') addRound(p, 0, 0, w, prefs.wallT); else addLoop(p, pts, prefs.wallT); if (name.trim()) setRoom(p, solve(p).rooms[0], { name: name.trim() }) }
    load(p); if (prefs.mode === 'furnish' && !p.walls.length) setMode('build')
    if (shape === 'draw') { setPrefs({ joined: true }); set({ tool: 'wall' }); useStore.getState().say('Click where the first corner goes, then type each wall’s length and press Enter.') }
  }
  const Pick = ({ id, title, d }: { id: typeof shape; title: string; d: string }) => <button aria-pressed={shape === id} className="flex flex-1 flex-col items-center gap-2 rounded-[16px] bg-hover p-3 font-medium" style={shape === id ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => setShape(id)}><svg viewBox="0 0 60 44" className="h-12" fill="none" stroke="currentColor" strokeWidth={4} strokeLinejoin="round"><path d={d} /></svg>{title}</button>
  return (
    <Dialog title={hasWork ? 'New plan' : 'What shape is your room?'} wide onClose={hasWork || plan.layouts[0].items.length ? close : undefined}>
      <div className="flex gap-3"><Pick id="rect" title="Rectangle" d="M6 5H54V39H6Z" /><Pick id="ell" title="L-shape" d="M6 5H54V23H34V39H6Z" /><Pick id="round" title="Round" d="M30 5A17 17 0 1 1 29.9 5Z" /><Pick id="draw" title="Draw your own" d="M6 39V5H40L54 20V39H30" /></div>
      <div className="mt-5 grid grid-cols-[1fr_230px] gap-6">
        <div className="space-y-3">
          <label className="block"><span className="lab">Name</span><input className="field" value={name} placeholder="Lounge, bedroom, ground floor…" maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') go() }} /></label>
          {shape === 'round' && <Size label="Across the middle" value={w} min={100} onSet={setW} />}
          {(shape === 'rect' || L) && <div className="flex gap-2"><Size label="Width" value={w} min={50} onSet={setW} /><Size label="Length" value={h} min={50} onSet={setH} /></div>}
          {L && <div className="flex gap-2"><Size label="Missing corner, width" value={cw} min={10} max={w - 20} onSet={setCw} /><Size label="Missing corner, length" value={ch} min={10} max={h - 20} onSet={setCh} /></div>}
          <label className="block"><span className="lab">Measure in</span><Units /></label>
          <p className="text-[12px] text-muted">{shape === 'draw' ? 'For slanted walls and odd corners. You type the length and angle of each wall as you go.' : 'Measure from wall to wall, inside the room. You can change everything later.'}</p>
        </div>
        <div className="grid place-items-center rounded-[16px] p-3" style={{ background: 'var(--thumb)' }}>{shape === 'draw' ? <svg viewBox="0 0 200 170" className="w-full" fill="none"><path d="M30 145V25H120L170 70V145H95" stroke="#30343b" strokeWidth={7} strokeLinejoin="round" /><circle cx={95} cy={145} r={6} fill="#f6c945" stroke="#23262c" strokeWidth={2} /></svg>
          : <div className="w-full text-center text-[#23262c]"><svg viewBox={`${-pad} ${-pad} ${w + pad * 2} ${(shape === 'round' ? w : h) + pad * 2}`} className="mx-auto max-h-[170px] w-full"><path d={shape === 'round' ? `M0 ${w / 2}A${w / 2} ${w / 2} 0 1 1 ${w} ${w / 2}A${w / 2} ${w / 2} 0 1 1 0 ${w / 2}Z` : path(pts)} fill="#dcc7a6" stroke="#30343b" strokeWidth={pad * 0.6} strokeLinejoin="miter" /></svg><p className="mt-1 text-[12px]">{fmtArea(shape === 'round' ? (Math.PI * w * w) / 4 : w * h - (L ? Math.min(cw, w - 20) * Math.min(ch, h - 20) : 0), prefs.unit)}</p></div>}</div>
      </div>
      <div className="mt-6 flex justify-between"><button className="btn" onClick={() => { load(examplePlan()); setPrefs({}) }}>Look at an example first</button><button className="btn main" onClick={go}>{shape === 'draw' ? 'Start drawing' : 'Make the room'}</button></div>
    </Dialog>
  )
}
function Units() { const u = useStore((s) => s.prefs.unit); return <select className="field" value={u} onChange={(e) => useStore.getState().setPrefs({ unit: e.target.value as Unit })}><option value="cm">Centimetres</option><option value="m">Metres</option><option value="mm">Millimetres</option><option value="ft">Feet and inches</option></select> }

function Plans() {
  const { plan, load } = useStore(), [list, setList] = useState(listPlans), [sure, setSure] = useState('')
  return (
    <Dialog title="My plans" onClose={close}>
      <ul className="space-y-1">{list.map((p) => <li key={p.id} className="flex items-center gap-1 rounded-[14px] hover:bg-hover">
        <button className="min-w-0 flex-1 px-3 py-2.5 text-left" onClick={() => (p.id === plan.id ? close() : load(p))}><span className="block truncate font-medium">{p.name}{p.id === plan.id ? ' (open)' : ''}</span><span className="text-[12px] text-muted">Changed {new Date(p.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</span></button>
        {p.id !== plan.id && (sure === p.id ? <button className="btn bad mr-2" onClick={() => { dropPlan(p.id); setList(listPlans()) }}>Delete for good</button> : <button className="icon mr-1" aria-label={`Delete ${p.name}`} onClick={() => setSure(p.id)}><Trash2 size={16} /></button>)}
      </li>)}</ul>
      <button className="btn main mt-4 w-full" onClick={() => useStore.getState().set({ dialog: 'new' })}>New plan</button>
    </Dialog>
  )
}

function Custom() {
  const { editing, mine } = useStore(), { setMine } = useStore.getState()
  const [p, setP] = useState<Preset>(editing ?? { id: uid(), cat: 'My furniture', custom: true, kind: 'box', name: '', w: 100, d: 50, h: 75, z: 0, color: SWATCHES[2] })
  const up = (x: Partial<Preset>) => setP((q) => ({ ...q, ...x })), m = Math.max(p.w, p.d) * 1.12
  const keep = (put: boolean) => { const done = { ...p, name: p.name.trim() || 'My furniture' }; setMine(editing ? mine.map((x) => (x.id === p.id ? done : x)) : [done, ...mine]); close(); if (put) addSomewhere(done, { x: 0, y: 0 }) }
  return (
    <Dialog title={editing ? 'Change your furniture' : 'Make your own'} wide onClose={close}>
      <div className="grid grid-cols-[1fr_230px] gap-6">
        <div className="space-y-3">
          <label className="block"><span className="lab">Name</span><input className="field" autoFocus value={p.name} maxLength={60} placeholder="Ouma’s sideboard" onChange={(e) => up({ name: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') keep(true) }} /></label>
          <div className="flex gap-2"><Size label="Width" value={p.w} min={1} max={2000} onSet={(w) => up({ w })} /><Size label="Depth" value={p.d} min={1} max={2000} onSet={(d) => up({ d })} /><Size label="Height" value={p.h} min={0.5} max={600} onSet={(h) => up({ h })} /></div>
          <div className="flex gap-2"><label className="min-w-0 flex-1"><span className="lab">Looks like</span><select className="field" value={p.kind} onChange={(e) => up({ kind: e.target.value })}>{(isStairs(p.kind) ? STAIRS.map((s) => [s.kind, s.name]) : LOOKS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><div className="w-[104px]"><Size label="Off the floor" value={p.z ?? 0} max={500} onSet={(z) => up({ z })} /></div></div>
          <div><span className="lab">Colour</span><div className="flex flex-wrap gap-2">{SWATCHES.map((c) => <button key={c} className="sw" data-on={c === p.color} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => up({ color: c })} />)}<input type="color" aria-label="Any colour" value={p.color} onChange={(e) => up({ color: e.target.value })} /></div></div>
        </div>
        <div className="grid place-items-center rounded-[16px] p-4" style={{ background: 'var(--thumb)' }}><svg viewBox={`${-m / 2} ${-m / 2} ${m} ${m}`} className="aspect-square w-full"><Shape i={{ ...p, ...p.opt }} /></svg></div>
      </div>
      <div className="mt-6 flex justify-between gap-2">{editing ? <button className="btn bad" onClick={() => { setMine(mine.filter((x) => x.id !== p.id)); close() }}>Delete</button> : <button className="btn" onClick={() => keep(false)}>Only keep in My furniture</button>}<button className="btn main" onClick={() => keep(!editing)}>{editing ? 'Save changes' : 'Add to the room'}</button></div>
    </Dialog>
  )
}

const CMD = /Mac/.test(navigator.userAgent) ? '⌘' : 'Ctrl+'
const KEYS: [string, [string, string][]][] = [
  ['Everyday', [[`${CMD}Z`, 'Undo'], [`⇧${CMD}Z`, 'Redo'], [`${CMD}C`, 'Copy'], [`${CMD}X`, 'Cut'], [`${CMD}V`, 'Paste'], [`${CMD}D`, 'Duplicate'], [`${CMD}A`, 'Choose all furniture'], [`${CMD}G`, 'Group (with Shift: ungroup)'], ['Backspace', 'Delete what’s chosen'], ['Esc', 'Let go of everything'], [`${CMD}S`, 'Save to a file'], [`${CMD}O`, 'Open a file'], [`${CMD}N`, 'New plan'], [`${CMD}P`, 'Print or save as PDF']]],
  ['Tools', [['V', 'Select'], ['R', 'Rectangular room'], ['W', 'Draw walls'], ['D', 'Door'], ['N', 'Window'], ['T', 'Measure'], ['P', 'Trace a photo'], ['S', 'Stairs'], ['G', 'Driveways, lawns and paving'], ['K', 'Fit a kitchen'], ['A', 'Name a part of a room'], ['C', 'Calculator'], ['Shift while drawing', 'Straight or 45°'], ['Alt while drawing', 'Ignore snapping'], ['Esc', 'Put the tool down']]],
  ['Furniture', [['Click, then click', 'Pick it up, put it down'], ['Shift + click', 'Put down more of the same'], ['Alt + drag', 'Drag out a copy'], ['Right-click', 'More options'], ['Q / E', 'Turn 90°'], ['[ / ]', 'Turn 15°'], ['Shift while resizing', 'Keep the proportions'], ['Double-click', 'One item in a group'], ['Shift while turning', '15° steps'], ['Shift while moving', 'Ignore snapping'], ['Arrows', 'Move 1 cm (Shift: 10 cm)'], ['B', 'Back against the wall']]],
  ['View', [[`${CMD}1`, 'Everything'], [`${CMD}2`, 'Structure only'], [`${CMD}3`, 'Furniture only'], ['F', 'Furniture list'], ['H', 'Hide names and sizes'], ['I', 'Side panel'], ['3', 'Plan or 3D'], ['0', 'Show everything'], ['Space + drag', 'Move around'], [`${CMD}scroll`, 'Zoom'], ['Page up / down', 'Floor above or below'], [`${/Mac/.test(navigator.userAgent) ? '⌥' : 'Alt+'}1 to 9`, 'Show that layout'], ['X', 'Flip between the last two layouts'], ['Y', 'Layouts side by side'], ['M', 'Magnet'], ['L', 'Lock walls'], ['?', 'This list']]],
]
function List() {
  const plan = useStore((s) => s.plan), u = useStore((s) => s.prefs.unit), lines = useMemo(() => shopping(plan), [plan]), size = (n: number) => fmt(n, u, false), n = lines.reduce((s, l) => s + l.count, 0)
  const copy = () => tell(async () => { await navigator.clipboard.writeText(table(lines, '\t', size, u)); return 'Copied. Paste it into a spreadsheet.' })
  const file = () => tell(async () => ((await save('\ufeff' + table(lines, ',', size, u), `${plan.name} furniture`, 'csv', 'Spreadsheet (CSV)')) ? 'List saved' : null))
  return (
    <Dialog title="Furniture list" wide onClose={close}>
      {!lines.length ? <p className="text-soft">There’s no furniture in this plan yet.</p> : <>
        <p className="mb-3 text-soft">{n} {n === 1 ? 'thing' : 'things'} in this layout{(plan.others?.length ?? 0) > 0 ? ', on every floor' : ''}. Sizes are width × depth × height.</p>
        <div className="scroll max-h-[48vh] rounded-[14px] bg-hover px-3"><table className="w-full text-left"><thead className="text-[12px] text-muted"><tr><th className="py-2 font-normal">Item</th><th className="py-2 font-normal">Size</th><th className="py-2 font-normal">Room</th></tr></thead><tbody>{lines.map((l, k) => <tr key={k} className="border-t border-line"><td className="py-2 pr-3"><span className="mr-2 inline-block h-3 w-3 rounded-full align-[-1px]" style={{ background: l.color, boxShadow: 'inset 0 0 0 1px rgb(var(--shade) / .25)' }} />{l.count > 1 && <b className="mr-1 font-semibold">{l.count} ×</b>}{l.name}</td><td className="py-2 pr-3 tabular-nums text-soft">{[l.w, ...(l.d ? [l.d] : [])].map(size).join(' × ')} × {fmt(l.h, u)}</td><td className="py-2 text-soft">{l.room}</td></tr>)}</tbody></table></div>
        <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => void copy()}>Copy for a spreadsheet</button>{canSave() && <button className="btn main" onClick={() => void file()}>Save as CSV</button>}</div>
      </>}
    </Dialog>
  )
}
function Keys() {
  return <Dialog title="Keyboard shortcuts" wide onClose={close}><div className="columns-2 gap-8">{KEYS.map(([name, list]) => <section key={name} className="mb-5 break-inside-avoid"><h3 className="mb-2 font-medium">{name}</h3><dl className="space-y-1.5">{list.map(([k, t]) => <div key={k} className="flex items-center justify-between gap-3"><dt className="text-soft">{t}</dt><dd><kbd>{k}</kbd></dd></div>)}</dl></section>)}</div></Dialog>
}
function Print() {
  const whole = useStore((s) => s.plan), mode = useStore((s) => s.prefs.mode), [yard, setYard] = useState(true), plan = useMemo(() => { const p = seenPlan(mode, whole); return yard ? p : { ...p, yard: undefined } }, [mode, whole, yard]), unit = useStore((s) => s.prefs.unit), several = (plan.others?.length ?? 0) > 0
  const [paper, setPaper] = useState<Paper>('A4'), [want, setWant] = useState(0), [every, setEvery] = useState(several), [busy, setBusy] = useState(false)
  const floors = useMemo(() => printable(plan, every), [plan, every]), ok = SCALES.filter((s) => floors.every((f) => fits(f.b, paper, s))), scale = ok.includes(want) ? want : ok[0]
  const pages = useMemo(() => (scale ? floors.map((f) => page(plan, f, paper, scale, unit)) : []), [floors, paper, scale, plan, unit])
  if (!floors.length) return <Dialog title="Print or save as PDF" onClose={close}><p className="text-soft">There’s nothing to print yet. Draw a room first.</p></Dialog>
  const go = async () => { setBusy(true); await tell(async () => ((await save(await pdf(pages), `${plan.name} 1-${scale}`, 'pdf', 'PDF')) ? 'PDF saved. Print it at 100% to keep the scale.' : null)); setBusy(false); close() }
  return (
    <Dialog title="Print or save as PDF" wide onClose={close}>
      <div className="grid grid-cols-[1fr_290px] gap-6">
        <div className="space-y-3">
          <label className="block"><span className="lab">Paper</span><select className="field" value={paper} onChange={(e) => setPaper(e.target.value as Paper)}>{Object.keys(PAPER).map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className="block"><span className="lab">Scale</span><select className="field" value={scale ?? ''} onChange={(e) => setWant(Number(e.target.value))}>{ok.map((s) => <option key={s} value={s}>1:{s}{s === ok[0] ? ' (as big as fits)' : ''}</option>)}</select></label>
          {several && <Switch label="Every floor" hint="One page each" on={every} onSet={setEvery} />}
          {!!whole.yard?.length && <Switch label="The ground outside" hint="Leave it out for a bigger house on paper" on={yard} onSet={setYard} />}
          {mode === 'build' && <p className="text-[12px] text-muted">Only the structure prints, because that’s the mode you’re in.</p>}
          <p className="text-[12px] text-muted">{scale ? `1 cm on paper is ${fmt(scale, unit)} in real life. When you print the PDF, choose “100%” or “Actual size”, not “Fit to page”. There’s a ruler at the bottom to check it.` : 'This plan is too big for that paper at any of the usual scales. Try bigger paper.'}</p>
        </div>
        <div className="scroll grid max-h-[340px] place-items-center gap-3 rounded-[16px] p-4" style={{ background: 'var(--thumb)' }}>{pages.map((p, n) => <img key={n} alt={`Page ${n + 1}: ${p.name}`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(p.svg)}`} className="max-h-[300px] w-auto max-w-full shadow-[0_2px_10px_rgb(0_0_0/0.25)]" />)}</div>
      </div>
      <div className="mt-6 flex justify-end">{canSave() ? <button className="btn main" disabled={busy || !scale} onClick={() => void go()}>{busy ? 'Making the PDF…' : 'Save as PDF'}</button> : <p className="text-muted">Saving works in the desktop app.</p>}</div>
    </Dialog>
  )
}
function Prefs() {
  const { prefs, setPrefs } = useStore()
  return (
    <Dialog title="Settings" onClose={close}>
      <div className="space-y-3">
        <div className="flex gap-2"><label className="flex-1"><span className="lab">Measure in</span><Units /></label><label className="flex-1"><span className="lab">Theme</span><select className="field" value={prefs.theme} onChange={(e) => setPrefs({ theme: e.target.value as 'dark' | 'light' })}><option value="dark">Dark</option><option value="light">Light</option></select></label></div>
        <Size label="Thickness of new walls" value={prefs.wallT} min={2} max={100} onSet={(wallT) => setPrefs({ wallT })} />
        <Switch label="Say when it’s tight" hint="Too little space to open or use something" on={prefs.space} onSet={(space) => setPrefs({ space })} />
        <Switch label="Show room names" on={prefs.names} onSet={(names) => setPrefs({ names })} />
        <Switch label="Show wall sizes" on={prefs.dims} onSet={(dims) => setPrefs({ dims })} />
        {isDesktop && <><Switch label="Look for new versions automatically" hint="Asks GitHub when Kamer opens, and offers a new version when there is one" on={prefs.autoUpdate} onSet={(autoUpdate) => setPrefs({ autoUpdate })} /><button className="btn w-full" onClick={() => { close(); checkForUpdatesNow() }}>Check for updates now</button></>}
        <button className="btn w-full" onClick={() => useStore.getState().set({ dialog: 'keys' })}>Keyboard shortcuts</button>
      </div>
    </Dialog>
  )
}
export function Dialogs() { const d = useStore((s) => s.dialog); return d === 'new' ? <NewPlan /> : d === 'plans' ? <Plans /> : d === 'custom' ? <Custom /> : d === 'settings' ? <Prefs /> : d === 'print' ? <Print /> : d === 'keys' ? <Keys /> : d === 'list' ? <List /> : d === 'compare' ? <Compare close={close} /> : null }
