import { renderToStaticMarkup } from 'react-dom/server'
import { createElement as h, Fragment } from 'react'
import { isPlan } from '../model/plans'
import { bounds, solve } from '../model/geometry'
import { drawOrder } from '../model/fit'
import { seenPlan } from '../model/modes'
import { flush, layoutOf, useStore } from '../store'
import { ItemShape, Names, Rooms, Sizes, tagsOf, Walls, Yards, Zones } from '../canvas/Drawing'
import { LOOKS_2D } from '../canvas/look'
import { uid } from '../model/types'
import { corners, dropOf, yardsOf } from '../model/yard'
import type { Item, Unit, Yard, Zone } from '../model/types'
import type { Geo } from '../model/geometry'
import { storeys } from '../model/storeys'
import { getImage, putImage, readPhoto } from './images'

/** Tauri's file windows on the desktop, the browser's own when it's tried out on the web. Nothing here goes online. */
export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
/** Tried out as a page on claude.ai, saving goes through the page's own download service when there is one. */
type Downloads = { save: (f: { filename: string; data: Blob }) => Promise<unknown> }
let downloads: Downloads | null = null
const host = (window as { claude?: { use?: (n: string) => Promise<unknown> } }).claude
export const canSave = () => isDesktop || window.top === window || !!downloads
void host?.use?.('downloads').then((d) => { downloads = d as Downloads | null; useStore.setState({}) }).catch(() => {})

export async function save(data: string | Uint8Array, name: string, ext: string, kind: string): Promise<string | boolean> {
  const file = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'Plan'}.${ext}`
  if (isDesktop) {
    const { save: ask } = await import('@tauri-apps/plugin-dialog'), fs = await import('@tauri-apps/plugin-fs')
    let p = await ask({ defaultPath: file, filters: [{ name: kind, extensions: [ext] }] })
    if (!p) return false
    if (!p.toLowerCase().endsWith('.' + ext)) p += '.' + ext
    if (typeof data === 'string') await fs.writeTextFile(p, data); else await fs.writeFile(p, data)
    return p
  }
  if (downloads) { await downloads.save({ filename: file, data: new Blob([data as BlobPart], { type: ext === 'png' ? 'image/png' : ext === 'svg' ? 'image/svg+xml' : ext === 'csv' ? 'text/csv' : 'application/json' }) }); return true }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data as BlobPart])); a.download = file; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  return true
}
export const tell = async (job: () => Promise<string | null>) => { const { say } = useStore.getState(); try { const m = await job(); if (m) say(m) } catch (e) { say(`That didn’t work: ${e instanceof Error ? e.message : String(e)}`) } }

/** Asks for a file. The input stays on the page until it's answered: one that isn't on the page can be cleared away before it opens. */
function pickFile(accept: string, then: (f: File) => void) {
  document.getElementById('pick-file')?.remove()
  const i = document.createElement('input'); i.type = 'file'; i.id = 'pick-file'; i.accept = accept; i.style.display = 'none'
  i.onchange = () => { const f = i.files?.[0]; i.remove(); if (f) then(f) }; i.oncancel = () => i.remove()
  document.body.appendChild(i); i.click()
}

/* Which file each plan was last saved to or opened from, so saving again goes to the same one. */
const KEPT = 'kamer:files'
const kept = (): Record<string, string> => { try { return (JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Record<string, string> | null) ?? {} } catch { return {} } }
/** A file belongs to one plan at a time, so an older copy of it can't write over it. */
function keepFile(plan: string, path: string) { try { localStorage.setItem(KEPT, JSON.stringify({ ...Object.fromEntries(Object.entries(kept()).filter(([, p]) => p !== path)), [plan]: path })) } catch { /* it asks again next time */ } }
const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path

/** Saves to the file this plan already has. It only asks where the first time, when that file is gone, or for a new one. */
export const savePlanFile = (as = false) => tell(async () => {
  flush(); const { plan } = useStore.getState(), images: Record<string, string> = {}; for (const s of storeys(plan)) if (s.trace) { const u = await getImage(s.trace.img); if (u) images[s.trace.img] = u } 
  const text = JSON.stringify({ ...plan, images }, null, 1), file = kept()[plan.id]
  if (isDesktop && file && !as) {
    const fs = await import('@tauri-apps/plugin-fs'), there = await fs.readTextFile(file).then(() => true, () => false)
    if (there) { await fs.writeTextFile(file, text); return `Saved to ${nameOf(file)}` }
  }
  const to = await save(text, plan.name, 'kamer', 'Kamer plan'); if (!to) return null
  if (typeof to === 'string') { keepFile(plan.id, to); return `Saved to ${nameOf(to)}` }
  return 'Saved'
})
export function openText(text: string) {
  let p: unknown
  try { p = JSON.parse(text) } catch { throw new Error('this isn’t a Kamer plan') }
  if (!isPlan(p)) throw new Error('this isn’t a Kamer plan, or it’s damaged')
  const { images, ...rest } = p as typeof p & { images?: Record<string, unknown> }
  for (const [id, u] of Object.entries(images ?? {})) if (typeof u === 'string' && u.startsWith('data:image/')) void putImage(id, u)
  // the same plan again is a copy, so it can't write over the one kept here
  useStore.getState().load({ ...rest, id: uid() } as typeof p)
}
export const openPath = (path: string) => tell(async () => { const { readTextFile } = await import('@tauri-apps/plugin-fs'); openText(await readTextFile(path)); keepFile(useStore.getState().plan.id, path); return null })
export const openPlanFile = () => tell(async () => {
  if (isDesktop) { const { open } = await import('@tauri-apps/plugin-dialog'); const p = await open({ multiple: false, filters: [{ name: 'Kamer plan', extensions: ['kamer'] }] }); if (typeof p === 'string') await openPath(p); return null }
  pickFile('.kamer,application/json', (f) => void tell(async () => { openText(await f.text()); return null })); return null
})

/** Lays a photo under the plan, then asks for one known length to get its size right. */
export const addPhoto = () => pickFile('image/*', (f) => void usePhoto(f))
export const usePhoto = (file: File) => tell(async () => {
  const { url, w, h: ph } = await readPhoto(file), { edit, set, plan, geo } = useStore.getState(), img = uid(), b = bounds(geo, []), wide = plan.trace?.w ?? b?.w ?? 800
  await putImage(img, url)
  edit((p) => { p.trace = { img, x: p.trace?.x ?? (b ? b.x + b.w / 2 : 0), y: p.trace?.y ?? (b ? b.y + b.h / 2 : 0), w: wide, h: (wide * ph) / w, rot: 0, op: 0.6 } })
  set({ view: '2d', tool: 'scale', sel: null }); requestAnimationFrame(() => window.dispatchEvent(new Event('kamer:fit')))
  return 'Drag along a wall you know the length of.'
})

/** A floor drawn for paper: light colours, sizes and all. k is how many screen pixels a cm would be, for the size of the writing. */
export function drawing(geo: Geo, items: Item[], k: number, unit: Unit, yards: Yard[] = [], zones: Zone[] = [], drop = 0, show: { names: boolean; dims: boolean } = useStore.getState().prefs) {
  const look = { ...LOOKS_2D.light, bg: '#ffffff' }
  const tags = show.names ? tagsOf(geo, zones, items, k, show.dims, yards) : []
  return h(Fragment, null, h(Yards, { list: yards, k: 1, drop }), h(Rooms, { geo, k: 1 }), h(Zones, { list: zones, k: 1, look }), items.filter((i) => i.h <= 3).map((i) => h(ItemShape, { key: i.id, i, look })), h(Walls, { geo, look }), h(Names, { tags: tags.filter((t) => !t.covered), k, unit }), drawOrder(items).map((i) => h(ItemShape, { key: i.id, i, look })), show.dims ? h(Sizes, { geo, k, look, unit }) : null, h(Names, { tags: tags.filter((t) => t.covered), k, unit, strong: true }))
}
/** The plan as a drawing on white, sizes and all. */
export function planSvg(): { svg: string; w: number; h: number } | null {
  const { plan: whole, prefs } = useStore.getState(), plan = seenPlan(prefs.mode, whole), geo = solve(plan), items = layoutOf(plan).items, yards = yardsOf(plan), b = bounds(geo, [...items, ...corners(yards)])
  if (!b) return null
  const k = Math.min(2.4, 2000 / Math.max(b.w, b.h)), pad = 50 / k
  const w = Math.round((b.w + pad * 2) * k), hh = Math.round((b.h + pad * 2) * k)
  const body = h(Fragment, null, h('rect', { x: b.x - pad, y: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2, fill: '#ffffff' }), drawing(geo, items, k, prefs.unit, yards, plan.zones, dropOf(plan)))
  return { svg: renderToStaticMarkup(h('svg', { xmlns: 'http://www.w3.org/2000/svg', width: w, height: hh, viewBox: `${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}` }, body)), w, h: hh }
}
export const exportPng = () => tell(async () => {
  const { plan, view } = useStore.getState(), name = [plan.name, ...(plan.others?.length ? [plan.floor!.name] : []), layoutOf(plan).name].join(' - ')
  if (view === '3d' && useStore.getState().sel) { useStore.getState().set({ sel: null }); await new Promise((r) => setTimeout(r, 120)) } // without the outline
  let c = view === '3d' ? document.querySelector<HTMLCanvasElement>('canvas[data-three]') : null
  if (!c) {
    const d = planSvg(); if (!d) return 'There’s nothing to export yet.'
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(d.svg); await img.decode()
    c = document.createElement('canvas'); c.width = d.w; c.height = d.h; c.getContext('2d')!.drawImage(img, 0, 0)
  }
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  if (!blob) throw new Error('the picture couldn’t be made')
  return (await save(new Uint8Array(await blob.arrayBuffer()), name, 'png', 'Picture')) ? 'Picture saved' : null
})
export const exportSvg = () => tell(async () => { const d = planSvg(); if (!d) return 'There’s nothing to export yet.'; return (await save(d.svg, useStore.getState().plan.name, 'svg', 'SVG drawing')) ? 'Drawing saved' : null })
