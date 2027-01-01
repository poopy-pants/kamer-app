import * as THREE from 'three'
import { build, M, thing } from '../src/canvas/house'
import { addLoop, setRoom } from '../src/model/edit'
import { solve } from '../src/model/geometry'
import { emptyPlan, fromPreset, rect } from '../src/model/plans'
import { here, itemsOf } from '../src/model/storeys'
import type { Floor, Item } from '../src/model/types'
import { back, clamp, out, Stage } from './stage'

/** A wall with a gap in it, and something that may or may not fit there. */
export interface Nook { word: string; /** the gap, in cm */ gap: number; from: number; to: number; /** how wide it is when it arrives, and how wide it gets */ start: number; try: number }
interface Made extends Nook { W: number; D: number; x: number; floor: Floor; color?: string; paint: string; around: (x0: number, x1: number, W: number) => Item[]; item: (w: number, x: number) => Item }
const art = (pic: string, x: number, z: number, w: number, h: number): Item => ({ id: pic, kind: 'art', name: pic, w, d: 3, h, z, color: '#f4f2ec', x, y: 1.6, rot: 0, pic } as Item)
const NOOKS: Made[] = [
  { word: 'couch', gap: 236, from: 140, to: 300, start: 215, try: 262, W: 406, D: 250, x: 80, floor: 'oak', paint: '#f3efe6', item: (w, x) => fromPreset('Three-seater sofa', x, 47, 0, { w }),
    around: (a, b, W) => [fromPreset('Bookshelf', a - 40, 15.5), fromPreset('Display cabinet', b + 45, 20.5), fromPreset('Rug, 160 × 230', W / 2 - 5, 150, 90, { w: 150, d: 230 }), fromPreset('Coffee table', W / 2 - 5, 152), art('sea', (a + b) / 2, 132, 110, 70)] },
  { word: 'bed', gap: 172, from: 92, to: 210, start: 156, try: 187, W: 372, D: 290, x: 100, floor: 'carpet', paint: '#e4ece8', item: (w, x) => fromPreset('Queen bed', x, 99, 0, { w }),
    around: (a, b, W) => [fromPreset('Wardrobe, 2 doors', a - 50, 30.5), fromPreset('Wardrobe, 2 doors', b + 50, 30.5), fromPreset('Large plant', W - 32, 240, 0, { w: 46, d: 46, h: 90 }), art('protea', (a + b) / 2, 150, 60, 60)] },
  { word: 'fridge', gap: 76, from: 48, to: 110, start: 60, try: 91, W: 316, D: 210, x: 120, floor: 'tile', paint: '#f2ece0', item: (w, x) => (w > 84 ? fromPreset('Double-door fridge', x, 37.5, 0, { w }) : fromPreset('Fridge freezer', x, 37.5, 0, { w, d: 74 })),
    around: (a, b) => [fromPreset('Counter, 60 cm', a - 90, 30.5), fromPreset('Kitchen drawers', a - 30, 30.5), fromPreset('Stove, 60 cm', b + 30, 30.5), fromPreset('Counter, 60 cm', b + 90, 30.5), fromPreset('Wall cupboard', a - 60, 17, 0, { w: 120 }), fromPreset('Wall cupboard', b + 90, 17, 0, { w: 60 })] },
  { word: 'desk', gap: 152, from: 80, to: 200, start: 140, try: 180, W: 346, D: 230, x: 120, floor: 'herringbone', paint: '#eef0f2', item: (w, x) => fromPreset('Desk', x, 36, 0, { w }),
    around: (a, b) => [fromPreset('Wide bookshelf', a - 60, 18, 0, { w: 120, color: '#b98d5f' }), fromPreset('Filing cabinet', b + 37, 31.5, 0, { w: 74, h: 104 }), fromPreset('Office chair', (a + b) / 2, 112, 180), fromPreset('Monitor', (a + b) / 2, 24, 0, { z: 74 }), art('hills', (a + b) / 2 + 2, 150, 90, 50)] },
]
export const nooks: Nook[] = NOOKS
interface Set3 { n: Made; g: THREE.Group; rise: { o: THREE.Object3D; to: number }[]; pop: { o: THREE.Object3D; at: number; y: number }[]; slot: THREE.Group; w: number; bad: boolean; p: number }

export class Nooks extends Stage {
  private sets = new Map<string, Set3>(); private word = ''; private w = 0
  constructor(el: HTMLCanvasElement, calm: boolean) { super(el, calm, { color: '#5a4300', opacity: 0.16 }); this.light([-3.6, 9, 6.4], [0, 0, 1], 5) }
  private make(word: string): Set3 {
    const had = this.sets.get(word); if (had) return had
    const n = NOOKS.find((q) => q.word === word)!, plan = emptyPlan(); plan.wallH = 250; addLoop(plan, rect(0, 0, n.W, n.D), 11); setRoom(plan, solve(plan).rooms[0], { name: word, floor: n.floor, color: n.color, paint: n.paint })
    plan.layouts[0].items = n.around(n.x, n.x + n.gap, n.W); const s = here(plan), { root, walls } = build(s, solve(plan), itemsOf(s), false, false, [], 0, '#fffdf8', false, false), g = new THREE.Group(), slot = new THREE.Group()
    root.position.set((-n.W / 2) * M, 0, 0); g.add(root); root.add(slot); g.visible = false; this.scene.add(g)
    const rise = walls.map((w) => ({ o: w.full, to: w.of && Math.min(w.of.a.y, w.of.b.y) > n.D - 5 ? 0.03 : 1 })), stand = root.children.filter((o) => o.userData.item), pop = stand.map((o, k) => ({ o, at: 0.34 + (k / stand.length) * 0.3, y: o.position.y }))
    const q: Set3 = { n, g, rise, pop: [...pop, { o: slot, at: 0.5, y: 0 }], slot, w: 0, bad: false, p: 0 }; this.sets.set(word, q); return q
  }
  /** makes a room ahead of time */
  ahead(word: string) { this.make(word) }
  show(word: string, wide: number) { const w = Math.round(wide * 2) / 2; this.make(word); if (word !== this.word) { this.word = word; this.frame() } this.w = w; this.wake() }
  get up() { return (this.sets.get(this.word)?.p ?? 0) > 0.85 }
  /** the gap and the thing in it, as places in the room: left and right, in metres */
  get spots() { const q = this.sets.get(this.word); if (!q) return null; const { n } = q, x = (v: number) => (v - n.W / 2) * M, i = n.item(this.w, 0), mid = n.x + n.gap / 2, top = (i.h + 15) * M, at = (v: number, y: number, z: number) => new THREE.Vector3(x(v), y, z); return { gap: [at(n.x, top, 0.02), at(n.x + n.gap, top, 0.02)], thing: [at(mid - this.w / 2, (i.h * M) / 2, (i.y + i.d / 2) * M), at(mid + this.w / 2, (i.h * M) / 2, (i.y + i.d / 2) * M)] } }
  /** how many cm a pixel is, where the thing stands */
  get cm() { const n = this.now, v = Math.tan((n.fov * Math.PI) / 360); return (2 * v * n.far * 100) / this.H }
  protected resized() { this.frame() }
  private frame() {
    const n = NOOKS.find((q) => q.word === this.word); if (!n) return; const small = this.W <= 860, high = small ? (this.H < 740 ? 0.43 : this.W > 560 ? 0.43 : 0.47) : this.H < 760 ? 0.49 : 0.53
    this.lookAt({ x: 0, y: 1.02, z: n.D * 0.3 * M, yaw: 0, pitch: 0.24, far: this.far((n.W + 24) * M, 2.9, small ? 0.96 : 0.74, high), ox: 0, oy: small ? 0.24 : 0.222, fov: 28 })
  }
  private fold(q: Set3) {
    const p = q.p; q.g.visible = p > 0; if (!p) return; const s = out(clamp(p / 0.3)); q.g.scale.set(1, 1, Math.max(0.001, s))
    for (const w of q.rise) w.o.scale.y = Math.max(0.0005, w.to * out(clamp((p - 0.12) / 0.45))); for (const a of q.pop) { const u = clamp((p - a.at) / 0.32); a.o.scale.setScalar(Math.max(0.0001, u ? back(u) : 0)); a.o.position.y = a.y + (1 - out(u)) * 0.4 }
    this.r.shadowMap.needsUpdate = true
  }
  protected tick(dt: number) {
    let moving = false, old = false
    for (const [id, q] of this.sets) if (id !== this.word && q.p > 0) { q.p = this.calm ? 0 : Math.max(0, q.p - dt * 3); this.fold(q); moving = true; if (q.p > 0.2) old = true }
    const q = this.sets.get(this.word); if (!q) return moving
    if (q.p < 1 && !old) { q.p = this.calm ? 1 : Math.min(1, q.p + dt / 1.3); this.fold(q); moving = true }
    const bad = this.w > q.n.gap + 0.05; if (q.w !== this.w || q.bad !== bad) {
      for (const c of [...q.slot.children]) { c.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose() }); c.removeFromParent() }
      const i = q.n.item(this.w, 0), g = thing(bad ? { ...i, color: '#e2523c' } : i); g.position.set((q.n.x + q.n.gap / 2) * M, i.z * M + 0.002, (i.y + (bad ? 1.2 : 0)) * M); q.slot.add(g); q.w = this.w; q.bad = bad; this.r.shadowMap.needsUpdate = true; moving = true
    }
    return moving
  }
}
