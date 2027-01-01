import * as THREE from 'three'

/** Where the camera looks (in metres), from how far, from which side and how wide. */
export interface Pose { x: number; y: number; z: number; far: number; yaw: number; pitch: number; fov: number; /** how far off the middle of the screen */ ox: number; oy: number }
const FIELDS = ['x', 'y', 'z', 'far', 'yaw', 'pitch', 'fov', 'ox', 'oy'] as const
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), out = (u: number) => 1 - (1 - u) ** 4, back = (u: number) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2, smooth = (u: number) => u * u * (3 - 2 * u)

/** A picture in 3D that only draws itself when something moves and you can see it. */
export abstract class Stage {
  protected r: THREE.WebGLRenderer; protected scene = new THREE.Scene(); protected cam = new THREE.PerspectiveCamera(28, 1, 0.05, 200); protected sun = new THREE.DirectionalLight('#fff4e0', 2.5)
  protected now: Pose = { x: 0, y: 1, z: 0, far: 10, yaw: 0, pitch: 0.3, fov: 28, ox: 0, oy: 0 }; protected goal = { ...this.now }; private first = true; private busy = 0; private last = 0; private seen = false; protected lean = { x: 0, y: 0 }; protected W = 1; protected H = 1; private v = new THREE.Vector3()
  /** called after every picture, to put names and measurements where they belong */
  onframe: (at: (p: THREE.Vector3) => { x: number; y: number }) => void = () => undefined
  constructor(protected el: HTMLCanvasElement, protected calm: boolean, shadow: { color: string; opacity: number }) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true, powerPreference: 'high-performance' })); r.setPixelRatio(Math.min(innerWidth < 700 ? 1.75 : 2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#e9dfd0', 1.5)); for (const [x, z, k, c] of [[0, 1, 0.9, '#fff3e2'], [-1, 0, 0.45, '#fff3e2'], [1, 0, 0.5, '#eef2ff']] as const) { const l = new THREE.DirectionalLight(c, k); l.position.set(x, 0, z); this.scene.add(l) }
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.02; s.shadow.radius = 2.5; const q = s.shadow.camera; q.near = 1; q.far = 34; this.scene.add(s, s.target)
    const g = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShadowMaterial(shadow)); g.position.y = -0.05; g.receiveShadow = true; this.scene.add(g)
    new ResizeObserver(() => this.size()).observe(el.parentElement!); this.size()
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) this.wake() }).observe(el)
    if (!calm && matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => { this.lean = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; this.wake() }, { passive: true })
  }
  /** where the sun stands, and how much ground its shadows cover */
  protected light(at: [number, number, number], to: [number, number, number], r: number) { const s = this.sun, c = s.shadow.camera; s.position.set(...at); s.target.position.set(...to); s.target.updateMatrixWorld(); c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); this.r.shadowMap.needsUpdate = true }
  private size() { const p = this.el.parentElement!; this.W = p.clientWidth; this.H = p.clientHeight; if (!this.W || !this.H) return; this.r.setSize(this.W, this.H, false); this.cam.aspect = this.W / this.H; this.resized(); this.wake() }
  protected resized() { /* for whoever needs to know */ }
  /** Far enough to see something this wide in this part of the screen's width, and this high in this part of its height. */
  far(w: number, h: number, wide: number, high: number, fov = 28) { const v = Math.tan((fov * Math.PI) / 360); return Math.max(w / 2 / (v * this.cam.aspect * wide), h / 2 / (v * high)) }
  lookAt(p: Partial<Pose>, jump = false) { Object.assign(this.goal, p); if (this.first || jump || this.calm) { Object.assign(this.now, this.goal); this.first = false } this.wake() }
  wake() { if (!this.busy && this.seen && this.W > 1) { this.last = performance.now(); this.busy = requestAnimationFrame(this.step) } }
  /** One step of whatever is moving. True while it isn't done. */
  protected abstract tick(dt: number): boolean
  protected quick = 4.5
  private step = (time: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (time - this.last) / 1000)), n = this.now, g = this.goal, k = 1 - Math.exp(-dt * this.quick); this.last = time; this.busy = 0
    let moving = this.tick(dt); for (const f of FIELDS) { const by = g[f] - n[f]; if (Math.abs(by) > 0.0005) { n[f] += by * k; moving = true } else n[f] = g[f] }
    const yaw = n.yaw + this.lean.x * 0.12, pitch = Math.min(1.5707, n.pitch + this.lean.y * 0.05 * (n.pitch > 1.4 ? 0 : 1)), c = this.cam; c.position.set(n.x + Math.sin(yaw) * Math.cos(pitch) * n.far, n.y + Math.sin(pitch) * n.far, n.z + Math.cos(yaw) * Math.cos(pitch) * n.far)
    c.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)); c.lookAt(n.x, n.y, n.z); c.fov = n.fov; c.near = Math.max(0.03, n.far * 0.03); c.far = n.far * 4 + 40; c.setViewOffset(this.W, this.H, -n.ox * this.W, -n.oy * this.H, this.W, this.H)
    this.r.render(this.scene, c); this.onframe((p) => { this.v.copy(p).project(c); return { x: ((this.v.x + 1) / 2) * this.W, y: ((1 - this.v.y) / 2) * this.H } })
    if (moving && this.seen) this.busy = requestAnimationFrame(this.step)
  }
}
