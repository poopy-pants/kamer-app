import * as THREE from 'three'
import { build, M, mat } from '../src/canvas/house'
import { solve } from '../src/model/geometry'
import type { Geo } from '../src/model/geometry'
import { examplePlan } from '../src/model/plans'
import { here, itemsOf } from '../src/model/storeys'
import { back, clamp, out, smooth, Stage } from './stage'
import type { Pose } from './stage'

/** A measurement or a name on the plan, as a place on the floor */
export interface Mark { at: THREE.Vector3; text: string; side: boolean; name?: boolean; n: number }
const between = (v: number, a: number, b: number) => smooth(clamp((v - a) / (b - a)))
/** The example flat from Kamer. First its walls, then what's in it, then it stands up and you go inside. */
export class House extends Stage {
  private t = 0; private geo: Geo; private lines: { o: THREE.Object3D; n: number }[] = []; private floors: THREE.Mesh[] = []; private walls: { o: THREE.Object3D; low: number }[] = []; private things: { o: THREE.Object3D; y: number; n: number }[] = []; private roof: THREE.Object3D[] = []; private root = new THREE.Group(); private shown = -1; private X: number; private Z: number
  marks: Mark[] = []
  constructor(el: HTMLCanvasElement, calm: boolean) {
    super(el, calm, { color: '#05070a', opacity: 0.35 }); this.quick = 6
    const plan = examplePlan(), s = here(plan), geo = (this.geo = solve(plan)), xs = geo.walls.flatMap((w) => w.quad.map((p) => p.x)), ys = geo.walls.flatMap((w) => w.quad.map((p) => p.y)); this.X = (Math.min(...xs) + Math.max(...xs)) / 2; this.Z = (Math.min(...ys) + Math.max(...ys)) / 2; this.light([-5, 13, 4.5], [0, 0, 0], 7)
    const { root, walls } = build(s, geo, itemsOf(s), true, false, [], 0, '#f4f1ea', true, false); this.root.add(root); this.root.position.set(-this.X * M, 0, -this.Z * M); this.scene.add(this.root)
    const top = mat('#f7f6f3'); for (const o of [...root.children]) { if (!(o instanceof THREE.Mesh) || o.userData.item) continue; if (o.material === top) this.roof.push(o); else { const m = (o.material as THREE.MeshStandardMaterial).clone(); m.transparent = true; o.material = m; this.floors.push(o) } }
    root.children.filter((o) => o.userData.item).forEach((o, n, l) => this.things.push({ o, y: o.position.y, n: n / l.length }))
    for (const w of walls) { const q = w.of!; this.walls.push({ o: w.full, low: w.between ? 0.38 : (q.a.y + q.b.y) / 2 > 300 || Math.min(q.a.x, q.b.x) > 900 ? 0.035 : 1 }) }
    // the walls as they're being drawn, one after the other
    geo.walls.forEach((w, n) => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry((w.len + w.wall.t) * M, 0.02, w.wall.t * M).translate(((w.len - w.wall.t) / 2 + w.wall.t / 2) * M, 0.01, 0), new THREE.MeshBasicMaterial({ color: '#f4f1ea' })); g.position.set((w.a.x + (w.out.x * w.wall.t) / 2) * M, 0, (w.a.y + (w.out.y * w.wall.t) / 2) * M); g.rotation.y = -Math.atan2(w.dir.y, w.dir.x); g.add(b); this.root.add(g); this.lines.push({ o: g, n: n / geo.walls.length }) })
    let n = 0; for (const r of geo.rooms) { const c = r.label; r.poly.forEach((p, k) => { const q = r.poly[(k + 1) % r.poly.length], len = Math.hypot(q.x - p.x, q.y - p.y); if (len < 60) return; const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, d = { x: (q.y - p.y) / len, y: -(q.x - p.x) / len }, way = (mx - c.x) * d.x + (my - c.y) * d.y > 0 ? 1 : -1; if (Math.abs(mx - 565) < 12) return; this.marks.push({ at: this.place(mx + d.x * way * 32, my + d.y * way * 32), text: `${Math.round(len * 10) / 10} cm`, side: Math.abs(q.x - p.x) < 5, n: n++ }) }); this.marks.push({ at: this.place(c.x, c.y), text: `${r.name}|${(r.area / 10000).toFixed(1)} m²`, side: false, name: true, n: n++ }) }
  }
  private place(x: number, y: number) { return new THREE.Vector3((x - this.X) * M, 0.05, (y - this.Z) * M) }
  /** 0: the plan. 1: with everything in it. 2: in 3D. 3: inside. */
  go(t: number) { this.t = t; this.aim(); this.wake() }
  get progress() { return this.t }
  protected resized() { this.aim() }
  private aim() {
    const small = this.W <= 860, a = this.cam.aspect, t = this.t, wide = small ? 0.88 : 0.56, high = small ? 0.5 : 0.78, ox = small ? 0.03 : 0.19, oy = small ? -0.12 : 0
    const plan: Pose = { x: 0, y: 0, z: 0, far: this.far(10.2, 5.6, wide, high), yaw: 0, pitch: 1.5707, fov: 28, ox, oy }, up: Pose = { x: 0.1, y: 0.5, z: 0.1, far: this.far(11, 6.6, wide, high), yaw: 0.4, pitch: 0.74, fov: 28, ox, oy }
    const e = this.place(452, 352), q = this.place(150, 105), eye = [e.x, 1.58, e.z], to = [q.x, 0.95, q.z], far = Math.hypot(eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]), inside: Pose = { x: to[0], y: to[1], z: to[2], far, yaw: Math.atan2(eye[0] - to[0], eye[2] - to[2]), pitch: Math.asin((eye[1] - to[1]) / far), fov: a < 1 ? 74 : 56, ox: 0, oy: small ? -0.06 : 0 }
    const mix = (p: Pose, r: Pose, k: number) => { const o = {} as Pose; for (const f of Object.keys(p) as (keyof Pose)[]) o[f] = f === 'far' ? Math.exp(Math.log(p[f]) + (Math.log(r[f]) - Math.log(p[f])) * k) : p[f] + (r[f] - p[f]) * k; return o }
    this.lookAt(t < 2 ? mix(plan, up, between(t, 1.25, 1.95)) : mix(up, inside, between(t, 2.2, 2.95)))
  }
  /** how much of the plan is drawn, for the measurements */
  drawn = 0
  protected tick(dt: number) {
    // follows the page a little behind, so the wheel of a mouse doesn't make it jump
    const by = this.t - this.shown; if (this.shown < 0 || this.calm) this.shown = this.t; else if (Math.abs(by) > 0.0008) this.shown += by * (1 - Math.exp(-dt * 7)); else if (this.shown === this.t) return false; else this.shown = this.t
    const t = this.shown, draw = between(t, -0.05, 0.5) * 1.02, rise = between(t, 1.2, 1.9), into = between(t, 2.35, 2.9), floor = between(t, 0.5, 0.75); this.drawn = draw
    for (const l of this.lines) { const u = clamp((draw - l.n * 0.8) / 0.2); l.o.visible = u > 0 && draw < 1; l.o.scale.x = Math.max(0.001, smooth(u)) }
    for (const w of this.walls) { w.o.visible = draw >= 1; w.o.scale.y = Math.max(0.006, rise * (w.low + (1 - w.low) * into)) }
    for (const f of this.floors) { f.visible = floor > 0; (f.material as THREE.MeshStandardMaterial).opacity = floor }
    for (const q of this.things) { const u = clamp((t - 0.55 - q.n * 0.35) / 0.2); q.o.visible = u > 0; q.o.scale.setScalar(Math.max(0.0001, u ? back(u) : 0)); q.o.position.y = q.y + (1 - out(u)) * 0.5 }
    for (const c of this.roof) c.visible = this.now.y + Math.sin(this.now.pitch) * this.now.far < 2.3
    this.r.shadowMap.needsUpdate = true; return true
  }
}
