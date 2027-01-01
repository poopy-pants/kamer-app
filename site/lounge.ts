import * as THREE from 'three'
import { build, M, thing } from '../src/canvas/house'
import { solve } from '../src/model/geometry'
import { here } from '../src/model/storeys'
import type { Item } from '../src/model/types'
import { D, issues, item, KEYS, LAYOUTS, plan, W, WITH } from './layouts'
import type { Key } from './layouts'
import { back, clamp, out, smooth, Stage } from './stage'

interface At { x: number; y: number; rot: number }
interface Piece { k: Key; i: Item; g: THREE.Group; now: At; from: At; to: At; /** how far it is on its way; 1 is there */ u: number; wait: number; far: number; lift: number }
const LONG = 0.95
/** A lounge whose furniture walks from one layout to the next, and that you can push around yourself. */
export class Lounge extends Stage {
  private plan = plan(); private geo = solve(this.plan); private all: Piece[] = []; private room = new THREE.Group(); private rise: { o: THREE.Object3D; to: number }[] = []; private p = 0; private ring: THREE.Mesh; private yellow = new THREE.MeshBasicMaterial({ color: '#f6c945' }); private red = new THREE.MeshBasicMaterial({ color: '#cf3d26' })
  private ray = new THREE.Raycaster(); private held: { q: Piece; x: number; y: number; at: At; floor: THREE.Plane; moved: boolean; grab: THREE.Vector3; rest: { q: Piece; dx: number; dy: number }[] } | null = null; private over: Piece | null = null
  /** what Kamer says about the thing in your hand, and where that goes */
  say: { text: string; bad: boolean; at: THREE.Vector3 } | null = null
  /** you moved something yourself */
  onyours: () => void = () => undefined
  constructor(el: HTMLCanvasElement, calm: boolean) {
    super(el, calm, { color: '#5a4300', opacity: 0.16 }); this.light([4.2, 9, 5.4], [0, 0, 0], 5.4)
    const s = here(this.plan), { root, walls } = build(s, this.geo, [], false, false, [], 0, '#fffdf8', false, false); root.position.set((-W / 2) * M, 0, (-D / 2) * M); this.room.add(root); this.scene.add(this.room)
    for (const w of walls) { const a = w.of!.a, b = w.of!.b; this.rise.push({ o: w.full, to: Math.min(a.y, b.y) > D - 5 || Math.min(a.x, b.x) > W - 5 ? 0.03 : 1 }) }
    for (const k of KEYS) { const at = LAYOUTS[0].at[k], i = item(k, at), g = thing(i), n = { x: at[0], y: at[1], rot: at[2] }; g.userData.key = k; root.add(g); this.all.push({ k, i, g, now: { ...n }, from: n, to: n, u: 1, wait: 0, far: 0, lift: 0 }) }
    this.ring = new THREE.Mesh(new THREE.BufferGeometry(), this.yellow); this.ring.visible = false; root.add(this.ring); this.resized(); this.hands()
  }
  private get(k: Key) { return this.all.find((q) => q.k === k)! }
  get ready() { return this.p >= 1 }
  /** everything to its place in this layout */
  show(n: number) { const l = LAYOUTS[n]; this.over = null; this.point(null); this.all.forEach((q, j) => this.send(q, l.at[q.k], q.k === 'rug' ? 0 : 0.04 + j * 0.035)); this.wake() }
  private send(q: Piece, [x, y, rot]: readonly [number, number, number], wait: number) { const turn = ((((rot - q.now.rot) % 360) + 540) % 360) - 180; q.from = { ...q.now }; q.to = { x, y, rot: q.now.rot + turn }; q.far = Math.hypot(x - q.now.x, y - q.now.y) + Math.abs(turn) * 0.6; if (q.far < 0.5) { q.u = 1; q.now = { ...q.to }; return } q.u = this.calm ? 0.999 : 0; q.wait = this.calm ? 0 : wait }
  protected resized() {
    const small = this.W <= 860, tall = !small && this.W < this.H, low = this.H < 760, [wide, high, ox, oy] = small ? [0.93, low ? 0.36 : 0.42, 0, low ? 0.135 : 0.15] : tall ? [0.9, 0.5, 0.02, 0.12] : [0.62, low ? 0.61 : 0.655, 0.105, low ? 0.088 : 0.084]
    this.lookAt({ x: 0, y: 0.6, z: 0.1, yaw: 0.5, pitch: 0.62, far: this.far(7.3, 5.8, wide, high, 26), ox, oy, fov: 26 })
  }

  /* Your own hands on it */
  private aim(e: PointerEvent) { const r = this.el.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.cam) }
  private hit(e: PointerEvent) { this.aim(e); const h = this.ray.intersectObjects(this.all.map((q) => q.g), true)[0]; if (!h) return null; let o: THREE.Object3D | null = h.object; while (o && !o.userData.key) o = o.parent; let q = o && this.get(o.userData.key as Key); if (q?.k === 'tv') q = this.get('unit'); return q ? { q, at: h.point } : null }
  private hands() {
    const el = this.el
    el.addEventListener('pointerdown', (e) => {
      if (e.button || !this.ready) return; const h = this.hit(e); if (!h) return; const q = h.q, near = (k: Key) => { const c = this.get(k); return Math.hypot(c.now.x - q.now.x, c.now.y - q.now.y) < 105 }
      for (const c of this.all) if (c.u < 1) { c.u = 1; c.now = { ...c.to } }
      this.held = { q, x: e.clientX, y: e.clientY, at: { ...q.now }, floor: new THREE.Plane(new THREE.Vector3(0, 1, 0), -h.at.y), moved: false, grab: h.at.clone(), rest: (WITH[q.k] ?? []).filter(near).map((k) => { const c = this.get(k); return { q: c, dx: c.now.x - q.now.x, dy: c.now.y - q.now.y } }) }
      el.setPointerCapture(e.pointerId); el.style.cursor = 'grabbing'; this.onyours(); this.point(q)
    })
    el.addEventListener('pointermove', (e) => {
      const h = this.held
      if (!h) { if (e.pointerType !== 'mouse' || !this.ready) return; const q = this.hit(e)?.q ?? null; if (q !== this.over) { this.over = q; el.style.cursor = q ? 'grab' : ''; this.point(q) } return }
      if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 4) return; h.moved = true; this.aim(e); const to = this.ray.ray.intersectPlane(h.floor, new THREE.Vector3()); if (!to) return
      this.put(h.q, h.at.x + (to.x - h.grab.x) / M, h.at.y + (to.z - h.grab.z) / M); for (const r of h.rest) this.put(r.q, h.q.now.x + r.dx, h.q.now.y + r.dy); this.point(h.q); this.wake()
    })
    const end = (e: PointerEvent) => {
      const h = this.held; if (!h) return; this.held = null; el.style.cursor = e.pointerType === 'mouse' ? 'grab' : ''
      if (!h.moved && e.type === 'pointerup') { const { x, y } = h.q.now, turn = (q: Piece, px: number, py: number) => { const [cx, cy] = this.inside(q, px, py, q.now.rot + 90); this.send(q, [cx, cy, q.now.rot + 90], 0) }; turn(h.q, x, y); const c = h.q.to; for (const r of h.rest) turn(r.q, c.x - r.dy, c.y + r.dx) }
      if (e.pointerType !== 'mouse') { this.over = null; setTimeout(() => { if (!this.held) this.point(null, true) }, 2600) } this.wake()
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', () => { if (!this.held && this.over) { this.over = null; this.point(null) } })
  }
  /** the nearest place in the room, so nothing goes through a wall */
  private inside(q: Piece, x: number, y: number, rot: number): [number, number] { const r = (rot * Math.PI) / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), hx = (c * q.i.w + s * q.i.d) / 2, hy = (s * q.i.w + c * q.i.d) / 2; return [clamp(x, hx, W - hx), clamp(y, hy, D - hy)] }
  private put(q: Piece, x: number, y: number) { const [a, b] = this.inside(q, x, y, q.now.rot); q.now = { x: a, y: b, rot: q.now.rot }; q.to = { ...q.now }; q.u = 1; q.lift = 0 }
  /** the frame around what you have, yellow when it's fine and red when it isn't */
  private seen2: Piece | null = null
  private point(q: Piece | null, soft = false) {
    if (soft && this.held) return; this.seen2 = q; if (!q) { this.say = null; this.ring.visible = false; this.wake(); return }
    const a = q.i.w / 2 + 3, b = q.i.d / 2 + 3, t = 4, s = new THREE.Shape([[-a - t, -b - t], [a + t, -b - t], [a + t, b + t], [-a - t, b + t]].map(([x, y]) => new THREE.Vector2(x * M, y * M))); s.holes.push(new THREE.Path([[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, y]) => new THREE.Vector2(x * M, y * M)))); this.ring.geometry.dispose(); this.ring.geometry = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); this.ring.visible = true; this.check(); this.wake()
  }
  private check() {
    const q = this.seen2; if (!q) return; const now = this.all.map((c) => ({ ...c.i, x: c.now.x, y: c.now.y, rot: c.now.rot })), mine = new Set<string>([q.k, ...(WITH[q.k] ?? [])]), bad = issues(now, this.geo).find((i) => mine.has(i.id) || (i.other && mine.has(i.other)))
    this.ring.material = bad ? this.red : this.yellow; this.ring.position.set(q.now.x * M, 0.035, q.now.y * M); this.ring.rotation.y = (-q.now.rot * Math.PI) / 180
    const top = (q.k === 'unit' ? 125 : q.i.h) + 22; this.say = { text: bad ? `${bad.text}.` : `${q.i.name}, ${q.i.w} × ${q.i.d} cm`, bad: !!bad, at: new THREE.Vector3((q.now.x - W / 2) * M, top * M, (q.now.y - D / 2) * M) }
  }
  protected tick(dt: number) {
    let moving = false
    if (this.p < 1) { this.p = this.calm ? 1 : Math.min(1, this.p + dt / 1.5); for (const w of this.rise) w.o.scale.y = Math.max(0.0005, w.to * out(clamp(this.p / 0.5))); moving = true }
    this.all.forEach((q, j) => {
      const was = q.u; if (q.u < 1) { if (q.wait > 0) q.wait -= dt; else q.u = Math.min(1, q.u + dt / (LONG + q.far * 0.0006)); const u = smooth(q.u); q.now = { x: q.from.x + (q.to.x - q.from.x) * u, y: q.from.y + (q.to.y - q.from.y) * u, rot: q.from.rot + (q.to.rot - q.from.rot) * u }; q.lift = q.k === 'rug' ? 0 : Math.sin(Math.PI * clamp(q.u * 1.04)) * Math.min(62, 12 + q.far * 0.16); if (q.u === 1) { q.lift = 0; q.now.rot = ((q.now.rot % 360) + 360) % 360; q.to = { ...q.now } } moving = true }
      const v = this.p < 1 ? clamp((this.p - 0.25 - (j / this.all.length) * 0.4) / 0.35) : 1, g = q.g; if (this.p < 1 || was < 1 || this.held) { g.visible = v > 0; g.scale.setScalar(Math.max(0.0001, v ? back(v) : 0)) }
      g.position.set(q.now.x * M, (q.i.z + q.lift) * M + 0.002 + (1 - out(v)) * 0.5, q.now.y * M); g.rotation.y = (-q.now.rot * Math.PI) / 180
    })
    if (moving || this.held) { this.r.shadowMap.needsUpdate = true; if (this.seen2) this.check() }
    return moving
  }
}
