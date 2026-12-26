import { useEffect, useRef, useState } from 'react'
import { Calculator, CookingPot, RulerDimensionLine, Tag, Columns2, Trees, ListChecks, BrickWall, Layers, Sofa, Keyboard, Printer, PanelRight, AppWindow, Armchair, ImageUp, Box, ChevronDown, Download, FileImage, FolderOpen, Lock, LockOpen, Magnet, Maximize, Minus, MousePointer2, Plus, Redo2, Ruler, Save, Settings, Spline, SquareDashed, Undo2 } from 'lucide-react'
import { DoorOpen, Footprints, Orbit } from 'lucide-react'
import { Floors } from './Floors'
import { Layouts } from './Layouts'
import type { Tool } from '../model/types'
import { listPlans } from '../model/plans'
import { MODES, mayTool } from '../model/modes'
import { goTo, here, storeys } from '../model/storeys'
import { setMode, startKitchen, useStore } from '../store'
import { addPhoto, canSave, exportPng, exportSvg, isDesktop, openPlanFile, savePlanFile } from '../services/files'

const TOOLS: [Tool, string, string, typeof Box][] = [['select', 'Select and move', 'V', MousePointer2], ['room', 'Rectangular room', 'R', SquareDashed], ['wall', 'Draw walls', 'W', Spline], ['door', 'Door', 'D', DoorOpen], ['window', 'Window', 'N', AppWindow], ['tape', 'Measure', 'T', Ruler]]

/** The first time this asks for a photo; after that it picks the one that's there. */
export function pickPhoto() { const { plan, set } = useStore.getState(); if (!plan.trace) return addPhoto(); set({ tool: 'select', peek: true, sel: { type: 'trace', ids: [] } }) }

/** The panels make way while you draw, so asking for the furniture then also puts the drawing tool down. */
export function toggleLibrary() { const { tool, prefs, set, setPrefs } = useStore.getState(); setPrefs({ library: tool !== 'select' || !prefs.library }); if (tool !== 'select') set({ tool: 'select' }) }

/** Opens the furniture list at the stairs. */
export function showStairs() { const { set, setPrefs } = useStore.getState(); setPrefs({ library: true }); set({ section: '' }); set({ tool: 'select', view: '2d', section: 'Stairs' }) }

export function Rail() {
  const { tool, prefs, plan, sel, calc } = useStore(), mode = prefs.mode, { set, setPrefs } = useStore.getState()
  const B = ({ label, k, on, onClick, children }: { label: string; k: string; on: boolean; onClick: () => void; children: React.ReactNode }) => <div className="has-tip relative"><button className="icon !h-[clamp(24px,calc((100vh-200px)/16),40px)] !w-10" data-on={on} aria-label={label} aria-pressed={on} onClick={onClick}>{children}</button><span className="tip">{label}{k && <> <span className="opacity-60">{k}</span></>}</span></div>
  return (
    <nav className="glass absolute left-4 top-[76px] z-10 flex max-h-[calc(100%-92px)] w-[48px] flex-col items-center gap-[3px] rounded-[24px] p-1" aria-label="Tools">
      {mode !== 'build' && <B label={prefs.library && tool === 'select' ? 'Hide furniture' : 'Furniture'} k="F" on={prefs.library && tool === 'select'} onClick={toggleLibrary}><Armchair size={19} /></B>}
      {mode !== 'furnish' && <B label={mode === 'build' ? 'Stairs and pillars' : 'Stairs'} k={mode === 'build' ? 'F' : 'S'} on={mode === 'build' && prefs.library && tool === 'select'} onClick={mode === 'build' ? toggleLibrary : showStairs}><svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 20h4.500v-4.500H12V11h4.500V6.500H21" /></svg></B>}
      <span className="my-1 h-px w-6 bg-line" />
      {TOOLS.filter(([t]) => mayTool(mode, t)).map(([t, label, k, I]) => <B key={t} label={label} k={k} on={tool === t} onClick={() => set({ tool: t, ...(t !== 'select' ? { sel: null } : {}) })}><I size={18} /></B>)}
      <span className="my-1 h-px w-6 bg-line" />
      {mode !== 'furnish' && <B label="Driveways, lawns and paving" k="G" on={tool === 'yard'} onClick={drawGround}><Trees size={18} /></B>}
      {mode !== 'build' && <B label="Fit a kitchen" k="K" on={tool === 'kitchen'} onClick={() => startKitchen()}><CookingPot size={18} /></B>}
      <B label="Name a part of a room" k="A" on={tool === 'zone'} onClick={() => set({ tool: 'zone', sel: null, carry: null, view: '2d' })}><Tag size={18} /></B>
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
  return <div ref={box} className="relative">{button(() => setOn(!on), on)}{on && <div className={`glass absolute top-[44px] z-30 min-w-[220px] rounded-[20px] p-2 ${align === 'right' ? 'right-0' : 'left-0'}`}>{children(() => setOn(false))}</div>}</div>
}
const Item = ({ icon: I, children, onClick, bad }: { icon: typeof Box; children: React.ReactNode; onClick: () => void; bad?: boolean }) => <button className={`flex h-9 w-full items-center gap-3 rounded-[12px] px-3 text-left hover:bg-hover ${bad ? 'text-warn' : ''}`} onClick={onClick}><I size={16} className="flex-none opacity-70" />{children}</button>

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
export function drawGround() { const { plan, edit, set, prefs } = useStore.getState(), low = storeys(plan)[0]; if (low.id !== here(plan).id) edit((p) => goTo(p, low.id), false); set({ view: '2d', tool: 'yard', sel: null, carry: null, ...(prefs.panel === 'show' ? {} : { peek: false }) }) }

export function TopBar() {
  const { plan, past, future, view, prefs, walking, apart } = useStore(), { set, edit, undo, redo, setPrefs } = useStore.getState()
  return (
    <header className="@container pointer-events-none absolute inset-x-4 top-4 z-20 flex items-start justify-between gap-2 [&>*]:pointer-events-auto" style={{ right: 16 + (view === '2d' && prefs.panel === 'show' ? 288 : 0), paddingLeft: isDesktop && navigator.userAgent.includes('Mac') ? 76 : undefined }}>
      <div className="glass flex h-11 items-center gap-1 rounded-full p-1">
        <Menu button={(open, on) => <button className="pill !h-9 max-w-[220px] !text-ink" data-on={on} aria-haspopup="menu" onClick={open}><span className="truncate font-semibold">{plan.name}</span><ChevronDown size={15} className="flex-none" /></button>}>{(close) => { const c = (f: () => void) => () => { close(); f() }; return <>
          <label className="mb-1 block px-1"><span className="lab px-2">Plan name</span><input className="field" defaultValue={plan.name} maxLength={60} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== plan.name) edit((p) => { p.name = n }) }} /></label>
          <Item icon={Plus} onClick={c(() => set({ dialog: 'new' }))}>New plan</Item>
          {listPlans().length > 0 && <Item icon={FolderOpen} onClick={c(() => set({ dialog: 'plans' }))}>My plans</Item>}
          <span className="mx-3 my-1 block h-px bg-line" />
          <Item icon={ListChecks} onClick={c(() => set({ dialog: 'list' }))}>Furniture list</Item>
          {prefs.mode !== 'build' && <Item icon={Columns2} onClick={c(() => set({ dialog: 'compare' }))}>{plan.layouts.length > 1 ? 'Compare layouts' : 'Try another layout'}</Item>}
          <Item icon={FolderOpen} onClick={c(openPlanFile)}>Open a file…</Item>
          {canSave() && <><Item icon={Save} onClick={c(savePlanFile)}>Save to a file…</Item><Item icon={FileImage} onClick={c(exportPng)}>Export as a picture (PNG)…</Item><Item icon={Printer} onClick={c(() => set({ dialog: 'print' }))}>Print or save as PDF…</Item><Item icon={Download} onClick={c(exportSvg)}>Export as a drawing (SVG)…</Item></>}
          <span className="mx-3 my-1 block h-px bg-line" />
          <Item icon={Settings} onClick={c(() => set({ dialog: 'settings' }))}>Settings</Item>
          <Item icon={Keyboard} onClick={c(() => set({ dialog: 'keys' }))}>Keyboard shortcuts</Item>
        </> }}</Menu>
      </div>
      <div className="glass mr-auto flex h-11 items-center gap-1 rounded-full p-1">
        <button className="icon" title="Undo (Cmd/Ctrl+Z)" aria-label="Undo" disabled={!past.length} onClick={undo}><Undo2 size={17} /></button>
        <button className="icon" title="Redo (Shift+Cmd/Ctrl+Z)" aria-label="Redo" disabled={!future.length} onClick={redo}><Redo2 size={17} /></button>
      </div>
      {view === '3d' ? <div className="glass mr-auto flex h-11 flex-none items-center gap-1 rounded-full p-1">
        <Way icon={Orbit} name="Above" on={!walking} onClick={() => set({ walking: false })} /><Way icon={Footprints} name="Walk" on={walking} onClick={() => set({ walking: true })} />
        {here(plan).level > 0 && !walking && <Way icon={Layers} name="Apart" title="Lift the floors apart to see into each one" on={apart} onClick={() => set({ apart: !apart })} />}
        <span className="mx-0.5 h-5 w-px bg-line" /><Floors down /><span className="mx-0.5 h-5 w-px bg-line" /><Layouts down />
      </div> : <div className="glass mr-auto flex h-11 flex-none items-center gap-1 rounded-full p-1" role="radiogroup" aria-label="What to work on">
        {MODES.map((m, n) => { const I = MODE_ICONS[m.id], on = prefs.mode === m.id; return <button key={m.id} role="radio" aria-checked={on} aria-label={m.name} title={`${m.hint} (Cmd/Ctrl+${n + 1})`} className={`pill !h-9 ${on ? '' : '!w-9 !px-0'}`} data-on={on} onClick={() => setMode(m.id)}><I size={16} className="flex-none" />{on && <span>{m.name}</span>}</button> })}
      </div>}
      <div className="glass flex h-11 items-center gap-1 rounded-full p-1">
        <button className="pill !h-9" data-on={view === '2d'} onClick={() => set({ view: '2d' })}>Plan</button>
        <button className="pill !h-9" data-on={view === '3d'} onClick={() => set({ view: '3d', tool: 'select' })}><Box size={16} />3D</button>
        {view === '2d' && <button className="icon" data-on={prefs.panel === 'show'} aria-pressed={prefs.panel === 'show'} title={prefs.panel === 'show' ? 'Side panel stays open. Click to auto-hide it (I)' : 'Side panel hides itself. Click to keep it open (I)'} aria-label="Keep the side panel open" onClick={() => { setPrefs({ panel: prefs.panel === 'show' ? 'auto' : 'show' }); set({ peek: false }) }}><PanelRight size={17} /></button>}
      </div>
    </header>
  )
}

/** A way to look: only the one you're using has its name beside it. */
function Way({ icon: I, name, title, on, onClick }: { icon: typeof Orbit; name: string; title?: string; on: boolean; onClick: () => void }) {
  return <button className={on ? 'pill !h-9' : 'icon !h-9 !w-9'} data-on={on || undefined} aria-pressed={on} aria-label={name} title={title ?? name} onClick={onClick}><I size={16} />{on && name}</button>
}
