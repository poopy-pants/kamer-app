import { lazy, Suspense, useEffect, useRef } from 'react'
import { PlanCanvas } from './canvas/PlanCanvas'
import { goTo, here, storeys } from './model/storeys'
import { Calc } from './ui/Calc'
import { GroundBar } from './ui/Yard'
import { Beside } from './ui/Beside'
import { drawGround, Place, Zoom, pickPhoto, Rail, showStairs, toggleLibrary, TopBar } from './ui/Bars'
import { Dialogs } from './ui/Dialogs'
import { DOCK, SidePanel } from './ui/Inspector'
import { Library } from './ui/Library'
import { Tour } from './ui/Tour'
import { UpdatePrompt } from './ui/UpdatePrompt'
import { backToWall } from './model/fit'
import { toPlan, copySelected, cutSelected, duplicate, groupSelected, layoutOf, paste, patchItems, removeSelected, flipLayout, selectAll, setMode, setSplit, showLayout, startKitchen, toggleBeside, turnSelected, ungroupSelected, useStore } from './store'
import { exportPng, exportSvg, isDesktop, openPath, openPlanFile, savePlanFile } from './services/files'
const View3D = lazy(() => import('./canvas/View3D').then((m) => ({ default: m.View3D })))

const TOOL_KEYS = { v: 'select', r: 'room', w: 'wall', d: 'door', n: 'window', t: 'tape' } as const
/** Undo and redo work wherever the cursor is, except in a box you're part-way through typing in: there they undo the typing. */
function undoKeys(e: KeyboardEvent) {
  const k = e.key.toLowerCase(), s = useStore.getState(), el = e.target as HTMLElement
  if (!(e.metaKey || e.ctrlKey) || (k !== 'z' && k !== 'y') || s.dialog) return
  if (el.matches?.('input:not([type=range]), textarea') && !el.matches('.scrub:not([data-editing])')) return
  e.preventDefault(); e.stopPropagation()
  step(k === 'y' || e.shiftKey ? 'redo' : 'undo', 'key')
}
/** On a Mac the menu bar and the window can both hear the same Cmd+Z: whichever is second is passed over. */
let lastStep = { from: '', at: 0 }
function step(what: 'undo' | 'redo', from: 'key' | 'menu') {
  const now = performance.now()
  if (lastStep.from && lastStep.from !== from && now - lastStep.at < 120) return
  lastStep = { from, at: now }; useStore.getState()[what]()
}
function menuStep(what: 'undo' | 'redo') {
  const el = document.activeElement as HTMLElement | null
  if (el?.matches('input:not([type=range]), textarea') && !el.matches('.scrub:not([data-editing])')) document.execCommand(what)
  else if (!useStore.getState().dialog) step(what, 'menu')
}
function keys(e: KeyboardEvent) {
  const s = useStore.getState(), el = e.target as HTMLElement, k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey
  if (cmd && k === 's') { e.preventDefault(); return void savePlanFile(e.shiftKey) }
  if (s.carry?.held && !cmd && !el.closest?.('input, textarea, select')) {
    const by = { q: -90, e: 90, '[': -15, ']': 15 }[k]
    if (by) { e.preventDefault(); return s.set({ carry: { ...s.carry, turn: (s.carry.turn ?? 0) + by } }) }
    if (k === 'escape') { e.preventDefault(); return s.set({ carry: null }) }
  }
  if (cmd && k === 'o') { e.preventDefault(); return void openPlanFile() }
  if (el.closest?.('input, textarea, select, [role=dialog]') || s.dialog) return
  // layouts: Alt and a number, or Cmd and Shift and a number (a Mac keeps some of those for its screenshots)
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]
  if (digit && ((e.altKey && !cmd) || (cmd && e.shiftKey))) { e.preventDefault(); return s.prefs.mode === 'build' ? s.say('Layouts are furniture. Switch to Everything or Furniture.') : showLayout(Number(digit) - 1, true) }
  if (!cmd && !e.altKey && k === 'x' && s.tool === 'wall') { e.preventDefault(); window.dispatchEvent(new Event('kamer:side')); return }
  if (!cmd && !e.altKey && k === 'x' && s.prefs.mode !== 'build') { e.preventDefault(); return flipLayout() }
  if (!cmd && !e.altKey && k === 'y') { e.preventDefault(); return toggleBeside() }
  // while comparing there's nothing to change, only to look at
  if (s.beside && !(cmd ? 'pn,123=-0' : '3?/0c').includes(k)) { if (k === 'escape') s.set({ beside: null }); return }
  if (cmd) {
    const run = { x: cutSelected, d: duplicate, c: copySelected, v: () => paste(), a: selectAll, g: () => (e.shiftKey ? ungroupSelected() : groupSelected()), p: () => s.set({ dialog: 'print' }), n: () => s.set({ dialog: 'new' }), ',': () => s.set({ dialog: 'settings' }), '1': () => setMode('all'), '2': () => setMode('build'), '3': () => setMode('furnish'), '0': () => window.dispatchEvent(new Event('kamer:fit')), '=': () => window.dispatchEvent(new CustomEvent('kamer:zoom', { detail: 1.25 })), '-': () => window.dispatchEvent(new CustomEvent('kamer:zoom', { detail: 0.8 })) }[k]
    if (run) { e.preventDefault(); run() }
    return
  }
  const items = s.sel?.type === 'item' ? s.sel.ids : []
  if (s.prefs.mode === 'furnish' && 'rwdnpslg'.includes(k)) return s.say('That’s for the building. Switch to Everything or Structure.')
  if (s.prefs.mode === 'build' && k === 'k') return s.say('Kitchens are furniture. Switch to Everything or Furniture.')
  if (k in TOOL_KEYS && (s.view === '2d' || !s.walking)) { if (k !== 'v') toPlan(); s.set({ tool: TOOL_KEYS[k as keyof typeof TOOL_KEYS], ...(k !== 'v' ? { sel: null } : {}) }); return }
  if (k.startsWith('arrow') && items.length) {
    e.preventDefault()
    const n = e.shiftKey ? 10 : 1, x = k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, y = k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0
    return patchItems(items, (i) => (i.locked ? {} : { x: i.x + x, y: i.y + y }), !e.repeat)
  }
  const floor = (by: number) => { const n = storeys(s.plan).find((q) => q.level === here(s.plan).level + by); if (n) { s.edit((p) => goTo(p, n.id), false); s.set({ sel: null }) } }
  const run = {
    q: () => turnSelected(-90), e: () => turnSelected(90), '[': () => turnSelected(-15), ']': () => turnSelected(15),
    b: () => items.length && patchItems(items, (i) => (i.locked ? {} : backToWall(i, s.geo) ?? {})),
    a: () => { toPlan(); s.set({ tool: 'zone', sel: null, carry: null, view: '2d' }) }, c: () => s.set({ calc: !s.calc }), h: () => { const on = !(s.prefs.names || s.prefs.dims); s.setPrefs({ names: on, dims: on }); s.say(on ? 'Names and sizes are showing' : 'Names and sizes are hidden. H brings them back.') }, g: drawGround, k: () => startKitchen(), f: toggleLibrary, s: showStairs, i: () => { s.setPrefs({ panel: s.prefs.panel === 'show' ? 'auto' : 'show' }); s.set({ peek: false }) }, p: pickPhoto, pageup: () => floor(1), pagedown: () => floor(-1),
    m: () => { s.setPrefs({ magnet: !s.prefs.magnet }); s.say(s.prefs.magnet ? 'Magnet off' : 'Magnet on') }, l: () => { s.setPrefs({ lockWalls: !s.prefs.lockWalls }); s.say(s.prefs.lockWalls ? 'Walls unlocked' : 'Walls locked') },
    '?': () => s.set({ dialog: 'keys' }), '/': () => s.set({ dialog: 'keys' }), '0': () => window.dispatchEvent(new Event('kamer:fit')), z: () => window.dispatchEvent(new Event('kamer:focus')), '4': () => setSplit(!(s.split && s.view === '2d')), '3': () => s.set({ view: s.view === '2d' ? '3d' : '2d', tool: 'select' }),
    delete: removeSelected, backspace: removeSelected, escape: () => s.gap ? s.set({ gap: null }) : s.set(s.tool !== 'select' ? { tool: 'select', kitchen: null } : { sel: null }),
  }[k]
  if (run) { e.preventDefault(); run() }
}

/** The 3D side of a split view, with an edge you can drag. */
function Half() {
  const at = useStore((s) => s.prefs.splitAt), setPrefs = useStore.getState().setPrefs
  const move = (e: React.PointerEvent) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const b = e.currentTarget.parentElement!.parentElement!.getBoundingClientRect(); setPrefs({ splitAt: Math.min(0.72, Math.max(0.3, (e.clientX - b.left) / b.width)) }) }
  return <div data-half className="absolute inset-y-0 right-0" style={{ left: `${at * 100}%` }}>
    <div className="absolute inset-0 overflow-hidden"><View3D /></div>
    <div role="separator" aria-label="Make one side wider" aria-orientation="vertical" className="group absolute inset-y-0 -left-1.5 z-20 w-3 cursor-col-resize touch-none" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }} onPointerMove={move} onPointerUp={() => window.dispatchEvent(new Event('kamer:fit'))}><i className="absolute inset-y-0 left-1/2 w-px bg-line group-hover:bg-muted" /></div>
    <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2"><Place /></div>
  </div>
}
export function App() {
  const { view, split, prefs, toast, tool } = useStore(), beside = useStore((s) => !!s.beside && s.plan.layouts.length > 1), walking = useStore((s) => s.walking), held = useStore((s) => s.held)
  useEffect(() => { document.documentElement.dataset.theme = prefs.theme }, [prefs.theme])
  // the icon chosen in Settings lasts while Kamer is open, so it's put on again at every start
  const worn = useRef<string>('yellow')
  useEffect(() => { if (!isDesktop || prefs.icon === worn.current) return; worn.current = prefs.icon; void import('@tauri-apps/api/core').then((m) => m.invoke('set_icon', { icon: prefs.icon })).catch(() => {}) }, [prefs.icon])
  useEffect(() => { window.addEventListener('keydown', undoKeys, true); window.addEventListener('keydown', keys); return () => { window.removeEventListener('keydown', undoKeys, true); window.removeEventListener('keydown', keys) } }, [])
  // the Mac menu bar, and plans opened from Finder or Explorer
  useEffect(() => {
    if (!isDesktop) return
    const off: (() => void)[] = []; let gone = false
    void (async () => {
      const { listen } = await import('@tauri-apps/api/event'), { invoke } = await import('@tauri-apps/api/core')
      const keep = (f: () => void) => (gone ? f() : off.push(f))
      const open = async () => { for (const p of await invoke<string[]>('take_opened_files')) await openPath(p) }
      keep(await listen('open-plan', open))
      keep(await listen<string>('menu', ({ payload }) => { const { set } = useStore.getState(); ({ new: () => set({ dialog: 'new' }), open: openPlanFile, save: () => void savePlanFile(), 'save-as': () => void savePlanFile(true), 'export-png': exportPng, 'export-svg': exportSvg, settings: () => set({ dialog: 'settings' }), undo: () => menuStep('undo'), redo: () => menuStep('redo'), duplicate, print: () => set({ dialog: 'print' }), keys: () => set({ dialog: 'keys' }) } as Record<string, () => void>)[payload]?.() }))
      await open()
    })()
    return () => { gone = true; off.forEach((f) => f()) }
  }, [])
  const working = !beside && !walking
  const low = held ? null : <><div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2"><Place /></div><div className="absolute bottom-4 right-4 flex flex-col items-end gap-2"><Calc />{!walking && <Zoom />}</div></>
  return (
    <main className="absolute inset-0 overflow-hidden">
      {view === '2d' && beside ? <><Beside />{low}</> : view === '2d' ? <>
        <div className="absolute inset-y-0 left-0" style={{ right: prefs.panel === 'show' ? DOCK : 0 }}>
          <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: split ? `${prefs.splitAt * 100}%` : '100%' }}>
          <PlanCanvas /><Library /><Rail />
          <div className={`pointer-events-none absolute bottom-4 right-4 flex justify-center [&>*]:pointer-events-auto ${prefs.library && tool === 'select' ? 'left-[364px]' : 'left-[76px]'}`}>{tool === 'yard' ? <GroundBar /> : !split && <div className="mr-[210px]"><Place /></div>}</div>
          {tool !== 'yard' && <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2"><Calc />{!(split && prefs.library) && <Zoom labels />}</div>}
          </div>
          {split && <Suspense fallback={null}><Half /></Suspense>}
        </div>
        <SidePanel />
      </> : <Suspense fallback={<p className="absolute inset-0 grid place-items-center text-muted">Building the room…</p>}>
        <div className="absolute inset-y-0 left-0" style={{ right: working && prefs.panel === 'show' ? DOCK : 0 }}>
          <View3D />{beside && <Beside />}
          {working ? <><Library /><Rail />
            <div className={`pointer-events-none absolute bottom-4 right-4 flex justify-center [&>*]:pointer-events-auto ${prefs.library ? 'left-[364px]' : 'left-[76px]'}`}><div className="mr-[130px]"><Place /></div></div>
            <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2"><Calc /><Zoom /></div></> : low}
        </div>
        {working && <SidePanel />}
      </Suspense>}
      {isDesktop && navigator.userAgent.includes('Mac') && <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-10 h-[68px]" />}
      {!held && <TopBar />}
      <Dialogs />
      {toast && <p role="status" style={{ left: working && prefs.panel === 'show' ? `calc(50% - ${DOCK / 2}px)` : '50%' }} className={`pointer-events-none absolute ${held ? 'top-[17px]' : tool === 'select' ? 'top-[76px]' : 'top-[118px]'} z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 font-medium text-panel`}>{toast}</p>}
      <div className={held ? 'hidden' : 'contents'}><UpdatePrompt /></div><Tour />
    </main>
  )
}
