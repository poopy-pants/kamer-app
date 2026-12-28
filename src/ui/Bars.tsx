import { useEffect, useMemo, useRef, useState } from 'react'
import { Calculator, RulerDimensionLine, Tag, Columns2, Trees, BrickWall, Layers, Sofa, Keyboard, Printer, PanelRight, AppWindow, Armchair, ImageUp, Box, ChevronDown, Download, FileImage, FolderOpen, Lock, LockOpen, Magnet, Maximize, Minus, MousePointer2, Plus, Redo2, Ruler, Save, SaveAll, Settings, Spline, SquareDashed, Undo2 } from 'lucide-react'
import { DoorOpen, Footprints, SquareSplitHorizontal, GraduationCap, Pencil } from 'lucide-react'
import { Floors } from './Floors'
import { Layouts } from './Layouts'
import type { Plan, Tool } from '../model/types'
import { bounds, solve } from '../model/geometry'
import { path } from '../canvas/Drawing'
import { startTour } from './Tour'
import { listPlans } from '../model/plans'
import { MODES, mayTool } from '../model/modes'
import { goTo, here, storeys } from '../model/storeys'
import { setSplit, toPlan, setMode, useStore } from '../store'
import { addPhoto, canSave, exportPng, exportSvg, isDesktop, openPlanFile, savePlanFile } from '../services/files'

const TOOLS: [Tool, string, string, typeof Box][] = [['select', 'Select and move', 'V', MousePointer2], ['room', 'Rectangular room', 'R', SquareDashed], ['wall', 'Draw walls', 'W', Spline], ['door', 'Door', 'D', DoorOpen], ['window', 'Window', 'N', AppWindow], ['tape', 'Measure', 'T', Ruler]]

/** The first time this asks for a photo; after that it picks the one that's there. */
export function pickPhoto() { const { plan, set } = useStore.getState(); toPlan(); if (!plan.trace) return addPhoto(); set({ tool: 'select', peek: true, sel: { type: 'trace', ids: [] } }) }

/** The panels make way while you draw, so asking for the furniture then also puts the drawing tool down. */
export function toggleLibrary() { const { tool, prefs, set, setPrefs } = useStore.getState(); setPrefs({ library: tool !== 'select' || !prefs.library }); if (tool !== 'select') set({ tool: 'select' }) }

/** Opens the furniture list at the stairs. */
export function showStairs() { const { set, setPrefs, view, walking } = useStore.getState(); setPrefs({ library: true }); set({ section: '' }); set({ tool: 'select', view: walking ? '2d' : view, section: 'Stairs' }) }

export function Rail() {
  const { tool, prefs, plan, sel, calc } = useStore(), mode = prefs.mode, { set, setPrefs } = useStore.getState()
  const B = ({ label, k, on, onClick, children }: { label: string; k: string; on: boolean; onClick: () => void; children: React.ReactNode }) => <div className="has-tip relative"><button className="icon !h-[clamp(24px,calc((100vh-200px)/16),40px)] !w-10" data-on={on} aria-label={label} aria-pressed={on} onClick={onClick}>{children}</button><span className="tip">{label}{k && <> <span className="opacity-60">{k}</span></>}</span></div>
  return (
    <nav className="glass absolute left-4 top-[76px] z-10 flex max-h-[calc(100%-92px)] w-[48px] flex-col items-center gap-[3px] rounded-[24px] p-1" aria-label="Tools">
      {mode !== 'build' && <B label={prefs.library && tool === 'select' ? 'Hide furniture' : 'Furniture'} k="F" on={prefs.library && tool === 'select'} onClick={toggleLibrary}><Armchair size={19} /></B>}
      {mode !== 'furnish' && <B label={mode === 'build' ? 'Stairs and pillars' : 'Stairs'} k={mode === 'build' ? 'F' : 'S'} on={mode === 'build' && prefs.library && tool === 'select'} onClick={mode === 'build' ? toggleLibrary : showStairs}><svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 20h4.500v-4.500H12V11h4.500V6.500H21" /></svg></B>}
      <span className="my-1 h-px w-6 bg-line" />
      {TOOLS.filter(([t]) => mayTool(mode, t)).map(([t, label, k, I]) => <B key={t} label={label} k={k} on={tool === t} onClick={() => { if (t !== 'select') toPlan(); set({ tool: t, ...(t !== 'select' ? { sel: null } : {}) }) }}><I size={18} /></B>)}
      <span className="my-1 h-px w-6 bg-line" />
      {mode !== 'furnish' && <B label="Driveways, lawns and paving" k="G" on={tool === 'yard'} onClick={drawGround}><Trees size={18} /></B>}
      <B label="Name a part of a room" k="A" on={tool === 'zone'} onClick={() => { toPlan(); set({ tool: 'zone', sel: null, carry: null, view: '2d' }) }}><Tag size={18} /></B>
      {mode !== 'furnish' && <B label={plan.trace ? 'Photo to trace' : 'Trace a photo'} k="P" on={sel?.type === 'trace' || tool === 'scale'} onClick={pickPhoto}><ImageUp size={18} /></B>}
      <B label={prefs.magnet ? 'Magnet is on' : 'Magnet is off'} k="M" on={prefs.magnet} onClick={() => setPrefs({ magnet: !prefs.magnet })}><Magnet size={18} /></B>
      {mode !== 'furnish' && <B label={prefs.lockWalls ? 'Walls are locked' : 'Lock walls'} k="L" on={prefs.lockWalls} onClick={() => setPrefs({ lockWalls: !prefs.lockWalls })}>{prefs.lockWalls ? <Lock size={18} /> : <LockOpen size={18} />}</B>}
      <B label="Calculator" k="C" on={calc} onClick={() => set({ calc: !calc })}><Calculator size={18} /></B>
    </nav>
  )
}

const MODE_ICONS = { all: Layers, build: BrickWall, furnish: Sofa }

function Menu({ button, children, align = 'left' }: { button: (open: () => void, on: boolean) => React.ReactNode; children: (close: () => void) => React.ReactNode; align?: 'left' | 'right' }) {
  const [on, setOn] = useState(false), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!on) return; const out = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOn(false) }; window.addEventListener('pointerdown', out, true); window.addEventListener('keydown', out); return () => { window.removeEventListener('pointerdown', out, true); window.removeEventListener('keydown', out) } }, [on])
  return <div ref={box} className="relative">{button(() => setOn(!on), on)}{on && <div className={`glass absolute top-[44px] z-30 w-[296px] rounded-[22px] p-2 ${align === 'right' ? 'right-0' : 'left-0'}`}>{children(() => setOn(false))}</div>}</div>
}
const Item = ({ icon: I, children, onClick, bad }: { icon: typeof Box; children: React.ReactNode; onClick: () => void; bad?: boolean }) => <button className={`flex h-9 w-full items-center gap-3 rounded-[12px] px-3 text-left hover:bg-hover ${bad ? 'text-warn' : ''}`} onClick={onClick}><I size={16} className="flex-none opacity-70" />{children}</button>

/** A plan, small: only its walls and floors, enough to know it by. */
const Mini = ({ p }: { p: Plan }) => { const g = useMemo(() => solve(storeys(p)[0]), [p]), b = bounds(g, []); return <span className="grid h-8 w-10 flex-none place-items-center rounded-[8px]" style={{ background: 'var(--thumb)' }}>{b && <svg viewBox={`${b.x - 20} ${b.y - 20} ${b.w + 40} ${b.h + 40}`} className="h-[26px] w-[34px]" aria-hidden>{g.rooms.map((r) => <path key={r.key} d={path(r.poly)} fill="#dcc7a6" />)}{g.walls.map((w, n) => <path key={n} d={path(w.quad)} fill="#30343b" stroke="#30343b" strokeWidth={Math.max(b.w, b.h) / 45} />)}</svg>}</span> }
const when = (t: number) => { const d = new Date(t), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return days === 0 ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : days === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }
const Head = ({ children }: { children: string }) => <p className="px-3 pb-1 pt-3 text-[12px] text-muted">{children}</p>
const Tile = ({ icon: I, name, title, onClick }: { icon: typeof Box; name: string; title: string; onClick: () => void }) => <button title={title} className="flex flex-1 flex-col items-center gap-1.5 rounded-[12px] bg-hover px-1 py-2.5 text-[12px] font-medium text-soft hover:text-ink" onClick={onClick}><I size={17} />{name}</button>

/** Everything about plans as a whole: which one, the ones before it, and getting it out of Kamer. */
function PlanMenu({ run }: { run: (f: () => void) => () => void }) {
  const { plan, prefs } = useStore(), { set, edit, load } = useStore.getState(), [past] = useState(() => listPlans().filter((p) => p.id !== plan.id)), show = (dialog: 'new' | 'plans' | 'compare' | 'print' | 'settings' | 'keys') => run(() => set({ dialog }))
  return <><div className="scroll max-h-[calc(100vh-142px)]">
    <label className="relative block"><input className="field !h-10 !pr-9 font-semibold" aria-label="Plan name" title="Click to rename this plan" defaultValue={plan.name} maxLength={60} onFocus={(e) => e.target.select()} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== plan.name) edit((p) => { p.name = n }) }} /><Pencil size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" /></label>
    <div className="mt-2 flex gap-2"><button className="btn flex-1" onClick={show('new')}><Plus size={16} />New</button><button className="btn flex-1" onClick={run(openPlanFile)}><FolderOpen size={16} />Open file</button></div>
    {past.length > 0 && <><Head>Recent</Head>
      {past.slice(0, 3).map((p) => <button key={p.id} data-recent className="flex h-11 w-full items-center gap-3 rounded-[12px] px-2 text-left hover:bg-hover" onClick={run(() => load(p))}><Mini p={p} /><span className="min-w-0 flex-1 truncate">{p.name}</span><span className="flex-none pr-1 text-[12px] text-muted">{when(p.updated)}</span></button>)}
      <button className="flex h-8 w-full items-center rounded-[12px] px-3 text-[12px] font-medium text-soft hover:bg-hover hover:text-ink" onClick={show('plans')}>All plans</button></>}
    <Head>This plan</Head>
    {prefs.mode !== 'build' && <Item icon={Columns2} onClick={show('compare')}>{plan.layouts.length > 1 ? 'Compare layouts' : 'Try another layout'}</Item>}
    {canSave() && <><Item icon={Save} onClick={run(() => void savePlanFile())}>{isDesktop ? 'Save' : 'Save to a file'}</Item>
      {isDesktop && <Item icon={SaveAll} onClick={run(() => void savePlanFile(true))}>Save as a new file</Item>}
      <Head>Export</Head>
      <div className="flex gap-1.5 px-1"><Tile icon={Printer} name="Print, PDF" title="Print it, or save it as a PDF, at a real scale" onClick={show('print')} /><Tile icon={FileImage} name="Picture" title="A PNG picture" onClick={run(exportPng)} /><Tile icon={Download} name="Drawing" title="An SVG drawing, for other design apps" onClick={run(exportSvg)} /></div></>}
    </div>
    <div className="mt-2 flex justify-between border-t border-line pt-2 text-[12px] text-soft">{([[Settings, 'Settings', show('settings')], [Keyboard, 'Shortcuts', show('keys')], [GraduationCap, 'Tutorial', run(startTour)]] as const).map(([I, name, go]) => <button key={name} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[12px] hover:bg-hover hover:text-ink" onClick={go}><I size={15} />{name}</button>)}</div>
  </>
}

/** Closer, further, or everything. */
export function Zoom({ labels }: { labels?: boolean }) {
  const { names, dims } = useStore((s) => s.prefs), { setPrefs } = useStore.getState()
  return (
    <div className="glass flex h-10 items-center gap-0.5 rounded-full p-1">
      {labels && <><button className="icon !h-8 !w-8" aria-pressed={names} style={{ opacity: names ? 1 : 0.4 }} title={`${names ? 'Hide' : 'Show'} the room names`} aria-label="Room names" onClick={() => setPrefs({ names: !names })}><Tag size={15} /></button>
      <button className="icon !h-8 !w-8" aria-pressed={dims} style={{ opacity: dims ? 1 : 0.4 }} title={`${dims ? 'Hide' : 'Show'} the wall sizes`} aria-label="Wall sizes" onClick={() => setPrefs({ dims: !dims })}><RulerDimensionLine size={16} /></button><span className="mx-0.5 h-5 w-px bg-line" /></>}
      <button className="icon !h-8 !w-8" title="Zoom out" aria-label="Zoom out" onClick={() => window.dispatchEvent(new CustomEvent('kamer:zoom', { detail: 1 / 1.25 }))}><Minus size={16} /></button>
      <button className="icon !h-8 !w-8" title="Show everything (0)" aria-label="Show everything" onClick={() => window.dispatchEvent(new Event('kamer:fit'))}><Maximize size={15} /></button>
      <button className="icon !h-8 !w-8" title="Zoom in" aria-label="Zoom in" onClick={() => window.dispatchEvent(new CustomEvent('kamer:zoom', { detail: 1.25 }))}><Plus size={16} /></button>
    </div>
  )
}
/** Draws on the ground floor, wherever you were. */
export function drawGround() { const { plan, edit, set, prefs } = useStore.getState(), low = storeys(plan)[0]; toPlan(); if (low.id !== here(plan).id) edit((p) => goTo(p, low.id), false); set({ view: '2d', tool: 'yard', sel: null, carry: null, ...(prefs.panel === 'show' ? {} : { peek: false }) }) }

/** Which floor and which layout, in the same place at the bottom of every view. */
export function Place() {
  const { plan, view, split, prefs, walking, apart } = useStore(), { set, setPrefs } = useStore.getState(), line = <span className="mx-0.5 h-5 w-px bg-line" />
  return <div data-guide="floors" className="glass flex h-10 items-center gap-1 rounded-full p-1"><Floors />
    {view === '3d' && !walking && here(plan).level > 0 && <button className="icon !h-8 !w-8" data-on={apart || undefined} aria-pressed={apart} aria-label="Apart" title="Lift the floors apart to see into each one" onClick={() => set({ apart: !apart })}><Layers size={16} /></button>}
    {(view === '3d' || split) && !walking && <button className="icon !h-8 !w-8" style={prefs.tall ? { background: 'rgb(var(--shade) / .14)', color: 'var(--ink)' } : undefined} aria-pressed={prefs.tall} aria-label="Full-height walls" title={prefs.tall ? 'Show inside walls waist-high, to see over them' : 'Show inside walls at full height'} onClick={() => setPrefs({ tall: !prefs.tall })}><BrickWall size={16} /></button>}
    {prefs.mode !== 'build' && line}<Layouts /></div>
}

/** A small floor plan. */
const PlanIcon = ({ size, className }: { size: number; className?: string }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden><path d="M3 4h18v16H3zM12 4v5M12 14v6M3 13h5M12 14h9" /></svg>

export function TopBar() {
  const { plan, past, future, view, split, prefs, walking } = useStore(), beside = useStore((s) => !!s.beside && s.plan.layouts.length > 1), working = !beside && !walking, { set, edit, undo, redo, setPrefs } = useStore.getState()
  return (
    <header className="@container pointer-events-none absolute inset-x-4 top-4 z-20 flex items-start justify-between gap-2 [&>*]:pointer-events-auto" style={{ right: 16 + (working && prefs.panel === 'show' ? 288 : 0), paddingLeft: isDesktop && navigator.userAgent.includes('Mac') ? 76 : undefined }}>
      <div data-guide="plan" className="glass flex h-11 items-center gap-1 rounded-full p-1">
        <Menu button={(open, on) => <button className="pill !h-9 max-w-[220px] !text-ink" data-on={on} aria-haspopup="menu" onClick={open}><span className="truncate font-semibold">{plan.name}</span><ChevronDown size={15} className="flex-none" /></button>}>{(close) => { const c = (f: () => void) => () => { close(); f() }; return <>
          <PlanMenu run={c} />
        </> }}</Menu>
      </div>
      {/* side by side and while walking there's only looking, so only what helps with that */}
      {working && <div className="glass mr-auto flex h-11 items-center gap-1 rounded-full p-1">
        <button className="icon" title="Undo (Cmd/Ctrl+Z)" aria-label="Undo" disabled={!past.length} onClick={undo}><Undo2 size={17} /></button>
        <button className="icon" title="Redo (Shift+Cmd/Ctrl+Z)" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 size={17} /></button>
      </div>}
      {view === '2d' && !beside && <div className="glass mr-auto flex h-11 flex-none items-center gap-1 rounded-full p-1" role="radiogroup" aria-label="What to work on">
        {MODES.map((m, n) => { const I = MODE_ICONS[m.id], on = prefs.mode === m.id; return <button key={m.id} role="radio" aria-checked={on} aria-label={m.name} title={`${m.hint} (Cmd/Ctrl+${n + 1})`} className={`pill !h-9 ${on ? '' : '!w-9 !px-0'}`} data-on={on} onClick={() => setMode(m.id)}><I size={16} className="flex-none" />{on && <span>{m.name}</span>}</button> })}
      </div>}
      <div data-guide="views" className="glass flex h-11 items-center gap-1 rounded-full p-1">
        {([['Plan', 'The plan from above', PlanIcon, view === '2d' && !split, () => setSplit(false)], ['Split', 'The plan and 3D next to each other (4)', SquareSplitHorizontal, view === '2d' && split, () => setSplit(true)], ['3D', 'See it from above (3)', Box, view === '3d' && !walking, () => set({ view: '3d', walking: false, tool: 'select' })], ['Walk', 'Walk through it', Footprints, walking, () => set({ view: '3d', walking: true, tool: 'select' })]] as const).map(([name, hint, I, on, go]) => <button key={name} className={`pill !h-9 ${on ? '' : '!w-9 !px-0'}`} data-on={on} aria-pressed={on} aria-label={name} title={on ? hint : `${name}: ${hint[0].toLowerCase()}${hint.slice(1)}`} onClick={go}><I size={16} className="flex-none" />{on && <span>{name}</span>}</button>)}
        {working && <button className="icon relative" aria-pressed={prefs.panel === 'show'} title={prefs.panel === 'show' ? 'Hide the side panel (I)' : 'The side panel is hidden. Click to bring it back (I)'} aria-label="Keep the side panel open" onClick={() => { setPrefs({ panel: prefs.panel === 'show' ? 'auto' : 'show' }); set({ peek: false }) }}><PanelRight size={17} />{prefs.panel !== 'show' && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-tape" />}</button>}
      </div>
    </header>
  )
}
