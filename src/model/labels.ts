import type { Pt } from './types'
import { dist, inside, toSegment } from './geometry'
import { overlap } from './fit'

/** Where a name fits without covering anything: as near its usual place as it can be. w and h are its size on the plan. Null when there's no such place. */
export function labelSpot(poly: Pt[], home: Pt, w: number, h: number, stuff: Pt[][]): Pt | null {
  const box = (c: Pt) => [{ x: c.x - w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y + h / 2 }]
  const clear = (c: Pt) => { const b = box(c); return inside(c, poly) && b.every((q) => inside(q, poly)) && !poly.some((a, k) => toSegment(c, a, poly[(k + 1) % poly.length]).d < h / 2) && !stuff.some((s) => overlap(s, b) > 0.5) }
  if (clear(home)) return home
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), spots: Pt[] = []
  for (let i = 1; i < 22; i++) for (let j = 1; j < 22; j++) spots.push({ x: x0 + ((x1 - x0) * i) / 22, y: y0 + ((y1 - y0) * j) / 22 })
  return spots.sort((a, b) => dist(a, home) - dist(b, home)).find(clear) ?? null
}
