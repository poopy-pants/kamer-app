import { createElement as h, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plan, Unit } from '../model/types'
import { bounds, solve } from '../model/geometry'
import { here, itemsOf, storeys } from '../model/storeys'
import { corners, dropOf } from '../model/yard'
import { fmt } from '../model/units'
import { drawing } from './files'

/** Paper, in mm, and the scales builders use. */
export const PAPER = { A4: [210, 297], A3: [297, 420], A2: [420, 594] } as const
export type Paper = keyof typeof PAPER
export const SCALES = [10, 20, 25, 50, 75, 100, 150, 200, 250, 500]
const EDGE = 10, FOOT = 16, ROOM = 14 // the margin, the strip along the bottom, and space round the plan for its sizes

export interface Page { svg: string; w: number; h: number; scale: number; name: string }
/** The floors to print, each with the scales it fits at on this paper. */
export function printable(plan: Plan, every: boolean) { const me = here(plan).id; return storeys(plan).filter((s) => (every || s.id === me) && (s.walls.length || itemsOf(s).length || (!s.level && plan.yard?.length))).map((s) => { const geo = solve(s), items = itemsOf(s), yards = s.level ? [] : plan.yard ?? []; return { s, geo, items, yards, b: bounds(geo, [...items, ...corners(yards)])! } }) }
const turned = (b: { w: number; h: number }, p: Paper) => { const [a, c] = PAPER[p]; return b.w > b.h ? [c, a] : [a, c] }
export function fits(b: { w: number; h: number }, p: Paper, scale: number) { const [w, hh] = turned(b, p); return (b.w * 10) / scale + ROOM * 2 <= w - EDGE * 2 && (b.h * 10) / scale + ROOM * 2 <= hh - EDGE * 2 - FOOT }

/** One sheet, drawn in mm. On paper, 1 cm of the plan is 10/scale mm. */
export function page(plan: Plan, f: ReturnType<typeof printable>[number], paper: Paper, scale: number, unit: Unit): Page {
  const [w, hh] = turned(f.b, paper), aw = w - EDGE * 2, ah = hh - EDGE * 2 - FOOT, cm = 10 / scale, vw = aw / cm, vh = ah / cm
  const vx = f.b.x + f.b.w / 2 - vw / 2, vy = f.b.y + f.b.h / 2 - vh / 2, many = (plan.others?.length ?? 0) > 0
  const layout = f.s.layouts.find((l) => l.id === f.s.active)?.name, T = (x: number, y: number, size: number, text: string, more = {}) => h('text', { x, y, fontSize: size, fill: '#23262c', fontFamily: "-apple-system, 'Segoe UI', Inter, system-ui, sans-serif", ...more }, text)
  // a ruler to check the print against
  const step = scale <= 25 ? 50 : scale <= 100 ? 100 : 500, bar = step * cm, x0 = w - EDGE - bar * 4, y0 = hh - EDGE - 5
  const svg = renderToStaticMarkup(h('svg', { xmlns: 'http://www.w3.org/2000/svg', width: w * 8, height: hh * 8, viewBox: `0 0 ${w} ${hh}` },
    h('rect', { width: w, height: hh, fill: '#ffffff' }),
    h('svg', { x: EDGE, y: EDGE, width: aw, height: ah, viewBox: `${vx} ${vy} ${vw} ${vh}` }, drawing(f.geo, f.items, cm / 0.25, unit, f.yards, f.s.zones, f.s.level ? 0 : dropOf(plan), undefined, false)),
    h('path', { d: `M${EDGE} ${hh - EDGE - FOOT + 2}H${w - EDGE}`, stroke: '#23262c', strokeWidth: 0.25 }),
    T(EDGE, hh - EDGE - 7, 4.6, plan.name, { fontWeight: 600 }),
    T(EDGE, hh - EDGE - 2, 3, [many ? f.s.name : '', layout, `1:${scale} on ${paper}`, new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(', ')),
    h(Fragment, null, [0, 1, 2, 3].map((k) => h('rect', { key: k, x: x0 + k * bar, y: y0, width: bar, height: 1.6, fill: k % 2 ? '#ffffff' : '#23262c', stroke: '#23262c', strokeWidth: 0.2 }))),
    T(x0, y0 - 1.5, 2.6, '0'), T(x0 + bar * 4, y0 - 1.5, 2.6, fmt(step * 4, unit === 'ft' ? 'ft' : 'm'), { textAnchor: 'end' })))
  return { svg, w, h: hh, scale, name: f.s.name }
}

/** A PDF with one picture a page, each page its true size: print it at 100% and the scale holds. */
export async function pdf(pages: Page[]): Promise<Uint8Array> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0
  const put = (d: string | Uint8Array) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length }
  const obj = (n: number, body: () => void) => { at[n] = size; put(`${n} 0 obj\n`); body(); put('\nendobj\n') }
  const pt = (mm: number) => ((mm * 72) / 25.4).toFixed(3)
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]))
  obj(1, () => put('<</Type/Catalog/Pages 2 0 R>>'))
  obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`))
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i], n = 3 + i * 3, img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(p.svg); await img.decode()
    const c = document.createElement('canvas'); c.width = p.w * 8; c.height = p.h * 8; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.93)); if (!blob) throw new Error('the page couldn’t be drawn')
    const jpg = new Uint8Array(await blob.arrayBuffer()), draw = `q ${pt(p.w)} 0 0 ${pt(p.h)} 0 0 cm /I Do Q`
    obj(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pt(p.w)} ${pt(p.h)}]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`))
    obj(n + 1, () => put(`<</Length ${draw.length}>>stream\n${draw}\nendstream`))
    obj(n + 2, () => { put(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>stream\n`); put(jpg); put('\nendstream') })
  }
  const xref = size, total = 3 + pages.length * 3
  put(`xref\n0 ${total}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`)
  const out = new Uint8Array(size); let o = 0; for (const p of parts) { out.set(p, o); o += p.length }
  return out
}
