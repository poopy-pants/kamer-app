/* How a plan is stood up in 3D: walls, floors, furniture and the garden. Nothing of the window or the store in here, so the website can use it too. */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { FloorLook, Item, Pt, Storey, Yard } from '../model/types'
import { dist, add, clamp, dot, gapOf, inside, sub, toSegment, unit } from '../model/geometry'
import type { Geo, OpeningGeo, WallGeo } from '../model/geometry'
import { footprint, leaves, nearestFace } from '../model/fit'
import { canHang, drapes, hangPast, hangSide, FABRICS, isCloth, ribbon, track } from '../model/curtains'
import { isStairs, stairWallsAt } from '../model/stairs'
import { handrail, METAL, partsOf } from '../model/parts'
import { finishOf, materialOf, pieceOf } from '../model/floors'
import type { Finish } from '../model/floors'
import { DOOR, FRAME, hex, PLASTER, wallColour } from '../model/paint'
import { railings } from '../model/guard'
import { fill, picOf } from '../model/pics'
import { cutOut } from '../model/spaces'
import { here, SLAB, stairHoles } from '../model/storeys'
import { corners, outline, stepsDown, topOf } from '../model/yard'

/* 1 unit is a metre. The plan's x and y become x and z here. */
export const M = 0.01
export const mats = new Map<string, THREE.MeshStandardMaterial>()
export const mat = (c: string, glass = false, alpha = 1) => {
  const key = c + glass + alpha
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: glass ? 0.1 : 0.85, transparent: glass || alpha < 1, opacity: glass ? 0.28 : alpha, depthWrite: !glass && alpha === 1, side: glass || alpha < 1 ? THREE.DoubleSide : THREE.FrontSide }))
  return mats.get(key)!
}
const matOf = mat
/** A lampshade with the light on. */
const glowing = (c: string) => { const key = 'glow' + c; if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, emissive: '#ffd9a0', emissiveIntensity: 0.45 })); return mats.get(key)! }
/** The same repeating piece the plan is drawn with, as a texture. */
function floorTexture(f: Finish) {
  const p = pieceOf(f), c = document.createElement('canvas'), z = Math.min(8, 1400 / Math.max(p.w, p.h))
  c.width = Math.round(p.w * z); c.height = Math.round(p.h * z)
  const x = c.getContext('2d')!; x.scale(c.width / p.w, c.height / p.h); x.fillStyle = p.base; x.fillRect(0, 0, p.w, p.h)
  for (const q of p.ink) { const d = new Path2D(q.d); if (q.fill) { x.fillStyle = q.fill; x.fill(d) } if (q.line) { x.strokeStyle = q.line; x.lineWidth = q.w ?? 1; x.stroke(d) } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(100 / p.w, 100 / p.h); t.rotation = (-f.turn * Math.PI) / 180; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
/** A picture as paint on the front of a box. */
function canvasOf(id: string, w: number, h: number) {
  const p = picOf(id), c = document.createElement('canvas'), z = 640 / Math.max(w, h); c.width = Math.round(w * z); c.height = Math.round(h * z)
  const x = c.getContext('2d')!, f = fill(p, c.width, c.height); x.translate(f.x, f.y); x.scale(f.k, f.k); x.lineCap = x.lineJoin = 'round'; x.fillStyle = p.base; x.fillRect(0, 0, p.w, p.h)
  for (const q of p.ink) { const d = new Path2D(q.d); if (q.fill) { x.fillStyle = q.fill; x.fill(d) } if (q.line) { x.strokeStyle = q.line; x.lineWidth = q.w ?? 1; x.stroke(d) } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })
}
/** A flat shape on the plan, stood up between two heights. */
export function prism(poly: Pt[], z0: number, z1: number, m: THREE.Material, holes: Pt[][] = []) {
  const flat = (l: Pt[]) => l.map((p) => new THREE.Vector2(p.x * M, -p.y * M)), shapes = cutOut(poly, holes).map((q) => { const s = new THREE.Shape(flat(q.outer)); s.holes.push(...q.holes.map((h) => new THREE.Path(flat(h)))); return s })
  const g = new THREE.ExtrudeGeometry(shapes, { depth: (z1 - z0) * M, bevelEnabled: false })
  g.rotateX(-Math.PI / 2); g.translate(0, z0 * M, 0)
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** A wall with its doors and windows cut out, up to a height. */
type Faces = [near: THREE.Material, far: THREE.Material, rest: THREE.Material]
/** A straight length of wall, with its own paint on each side. The corners go: near a, near b, far b, far a. */
function slab(q: Pt[], z0: number, z1: number, m: Faces) {
  const at = (p: Pt, z: number) => new THREE.Vector3(p.x * M, z * M, p.y * M), mid = at({ x: q.reduce((s, p) => s + p.x, 0) / 4, y: q.reduce((s, p) => s + p.y, 0) / 4 }, (z0 + z1) / 2)
  const pos: number[] = [], g = new THREE.BufferGeometry(); let n = 0
  const face = (c: THREE.Vector3[], k: number) => {
    const out = new THREE.Vector3().crossVectors(c[1].clone().sub(c[0]), c[2].clone().sub(c[0])).dot(c[0].clone().add(c[2]).multiplyScalar(0.5).sub(mid)) > 0
    for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(c[i].x, c[i].y, c[i].z)
    g.addGroup(n, 6, k); n += 6
  }
  const up = (a: Pt, b: Pt) => [at(a, z0), at(b, z0), at(b, z1), at(a, z1)]
  face(up(q[0], q[1]), 0); face(up(q[2], q[3]), 1); face(up(q[1], q[2]), 2); face(up(q[3], q[0]), 2); face(q.map((p) => at(p, z1)), 2); face(q.map((p) => at(p, z0)), 2)
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
/** thin: a hair thinner on both sides, so it disappears inside another wall in the same place instead of flickering through it. */
function buildWall(w: WallGeo, openings: OpeningGeo[], H: number, m: Faces, thin = 0) {
  const g = new THREE.Group()
  const at = (s: number, v: number) => add(add(w.a, w.dir, s), w.out, v)
  const holes = openings.map((q) => { const s = dot(sub(q.c, w.a), w.dir); return { s0: clamp(s - q.o.w / 2, 0, w.len), s1: clamp(s + q.o.w / 2, 0, w.len), o: q.o } }).filter((h) => h.s1 - h.s0 > 1).sort((a, b) => a.s0 - b.s0)
  let s = 0
  const piece = (a: number, b: number, z0: number, z1: number) => {
    if (z1 - z0 < 0.5) return
    const first = a <= 0.01, end = b >= w.len - 0.01
    if (b - a < 0.05) return
    const p = a + (first ? 0 : thin), q = b - (end ? 0 : thin), n = thin / Math.max(1, w.wall.t), o0 = first ? w.o0 : p, o1 = end ? w.o1 : q
    g.add(slab([at(p + (o0 - p) * n, thin), at(q + (o1 - q) * n, thin), at(o1 + (q - o1) * n, w.wall.t - thin), at(o0 + (p - o0) * n, w.wall.t - thin)], z0, z1, m))
  }
  for (const h of holes) { if (h.s0 < s) continue; piece(s, h.s0, 0, H); piece(h.s0, h.s1, 0, Math.min(H, h.o.sill)); piece(h.s0, h.s1, Math.min(H, h.o.sill + h.o.h), H); s = h.s1 }
  piece(s, w.len, 0, H)
  return g
}

export interface WallView { /** a wall inside the house, waist-high so you can see over it */ half?: THREE.Object3D; /** what hangs on it, and goes when it's opened up */ on?: THREE.Object3D[]; of?: WallGeo; solid: boolean; y: number; full: THREE.Object3D; low: THREE.Object3D; mid: THREE.Vector3; out: THREE.Vector3; between: boolean }
/** How high the walls inside are when you look in from above. */
const WAIST = 100
/** Whether there's a room on the near side of a wall, and on the far side, whichever way it was drawn. */
function roomsBeside(geo: Geo, w: WallGeo): [boolean, boolean] {
  const room = (v: number[]) => [0.2, 0.5, 0.8].filter((s) => v.some((d) => { const p = add(add(w.a, w.dir, w.len * s), w.out, d); return geo.rooms.some((r) => inside(p, r.poly)) })).length > 1
  return [room([-4, -18, -30]), room([4, 18, 30].map((d) => w.wall.t + d))]
}
/** One thing on its own, around its middle on the floor. */
export function thing(i: Item, ghost = false, struck = false) {
  const g = new THREE.Group(), mat = (c: string, glass = false) => (ghost ? matOf(struck ? '#f0533f' : c, false, struck ? 0.38 : 0.26) : matOf(c, glass))
  for (const p of partsOf(i)) {
    if (p.tall || p.mark) continue
    if (p.s === 'poly') { g.add(prism(p.pts!, p.z, p.z + p.h, mat(p.c))); continue }
    if (p.s === 'bar') {
      const a = new THREE.Vector3(p.x * M, p.z * M, p.y * M), b = new THREE.Vector3(p.to!.x * M, p.to!.z * M, p.to!.y * M), rod = new THREE.Mesh(new THREE.CylinderGeometry(p.r * M, p.r * M, a.distanceTo(b), 8), mat(p.c))
      rod.position.lerpVectors(a, b, 0.5); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); rod.castShadow = true; g.add(rod); continue
    }
    const w = p.w * M, h = p.h * M, d = p.d * M, r = Math.min(p.r * M, w / 2.1, h / 2.1, d / 2.1)
    const geom = p.s === 'box' ? (r > 0.012 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d)) : p.s === 'cyl' ? new THREE.CylinderGeometry(0.5, 0.5, h, 32).scale(w, 1, d) : new THREE.SphereGeometry(0.5, 20, 14).scale(w, h, d)
    const mesh = new THREE.Mesh(geom, p.pic && !ghost ? [0, 1, 2, 3, 4, 5].map((k) => (k === 4 ? canvasOf(p.pic!, p.w, p.h) : mat(p.c))) : p.glow && !ghost ? glowing(p.c) : mat(p.c, p.glass)); mesh.position.set(p.x * M, (p.z + p.h / 2) * M, p.y * M); mesh.castShadow = !p.glass; mesh.receiveShadow = true; g.add(mesh)
  }
  return g
}
/** One floor. solid: a floor under the one in view, seen as the outside of the house. */
export function build(plan: Storey, geo: Geo, items: Item[], dark: boolean, solid: boolean, wells: Pt[][], y: number, outer: string | undefined, roof: boolean, above: boolean, faint: Item[] = [], hit: Set<string> = new Set(), drop = 0, patios: { poly: Pt[]; top: number }[] = [], ground = true, lower?: Storey) {
  const stairs = items.filter((i) => isStairs(i.kind)), feet = stairs.flatMap((i) => footprint(i).map((poly) => ({ i, poly })))
  const beside = (w: WallGeo) => feet.find(({ poly }) => poly.some((v) => toSegment(v, w.a, w.b).d < w.wall.t + 14) || [w.a, w.b, { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }].some((p) => inside(p, poly) || poly.some((v, k) => toSegment(p, v, poly[(k + 1) % poly.length]).d < 14)))
  // seen from inside or outside, walls by the stairs go on up through the opening to the next floor
  const TOP = above && (roof || solid) ? plan.wallH + SLAB - 1 : plan.wallH
  // rooms drawn next to each other each have a wall of their own in the same place: those are seen as one, and open up together
  const twins = new Map(geo.walls.map((w) => [w, w.curved || w.wall.low ? [] : geo.walls.filter((v) => {
    if (v === w || v.curved || v.wall.low || Math.abs(w.dir.x * v.dir.y - w.dir.y * v.dir.x) > 0.02) return false
    const s = v.quad.map((p) => dot(sub(p, w.a), w.dir)), t = v.quad.map((p) => dot(sub(p, w.a), w.out)), long = Math.min(w.len, Math.max(...s)) - Math.max(0, Math.min(...s)), deep = Math.min(w.wall.t, Math.max(...t)) - Math.max(0, Math.min(...t))
    return deep > Math.min(w.wall.t, v.wall.t) * 0.5 && long > Math.max(w.len, v.len) * 0.6
  })]))
  const root = new THREE.Group(), walls: WallView[] = [], H = plan.wallH
  const plaster = (c: string) => mat(c), wm = mat(hex(outer, PLASTER)), edge = new THREE.MeshStandardMaterial({ color: '#4a515c', roughness: 0.95 }), cut = new THREE.MeshStandardMaterial({ color: dark ? '#cfd3da' : '#8a9099', roughness: 0.95 })
  for (const r of geo.rooms) {
    const f = prism(r.poly, plan.level ? -SLAB : -4, 0, new THREE.MeshStandardMaterial({ map: floorTexture(finishOf(r.look)), roughness: materialOf(finishOf(r.look)).shine ?? 0.75 }), wells); f.castShadow = false; root.add(f)
  }
  // ceilings, for when you're standing under them. Stairs go up through theirs.
  if (roof) for (const r of geo.rooms) { const c = prism(r.poly, H - 1.5, H - 0.5, mat('#f7f6f3'), stairHoles(plan)); c.castShadow = false; root.add(c) }
  // named areas with a floor of their own, just on top of the room's
  for (const [n, z] of (plan.zones ?? []).entries()) if (z.floor) { const f = finishOf(z as FloorLook), q = prism(outline(z), 0.05, 0.25 + n * 0.05, new THREE.MeshStandardMaterial({ map: floorTexture(f), roughness: materialOf(f).shine ?? 0.75 }), wells); q.castShadow = false; root.add(q) }
  // the threshold in every doorway
  for (const q of geo.openings) if (q.o.sill < 1) { const p = (s: number, v: number) => add(add(q.c, q.w.dir, (s * q.o.w) / 2), q.w.out, v); const r = geo.rooms.find((x) => x.edges.some((e) => e.wall === q.w.wall.id)); const f = prism(gapOf(q, q.o.w, 0), -4, 0, mat(pieceOf(finishOf(r?.look ?? { floor: 'oak' })).base)); f.castShadow = false; root.add(f) }
  if (plan.level || drop) for (const w of geo.walls) if (!w.wall.low) root.add(prism(w.quad, -(plan.level ? SLAB : drop), 0, wm))
  for (const w of geo.walls) {
    const mine = geo.openings.filter((q) => { const c = sub(q.c, w.a), s = dot(c, w.dir), v0 = dot(c, w.out), same = q.o.wall === w.wall.id; if (same) return !w.curved || (dot(w.dir, q.w.dir) > 0.5 && Math.hypot(c.x - w.dir.x * w.len / 2, c.y - w.dir.y * w.len / 2) < q.o.w + w.len); if (q.host.curved || w.curved) return false; const par = Math.abs(w.dir.x * q.w.dir.y - w.dir.y * q.w.dir.x) < 0.02; if (!par || s < 0 || s > w.len) return false; const flip = dot(q.w.out, w.out) > 0 ? 1 : -1, a = v0 + q.near * flip, b = v0 + q.far * flip; return Math.min(a, b) < w.wall.t - 0.5 && Math.max(a, b) > 0.5 })
    const side = (s: 1 | -1) => plaster(wallColour(geo, { outer }, w, s).c), twin = twins.get(w)!, sides = roomsBeside(geo, w), inner = sides[0] === sides[1], by = w.wall.low ? undefined : beside(w) ?? twin.map(beside).find(Boolean), tall = w.wall.low ?? (by ? TOP : H), body = buildWall(w, mine, tall, [side((-w.side) as 1 | -1), side(w.side), wm]), full = new THREE.Group().add(body), half = inner && !w.wall.low && !solid ? new THREE.Group().add(buildWall(w, mine, Math.min(WAIST, H), [side((-w.side) as 1 | -1), side(w.side), edge], twin.length ? 0.3 : 0)) : undefined, low = buildWall(w, mine, 8, [cut, cut, cut], 0.3)
    for (const q of mine) if (q.host === w) {
      if (q.o.curtain && canHang(q.o)) {
        const c = q.o.curtain, line = track(q, c), m = mat(hex(c.color, FABRICS[0]), false, c.style === 'sheer' ? 0.55 : 1), top = Math.min(H - 2, q.o.sill + q.o.h + (isCloth(c) ? 14 : 5)), foot = isCloth(c) ? (c.long || q.o.sill < 5 ? 2 : Math.max(2, q.o.sill - 14)) : 0
        // furniture standing against the window: the cloth hangs behind it where there's room, and stops above it where there isn't
        const hs = hangSide(q), face = add(q.c, q.w.out, hs.at), inward = hs.inward, near = q.band ? [] : items.filter((i) => i.h > 3 && i.kind !== 'art' && i.kind !== 'curtain' && dist(i, q.c) < q.o.w / 2 + 30 + Math.hypot(i.w, i.d) / 2).map((i) => ({ z: i.z, top: i.z + i.h, feet: footprint(i) }))
        const hang = (l: Pt[], half: number, z0: number, z1: number, mt: THREE.Material) => { for (const h of hangPast(l, half, z0, z1, face, inward, near)) full.add(prism(ribbon(h.line, half), h.z0, h.z1, mt)) }
        if (isCloth(c)) { for (const d of drapes(line, c.open)) hang(d, 0.5, foot, top - 2, m); hang(line, 1.4, top - 2, top, mat('#4b5058')) }
        else {
          const drop = (top - q.o.sill + 3) * Math.max(0.07, 1 - c.open), end = top - 4 - drop
          hang(line, 3, top - 4, top, m)
          if (c.style === 'blind') hang(line, 0.4, end, top - 4, m); else for (let z = top - 7; z > end; z -= 5) hang(line, 2.1, z, z + 0.6, m)
        }
      }
      const mid = (q.near + q.far) / 2, p = (s: number, v: number) => add(add(q.c, q.w.dir, s), q.w.out, v), hw = q.o.w / 2
      if (q.o.kind === 'window' || q.o.kind === 'sliding') {
        const frame = mat(hex(q.o.color, FRAME)), z0 = q.o.sill, z1 = z0 + q.o.h
        // in a curved wall the glass and its frame follow the curve
        const line = q.band?.inner.map((v, k) => ({ x: (v.x + q.band!.outer[k].x) / 2, y: (v.y + q.band!.outer[k].y) / 2 }))
        const strip = (half: number) => [...line!.map((v) => add(v, q.w.out, -half)), ...line!.map((v) => add(v, q.w.out, half)).reverse()]
        const pane = prism(line ? strip(0.6) : [p(-hw, mid - 0.6), p(hw, mid - 0.6), p(hw, mid + 0.6), p(-hw, mid + 0.6)], z0, z1, mat('#a9cbd6', true)); pane.castShadow = false; full.add(pane)
        if (line) {
          full.add(prism(strip(2.5), z0, z0 + 4, frame), prism(strip(2.5), z1 - 4, z1, frame))
          for (const v of [line[0], line[line.length >> 1], line[line.length - 1]]) full.add(prism([[-2, -2.5], [2, -2.5], [2, 2.5], [-2, 2.5]].map(([a, b]) => add(add(v, q.w.dir, a), q.w.out, b)), z0, z1, frame))
          continue
        }
        const bar = (a: number, b: number, z0: number, z1: number) => full.add(prism([p(a, mid - 2.5), p(b, mid - 2.5), p(b, mid + 2.5), p(a, mid + 2.5)], z0, z1, frame))
        bar(-hw, hw, z0, z0 + 4); bar(-hw, hw, z1 - 4, z1); bar(-hw, -hw + 4, z0, z1); bar(hw - 4, hw, z0, z1); bar(-2, 2, z0, z1)
      }
      for (const l of leaves(q)) { // doors stand open
        const d = { x: (l.open.x - l.hinge.x) / l.r, y: (l.open.y - l.hinge.y) / l.r }, n = { x: -d.y * 2, y: d.x * 2 }
        const leaf = prism([add(l.hinge, n, -1), add(l.open, n, -1), add(l.open, n), add(l.hinge, n)], 1, q.o.h, mat(hex(q.o.color, DOOR))); full.add(leaf)
        if (half) half.add(prism([add(l.hinge, n, -1), add(l.open, n, -1), add(l.open, n), add(l.hinge, n)], 1, Math.min(WAIST, q.o.h), mat(hex(q.o.color, DOOR))))
        // a handle on both sides, near the free edge
        const e = add(l.hinge, d, l.r - 7), steel = mat('#8a8f96'); for (const s of [-2.6, 1.6]) { const a = add(e, n, s), b = add(add(e, d, -11), n, s), v = { x: n.x * 0.5, y: n.y * 0.5 }; const lever = prism([add(a, v, -1), add(b, v, -1), add(b, v), add(a, v)], 101, 103.4, steel), plate = prism([add(add(a, d, 2), n, s < 0 ? 1.4 : -0.2), add(add(a, d, -2), n, s < 0 ? 1.4 : -0.2), add(add(a, d, -2), n, s < 0 ? 0 : 0.8), add(add(a, d, 2), n, s < 0 ? 0 : 0.8)], 95, 109, steel); full.add(lever, plate) }
      }
    }
    low.visible = false; root.add(full, low)
    if (half) { half.visible = false; root.add(half) }
    if (w.wall.low) { full.position.y = -drop * M; continue } // stands on the ground outside, and never hides
    // a wall inside the house that's beside stairs shows right up to the ceiling, unless it would hide them
    const away = by && inner ? { x: w.out.x * (dot(sub(w.a, by.i), w.out) < 0 ? -1 : 1), y: w.out.y * (dot(sub(w.a, by.i), w.out) < 0 ? -1 : 1) } : sides[1] && !sides[0] ? { x: -w.out.x, y: -w.out.y } : w.out
    walls.push({ of: w, half, solid, y, full, low, between: inner, mid: new THREE.Vector3((w.a.x + w.b.x) / 2 * M, y + 1, (w.a.y + w.b.y) / 2 * M), out: new THREE.Vector3(away.x, 0, away.y) })
  }
  // railings around the openings in this floor
  for (const { line: l, stairs: up, gap } of solid ? [] : railings(lower, geo, items)) {
    // made of the same things as the one on the stairs: thin posts, and a handrail in the colour of the stairs
    const post = mat(METAL), hand = mat(handrail(up.color)), rod = (a: Pt, az: number, b: Pt, bz: number, r: number, m: THREE.Material) => { const p = new THREE.Vector3(a.x * M, az * M, a.y * M), q = new THREE.Vector3(b.x * M, bz * M, b.y * M), o = new THREE.Mesh(new THREE.CylinderGeometry(r * M, r * M, p.distanceTo(q), 8), m); o.position.lerpVectors(p, q, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); o.castShadow = true; root.add(o) }
    l.forEach((b, k) => { if (!k) return; const a = l[k - 1], n = Math.max(1, Math.round(dist(a, b) / gap)), at = (j: number) => ({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n }); rod(a, 90, b, 90, 2.5, hand); for (let j = k > 1 ? 1 : 0; j <= n; j++) rod(at(j), 0, at(j), 90, 1, post) })
  }
  const pale = new Set(faint)
  for (const i of [...items, ...faint]) {
    const ghost = pale.has(i), struck = hit.has(i.id), g = thing(i, ghost, struck)
    if (i.wall && isStairs(i.kind)) for (const q of stairWallsAt(i)) {
      const m = mat(hex(geo.rooms.find((r) => inside(i, r.poly))?.paint, PLASTER)), full = slab(q, i.z, TOP, [m, m, m]), low = slab(q, i.z, i.z + 8, [cut, cut, cut]), half = solid ? undefined : slab(q, i.z, i.z + WAIST, [m, m, edge]), c = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 }, o = unit(sub({ x: (q[2].x + q[3].x) / 2, y: (q[2].y + q[3].y) / 2 }, c))
      low.visible = false; root.add(full, low); if (half) { half.visible = false; root.add(half) } walls.push({ half, solid, y, full, low, between: !solid, mid: new THREE.Vector3(c.x * M, y + 1, c.y * M), out: new THREE.Vector3(o.x, 0, o.y) })
    }
    if (ghost) g.traverse((m) => { m.castShadow = m.receiveShadow = false })
    const out = ground && !geo.rooms.some((r) => inside(i, r.poly)), sunk = out ? -([...patios].reverse().find((q) => inside(i, q.poly))?.top ?? -drop) * M : 0 // out in the garden, or up on a patio
    g.position.set(i.x * M, i.z * M - sunk + (i.h > 3 ? 0.002 : 0.001), i.y * M); g.rotation.y = (-i.rot * Math.PI) / 180
    if (!ghost) { g.userData.item = i.id; g.userData.lift = g.position.y - i.z * M }
    if (i.kind === 'art') { const near = nearestFace(i, geo), wall = near && near.d < i.d / 2 + 6 && walls.find((q) => q.of === near.w); if (wall) (wall.on ??= []).push(g) }
    root.add(g)
  }
  root.position.y = y
  return { root, walls }
}
/** The ground outside: thin layers just under the floor, each a little above the one before. */
export function garden(list: Yard[], drop: number) {
  const g = new THREE.Group()
  list.forEach((y, n) => {
    const o = outline(y), f = finishOf(y), down = -topOf(y, drop), top = (y.raised ? -0.8 : -3.2 + Math.min(1.6, n * 0.14)) - down, water = f.kind === 'water'
    const m = prism(o, -6 - drop, top, new THREE.MeshStandardMaterial({ map: floorTexture(f), roughness: materialOf(f).shine ?? 0.9 })); m.castShadow = !!y.raised; g.add(m)
    for (const s of stepsDown(y, drop)) g.add(prism(s.poly, -6 - drop, s.top, new THREE.MeshStandardMaterial({ map: floorTexture(f), roughness: 0.9 })))
    if (y.kerb) o.forEach((a, k) => { const b = o[(k + 1) % o.length], d = unit(sub(b, a)), v = { x: -d.y * 5, y: d.x * 5 }, a2 = add(a, d, -2), b2 = add(b, d, 2); if (Math.hypot(b.x - a.x, b.y - a.y) > 0.1) { const q = prism([add(a2, v), add(b2, v), add(b2, v, -1), add(a2, v, -1)], -6 - drop, (water ? 1 : -0.6) - down, mat(hex(y.kerb, '#8a8d8f'))); q.castShadow = false; g.add(q) } })
  })
  return g
}
export function dispose(o: THREE.Object3D) { o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); for (const x of [m.material].flat() as THREE.MeshStandardMaterial[]) if (![...mats.values()].includes(x)) { x.map?.dispose(); x.dispose() } } }) }
