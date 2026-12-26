import type { Plan } from './types'
import { CURTAINS, FABRICS } from './curtains'
import { inside, solve } from './geometry'
import { isStructure } from './modes'
import { itemsOf, storeys } from './storeys'

export interface Line { name: string; count: number; w: number; d: number; h: number; room: string; color: string }
/** Everything in the plan you'd have to own or buy, the same things counted together, room by room. */
export function shopping(plan: Plan): Line[] {
  const out = new Map<string, Line>(), all = storeys(plan)
  for (const s of all) {
    const geo = solve(s), floor = all.length > 1 ? s.name : ''
    const put = (name: string, w: number, d: number, h: number, color: string, room: string) => {
      const l = { name, count: 1, w, d, h, color, room: [room, floor].filter(Boolean).join(', ') }, key = JSON.stringify([name, w, d, h, color, l.room]), was = out.get(key)
      if (was) was.count++; else out.set(key, l)
    }
    for (const i of itemsOf(s)) if (!isStructure(i) && i.kind !== 'person') { const r = geo.rooms.find((q) => inside(i, q.poly)); put(i.name, i.w, i.d, i.h, i.color, r ? r.name || 'Room' : 'Outside') }
    for (const { o } of geo.openings) if (o.curtain) { const r = geo.rooms.find((q) => q.edges.some((e) => e.wall === o.wall)); put(CURTAINS.find((c) => c.style === o.curtain!.style)!.name + (o.kind === 'window' ? ' for a window' : ' for a sliding door'), o.w, 0, o.h, o.curtain.color ?? FABRICS[0], r ? r.name || 'Room' : '') }
  }
  return [...out.values()].sort((a, b) => a.room.localeCompare(b.room) || a.name.localeCompare(b.name))
}
/** For a spreadsheet. A name that looks like a sum is kept as words. */
export function table(lines: Line[], sep: string, size: (cm: number) => string, unit: string): string {
  const q = (v: string | number) => { let s = String(v).replace(/[\t\r\n]+/g, ' '); if (/^[=+\-@]/.test(s)) s = `'${s}`; return sep === ',' && /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return [['Item', 'How many', `Width (${unit})`, `Depth (${unit})`, `Height (${unit})`, 'Room'], ...lines.map((l) => [l.name, l.count, size(l.w), l.d ? size(l.d) : '', size(l.h), l.room])].map((r) => r.map(q).join(sep)).join('\r\n')
}
