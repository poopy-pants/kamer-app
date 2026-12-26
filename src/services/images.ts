import { useEffect, useState } from 'react'
/** Photos are kept beside the plans rather than in them, so undo and autosave stay quick. A saved .kamer file carries its photos inside. */
const seen = new Map<string, string>()
let db: Promise<IDBDatabase | null> | null = null
const open = () => (db ??= new Promise((ok) => {
  try { const r = indexedDB.open('kamer', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null) } catch { ok(null) }
}))
export async function putImage(id: string, url: string) {
  seen.set(id, url)
  const d = await open(); if (!d) return
  await new Promise<void>((ok) => { try { const t = d.transaction('photos', 'readwrite'); t.objectStore('photos').put(url, id); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ok() } catch { ok() } })
}
export async function getImage(id: string): Promise<string | null> {
  if (seen.has(id)) return seen.get(id)!
  const d = await open(); if (!d) return null
  const url = await new Promise<string | null>((ok) => { try { const r = d.transaction('photos').objectStore('photos').get(id); r.onsuccess = () => ok((r.result as string) ?? null); r.onerror = () => ok(null) } catch { ok(null) } })
  if (url) seen.set(id, url)
  return url
}
export function useImage(id?: string) {
  const [url, set] = useState<string | null>(id ? seen.get(id) ?? null : null)
  useEffect(() => { let on = true; set(id ? seen.get(id) ?? null : null); if (id) void getImage(id).then((u) => on && set(u)); return () => { on = false } }, [id])
  return url
}
/** Reads a photo the right way up, no bigger than a plan needs. */
export async function readPhoto(file: File): Promise<{ url: string; w: number; h: number }> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image(); img.src = src
    try { await img.decode() } catch { throw new Error('this computer can’t open that kind of picture. Try a JPG or PNG') }
    const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
    return { url: c.toDataURL('image/jpeg', 0.85), w: c.width, h: c.height }
  } finally { URL.revokeObjectURL(src) }
}
