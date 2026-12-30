import { useEffect, useRef, useState } from 'react'
import { Download, X } from 'lucide-react'
import { read, write } from '../model/plans'
import { create } from 'zustand'
import { whyNot } from '../model/updates'
import { flush, useStore } from '../store'

/**
 * New versions, the same way Silo does it: shortly after opening, Kamer asks GitHub (poopy-pants/kamer-app releases).
 * If there's a newer one, a small bar offers it. One click downloads it, puts it in place and opens Kamer again.
 * Later means not until the version after that one. The web page version has nothing to update, so it shows nothing.
 */
type Found = NonNullable<Awaited<ReturnType<typeof import('@tauri-apps/plugin-updater').check>>>
/** progress: null while nothing is happening, 0 to 1 while it downloads, 1 while it's put in place. size: in bytes, once GitHub has said. */
type Doing = { progress: number | null; size: number | null; error: string | null }
const IDLE: Doing = { progress: null, size: null, error: null }

export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const CHECK_EVENT = 'kamer:check-updates'
/** What came of asking, for Settings: it says so where you pressed the button. */
export const useAsked = create<{ asking: boolean; note: string }>(() => ({ asking: false, note: '' }))
/** Ask GitHub right now and say what it found (the button in Settings). */
export const checkForUpdatesNow = () => window.dispatchEvent(new Event(CHECK_EVENT))

export function UpdatePrompt() {
  const [found, setFound] = useState<Found | null>(null), [doing, setDoing] = useState<Doing>(IDLE), busy = useRef(false)

  useEffect(() => {
    if (!isDesktop) return
    let gone = false
    const ask = async (byHand: boolean) => {
      if (busy.current || useAsked.getState().asking) return
      const say = (note: string) => useAsked.setState({ note }); if (byHand) useAsked.setState({ asking: true, note: '' })
      try {
        const { check } = await import('@tauri-apps/plugin-updater'), u = await check({ timeout: 15000 })
        if (gone) return
        if (!u) { if (byHand) say('You have the latest version.'); return }
        if (!byHand && read('kamer:later', '') === u.version) return
        setDoing(IDLE); setFound(u)
        if (byHand && useStore.getState().dialog === 'settings') useStore.getState().set({ dialog: null }) // the bar that offers it is behind that
      } catch (e) {
        console.warn('Looking for updates failed:', e) // by itself it stays quiet: you may just be offline
        if (byHand && !gone) say(whyNot(e))
      } finally { if (byHand) useAsked.setState({ asking: false }) }
    }
    const t = window.setTimeout(() => { if (useStore.getState().prefs.autoUpdate) void ask(false) }, 5000), byHand = () => void ask(true)
    window.addEventListener(CHECK_EVENT, byHand)
    return () => { gone = true; window.clearTimeout(t); window.removeEventListener(CHECK_EVENT, byHand) }
  }, [])

  if (!found) return null
  const later = () => { write('kamer:later', found.version); setFound(null) }
  const install = async () => {
    if (busy.current) return
    busy.current = true; setDoing({ ...IDLE, progress: 0 })
    let done = 0, size: number | null = null
    try {
      await found.downloadAndInstall((e) => {
        if (e.event === 'Started') size = e.data.contentLength ?? null
        if (e.event === 'Progress') done += e.data.chunkLength
        setDoing({ progress: e.event === 'Finished' ? 1 : size ? Math.min(0.99, done / size) : 0, size, error: null })
      })
      flush() // the open plan comes back as it was
      // opened again through macOS, so the Dock keeps its one Kamer icon
      try { const { invoke } = await import('@tauri-apps/api/core'); await invoke('relaunch_app') } catch { const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch() }
    } catch (e) {
      busy.current = false; setDoing({ ...IDLE, error: `The update didn’t finish: ${e instanceof Error ? e.message : String(e)}. The Kamer you have still works.` })
    }
  }
  const { progress, error } = doing, button = 'h-8 rounded-full px-3.5 font-medium'
  return (
    <div data-update role="status" className="glass fixed bottom-[72px] left-1/2 z-[60] w-[380px] -translate-x-1/2 rounded-[22px] p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-tape text-ontape"><Download size={17} strokeWidth={2.2} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Kamer {found.version} is out</p>
          <p className="mt-0.5 text-[12px] text-muted">{error ?? (progress === null ? `You have ${found.currentVersion}. Your plans stay as they are, and Kamer opens again once it’s in.` : progress < 1 ? `Downloading… ${Math.round(progress * 100)}%${doing.size ? ` of ${Math.max(1, Math.round(doing.size / 1e6))} MB` : ''}` : 'Putting it in place…')}</p>
          {progress !== null && <div className="mt-2 h-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-tape transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
          {progress === null && <div className="mt-3 flex gap-2"><button data-update-now className={`${button} bg-tape text-ontape hover:brightness-105`} onClick={() => void install()}>{error ? 'Try again' : 'Update and restart'}</button><button data-update-later className={`${button} bg-hover`} onClick={later}>Later</button></div>}
        </div>
        {progress === null && <button className="icon !h-7 !w-7 flex-none" aria-label="Not now" title="Not now" onClick={later}><X size={14} /></button>}
      </div>
    </div>
  )
}
