import { useEffect, useRef, useState, useMemo } from 'react'
import { Focus, Maximize, X } from 'lucide-react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { FloorLook, Item, Pt, Storey, Yard } from '../model/types'
import { angleOf, norm360, dist, add, bounds, clamp, dot, gapOf, inside, rotate, solve, sub, toSegment, unit } from '../model/geometry'
import type { Geo, OpeningGeo, WallGeo } from '../model/geometry'
import { findIssues, footprint, leaves, magnet, nearestFace, perchHeight, worth } from '../model/fit'
import { canHang, drapes, hangPast, hangSide, FABRICS, isCloth, ribbon, track } from '../model/curtains'
import { isStairs, stairWallsAt } from '../model/stairs'
import { handrail, METAL, partsOf } from '../model/parts'
import { createPortal } from 'react-dom'
import { Shape } from './Drawing'
import { addItem, landingSet, cellOf, gridOf, paneAt, lastAt, layoutOf, panesOf, patchItems, saysNumber, showLayout, withGroup, useItems, useStore } from '../store'
import { LOOKS_2D } from './look'
import { finishOf, materialOf, pieceOf } from '../model/floors'
import type { Finish } from '../model/floors'
import { DOOR, FRAME, hex, PLASTER, wallColour } from '../model/paint'
import { railings } from '../model/guard'
import { footing, groundOf, stride } from '../model/walk'
import type { Ground } from '../model/walk'
import { fill, picOf } from '../model/pics'
import { fmt } from '../model/units'
import { cutOut } from '../model/spaces'
import { ghosts, issuesIn, seenPlan } from '../model/modes'
import { elevation, goTo, here, itemsOf, SLAB, stairHoles, stairwells, storeys } from '../model/storeys'
import { hasMouse, holdMouse } from './hold'
import { getImage } from '../services/images'
import { corners, dropOf, heart, outline, stepsDown, topOf } from '../model/yard'

/* 1 unit is a metre. The plan's x and y become x and z here. */
const M = 0.01
const mats = new Map<string, THREE.MeshStandardMaterial>()
const mat = (c: string, glass = false, alpha = 1) => {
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
function prism(poly: Pt[], z0: number, z1: number, m: THREE.Material, holes: Pt[][] = []) {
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

interface WallView { /** a wall inside the house, waist-high so you can see over it */ half?: THREE.Object3D; /** what hangs on it, and goes when it's opened up */ on?: THREE.Object3D[]; of?: WallGeo; solid: boolean; y: number; full: THREE.Object3D; low: THREE.Object3D; mid: THREE.Vector3; out: THREE.Vector3; between: boolean }
/** How high the walls inside are when you look in from above. */
const WAIST = 100
/** Whether there's a room on the near side of a wall, and on the far side, whichever way it was drawn. */
function roomsBeside(geo: Geo, w: WallGeo): [boolean, boolean] {
  const room = (v: number[]) => [0.2, 0.5, 0.8].filter((s) => v.some((d) => { const p = add(add(w.a, w.dir, w.len * s), w.out, d); return geo.rooms.some((r) => inside(p, r.poly)) })).length > 1
  return [room([-4, -18, -30]), room([4, 18, 30].map((d) => w.wall.t + d))]
}
/** One thing on its own, around its middle on the floor. */
function thing(i: Item, ghost = false, struck = false) {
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
function build(plan: Storey, geo: Geo, items: Item[], dark: boolean, solid: boolean, wells: Pt[][], y: number, outer: string | undefined, roof: boolean, above: boolean, faint: Item[] = [], hit: Set<string> = new Set(), drop = 0, patios: { poly: Pt[]; top: number }[] = [], ground = true, lower?: Storey) {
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
function garden(list: Yard[], drop: number) {
  const g = new THREE.Group()
  list.forEach((y, n) => {
    const o = outline(y), f = finishOf(y), down = -topOf(y, drop), top = (y.raised ? -0.8 : -3.2 + Math.min(1.6, n * 0.14)) - down, water = f.kind === 'water'
    const m = prism(o, -6 - drop, top, new THREE.MeshStandardMaterial({ map: floorTexture(f), roughness: materialOf(f).shine ?? 0.9 })); m.castShadow = !!y.raised; g.add(m)
    for (const s of stepsDown(y, drop)) g.add(prism(s.poly, -6 - drop, s.top, new THREE.MeshStandardMaterial({ map: floorTexture(f), roughness: 0.9 })))
    if (y.kerb) o.forEach((a, k) => { const b = o[(k + 1) % o.length], d = unit(sub(b, a)), v = { x: -d.y * 5, y: d.x * 5 }, a2 = add(a, d, -2), b2 = add(b, d, 2); if (Math.hypot(b.x - a.x, b.y - a.y) > 0.1) { const q = prism([add(a2, v), add(b2, v), add(b2, v, -1), add(a2, v, -1)], -6 - drop, (water ? 1 : -0.6) - down, mat(hex(y.kerb, '#8a8d8f'))); q.castShadow = false; g.add(q) } })
  })
  return g
}
function dispose(o: THREE.Object3D) { o.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); for (const x of [m.material].flat() as THREE.MeshStandardMaterial[]) if (![...mats.values()].includes(x)) { x.map?.dispose(); x.dispose() } } }) }

/** Puts you in the biggest room, in the free corner with the longest view. */
function stand(s: { eye: Eye; foot: number }, geo: Geo, items: Item[], y: number) {
  const { sel, walkAt, plan } = useStore.getState(), it = sel?.type === 'item' ? items.find((i) => i.id === sel.ids[0]) : null, zone = sel?.type === 'zone' ? plan.zones?.find((z) => z.id === sel.ids[0]) : null
  // where you pointed, or else the room you're busy with, or else the biggest one
  const spot = walkAt ?? (zone ? heart(zone.pts) : null), room = geo.rooms.find((r) => (spot ? inside(spot, r.poly) : sel?.type === 'room' ? r.key === sel.ids[0] : it ? inside(it, r.poly) : lastAt.at ? inside(lastAt.at, r.poly) : false)) ?? [...geo.rooms].sort((a, b) => b.area - a.area)[0]; s.foot = y
  if (spot) { useStore.setState({ walkAt: null }); const to = room && Math.hypot(room.label.x - spot.x, room.label.y - spot.y) > 60 ? room.label : { x: spot.x, y: spot.y - 100 }; s.eye = { x: spot.x * M, z: spot.y * M, yaw: Math.atan2(spot.x - to.x, spot.y - to.y), pitch: -0.1 }; return }
  if (!room) return
  const spots = room.poly.map((p) => add(p, sub(room.label, p), 0.22)).filter((p) => inside(p, room.poly) && !items.some((i) => i.h > 60 && Math.hypot(i.x - p.x, i.y - p.y) < Math.max(i.w, i.d) / 2 + 15))
  const p = spots.sort((a, b) => Math.hypot(b.x - room.label.x, b.y - room.label.y) - Math.hypot(a.x - room.label.x, a.y - room.label.y))[0] ?? room.label
  s.eye = { x: p.x * M, z: p.y * M, yaw: Math.atan2(p.x - room.label.x, p.y - room.label.y), pitch: -0.14 }
}
type Dot = 'left' | 'right' | 'back' | 'front' | 'top' | 'turn'
/** Something being dragged in 3D: by itself, or by the dot on one of its sides. */
interface Grab { lead: Item; start: Item[]; dot?: Dot; hung: boolean; axis: THREE.Vector3; at: THREE.Vector3; plane: THREE.Plane; u0: number; /** what it turns about */ mid: Pt; moved: boolean; /** the directions Shift keeps it to, and the one it's on */ ways: THREE.Vector3[]; way?: number }
const SIDES3: Record<Dot, [number, number, number]> = { left: [-1, 0, 0], right: [1, 0, 0], back: [0, 0, -1], front: [0, 0, 1], top: [0, 1, 0], turn: [0, 0, 0] }
const OUTLINE = new THREE.LineBasicMaterial({ color: '#f6c945', depthTest: false, transparent: true })
let dotMat: THREE.SpriteMaterial | null = null, turnMat: THREE.SpriteMaterial | null = null
/** A yellow dot, the same size however far away. */
function dotLook() {
  if (dotMat) return dotMat
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.beginPath(); x.arc(32, 32, 24, 0, 7); x.fillStyle = '#f6c945'; x.fill(); x.lineWidth = 7; x.strokeStyle = '#23262c'; x.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return (dotMat = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false }))
}
/** The handle that turns things: white, with an arrow going round. */
function turnLook() {
  if (turnMat) return turnMat
  const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d')!; x.beginPath(); x.arc(48, 48, 40, 0, 7); x.fillStyle = '#ffffff'; x.fill(); x.lineWidth = 6; x.strokeStyle = '#23262c'; x.stroke()
  x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.arc(48, 48, 19, -0.9, 3.9); x.stroke(); x.fillStyle = '#23262c'; x.beginPath(); x.moveTo(72, 20); x.lineTo(72, 45); x.lineTo(49, 36); x.fill()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return (turnMat = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false }))
}
/** How far along a line you're pointing. Null when you look straight down it. */
function slide(ray: THREE.Ray, p: THREE.Vector3, axis: THREE.Vector3): number | null {
  const w = p.clone().sub(ray.origin), b = axis.dot(ray.direction), n = 1 - b * b
  return n < 0.02 ? null : (b * ray.direction.dot(w) - axis.dot(w)) / n
}
/** The middle of what's chosen. */
const middleOf = (l: Item[]): Pt => { const p = l.length === 1 ? [l[0]] : l.flatMap((i) => footprint(i).flat()), xs = p.map((q) => q.x), ys = p.map((q) => q.y); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 } }
interface Eye { x: number; z: number; yaw: number; pitch: number }
export function View3D() {
  const { plan: whole, geo: full, prefs } = useStore(), items = useItems(), mode = prefs.mode, beside = useStore((q) => q.beside), shown = beside && whole.layouts.length > 1 ? panesOf(whole, beside).map((l) => l.id) : [whole.active]
  const plan = useMemo(() => seenPlan(mode, whole), [mode, whole]), geo = useMemo(() => (mode === 'build' ? solve(plan) : full), [mode, plan, full])
  /** looking at one thing from close by, with a wider view */
  const close = useRef(false)
  const drawn = useRef<{ plan: typeof plan; geo: Geo; items: Item[]; look: string } | null>(null), later = useRef(0), [redo, setRedo] = useState(0)
  const holder = useRef<HTMLDivElement>(null), [walk, setWalk] = useState(false), walking = useStore((q) => q.walking), apart = useStore((q) => q.apart), [failed, setFailed] = useState(false)
  const st = useRef<{ r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; orbit: OrbitControls; sun: THREE.DirectionalLight; panes: { root: THREE.Object3D; walls: WallView[] }[]; eye: Eye; walk: boolean; y: number; foot: number; ground: Ground[]; lawn: THREE.Mesh; at: string; follow: boolean; draw: () => void } | null>(null)
  // while walking. held: the mouse is hidden, stays in the window and looks around. free: it's yours again, for the buttons. loose: it can't be held here, so it looks around as it is
  const [mouse, setMouse] = useState<'held' | 'free' | 'loose'>('free'), mouseNow = useRef(mouse); mouseNow.current = mouse

  useEffect(() => {
    const el = holder.current!
    let r: THREE.WebGLRenderer
    try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }) } catch { setFailed(true); return }
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1
    el.appendChild(r.domElement); r.domElement.dataset.three = '1'
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.05, 200), orbit = new OrbitControls(cam, r.domElement)
    orbit.maxPolarAngle = Math.PI / 2 - 0.03; orbit.minDistance = 1; orbit.maxDistance = 60
    // a soft light over everything, one from each of three sides so walls that face different ways don't look the same, and one from below for ceilings. Those three are exactly level, so they don't glare on a shiny floor. Only the sun makes shadows
    scene.add(new THREE.HemisphereLight('#ffffff', '#e6ddcf', 1.45))
    for (const [x, y, z, bright, colour] of [[0, 0, 1, 0.95, '#fff3e2'], [-1, 0, 0, 0.5, '#fff3e2'], [1, 0, 0, 0.45, '#eef2ff'], [0, -1, 0, 1.3, '#ffffff']] as const) { const l = new THREE.DirectionalLight(colour, bright); l.position.set(x, y, z); scene.add(l) }
    const sun = new THREE.DirectionalLight('#fff4e0', 2.45); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2.5; scene.add(sun, sun.target)
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(90, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9b596', roughness: 1 })); lawn.position.y = -0.06; lawn.receiveShadow = true; lawn.visible = false; scene.add(lawn)
    // the shadows are only worked out again when something changed, not while you just look around
    r.shadowMap.autoUpdate = false
    let queued = 0, stale = true, shut = ''
    const paint = () => {
      queued = 0
      const s = st.current; if (!s) return
      if (s.walk) { cam.position.set(s.eye.x, s.foot * M + 1.6, s.eye.z); cam.rotation.set(s.eye.pitch, s.eye.yaw, 0, 'YXZ') }
      const now = useStore.getState(), eye = { x: cam.position.x / M, y: cam.position.z / M }, within = !s.walk && cam.position.y < s.y + now.plan.wallH * M && now.geo.rooms.some((r) => inside(eye, r.poly)), tall = now.prefs.tall || within
      // one picture for each layout, all from the same place
      const n = s.panes.length, { cols, rows } = gridOf(n), all = r.getSize(new THREE.Vector2()), w0 = all.x / cols, h0 = all.y / rows
      // with three there's a corner left over: plain, not whatever was there before
      if (n > 1) { r.setScissorTest(false); r.setViewport(0, 0, all.x, all.y); r.setClearColor(LOOKS_2D[useStore.getState().prefs.theme].bg); r.clear() }
      r.setScissorTest(n > 1)
      s.panes.forEach((p, i) => {
        s.panes.forEach((q) => { q.root.visible = q === p })
        for (const w of p.walls) {
          const facing = new THREE.Vector3().subVectors(cam.position, w.mid).dot(w.out) > 0
          const open = !s.walk && !w.solid && !w.between && !within && facing
          const half = !!w.half && !s.walk && !tall; w.full.visible = !open && !half; w.low.visible = open; if (w.half) w.half.visible = half; w.on?.forEach((o) => { o.visible = !open && !half })
        }
        const now = p.walls.map((w) => `${+w.full.visible}${+w.low.visible}`).join('')
        if (stale || n > 1 || now !== shut) r.shadowMap.needsUpdate = true
        shut = now
        for (const d of marks.current.dots) d.at.scale.setScalar(((d.side === 'turn' ? 48 : 32) * Math.tan((cam.fov * Math.PI) / 360)) / h0)
        const c = cellOf(n, i), x = c.col * w0, y = all.y - (c.row + 1) * h0
        r.setViewport(x, y, w0, h0); r.setScissor(x, y, w0, h0); r.render(scene, cam)
      })
      stale = false
    }
    const glide = () => { if (!queued) queued = requestAnimationFrame(paint) }, draw = () => { stale = true; glide() }
    st.current = { r, scene, cam, orbit, sun, panes: [], eye: { x: 0, z: 0, yaw: 0, pitch: -0.08 }, walk: false, y: 0, foot: 0, ground: [], lawn, at: '', follow: false, draw }
    orbit.addEventListener('change', glide)
    const beside3 = () => { const q = useStore.getState(); return q.view === '3d' && !st.current?.walk && q.prefs.library && (st.current?.panes.length ?? 1) < 2 && el.clientWidth > 700 ? 348 : 0 }
    const size = () => { const b = el.getBoundingClientRect(); if (!b.width) return; const { cols, rows } = gridOf(st.current?.panes.length ?? 1); r.setSize(b.width, b.height); cam.aspect = b.width / cols / (b.height / rows)
      // a narrow picture shows as much from side to side as the whole window did, from the same spot, so nothing you were looking at drops off
      const walk = st.current?.walk, half = Math.tan(((walk ? 68 : close.current ? 60 : 42) * Math.PI) / 360) * Math.max(1, b.width / b.height / cam.aspect)
      // the furniture list covers part of the view: the middle is what's left of it
      const L = beside3(); if (L) cam.setViewOffset(b.width, b.height, -L / 2, 0, b.width, b.height); else cam.clearViewOffset()
      cam.fov = Math.min(walk ? 96 : 120, (Math.atan(half) * 360) / Math.PI); cam.updateProjectionMatrix(); draw() }
    window.addEventListener('kamer:panes', size)
    const ro = new ResizeObserver(size); ro.observe(el); size()
    // stand back far enough to see everything
    const fit = () => {
      if (close.current) { close.current = false; size() }
      const now = useStore.getState(), b = bounds(now.geo, [...(now.beside ? panesOf(now.plan, now.beside).flatMap((l) => l.items) : layoutOf(now.plan).items), ...corners(now.plan.yard ?? [])]) ?? { x: 0, y: 0, w: 400, h: 400 }, y = st.current?.y ?? 0
      const c = new THREE.Vector3((b.x + b.w / 2) * M, y * 0.6 + 0.4, (b.y + b.h / 2) * M), far = (Math.max(b.w, b.h * 1.25, 300) * M + y * 0.9) * Math.max(1, (1.25 * el.clientHeight) / ((el.clientWidth || 1) - beside3()))
      cam.position.set(c.x + far * 0.35, c.y + far * 1.05, c.z + far * 1.05); orbit.target.copy(c); orbit.maxPolarAngle = Math.PI / 2 - 0.03; orbit.update(); draw()
    }
    fit()
    const zoom = (e: Event) => { if (!alone()) return; cam.position.sub(orbit.target).multiplyScalar(1 / (e as CustomEvent).detail).add(orbit.target); orbit.update(); draw() }
    const alone = () => useStore.getState().view === '3d', fit0 = () => { if (alone()) fit() }
    window.addEventListener('kamer:fit', fit0); window.addEventListener('kamer:fit3d', fit); window.addEventListener('kamer:zoom', zoom)

    // walking about: the mouse looks, arrows or WASD move
    const keys = new Set<string>(); let look: { x: number; y: number } | null = null, prev = 0, going = 0, edge = 0
    const tick = (t: number) => {
      const s = st.current; if (!s || !s.walk) { going = 0; edge = 0; look = null; return }
      const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t
      const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), a = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), q = (keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0)
      s.eye.yaw += (q * 1.6 - edge * 1.9) * dt
      const here0 = { x: s.eye.x / M, y: s.eye.z / M }, v = 170 * dt, to = stride(s.ground, here0, { x: (-Math.sin(s.eye.yaw) * f + Math.cos(s.eye.yaw) * a) * v, y: (-Math.cos(s.eye.yaw) * f - Math.sin(s.eye.yaw) * a) * v }, s.foot)
      s.eye.x = to.x * M; s.eye.z = to.y * M
      const under = footing(s.ground, to, s.foot), left = under - s.foot
      s.foot = Math.abs(left) < 0.4 ? under : s.foot + left * Math.min(1, dt * 11)
      // arrived on another floor: the tabs follow
      const on = s.ground.find((g) => Math.abs(g.y - s.foot) < 1); if (on && on.id !== s.at) { s.at = on.id; s.follow = true; useStore.getState().edit((p) => goTo(p, on.id), false) }
      if (!keys.size && !edge && s.foot === under) { glide(); going = 0; return }
      glide(); going = requestAnimationFrame(tick)
    }
    const kd = (e: KeyboardEvent) => { if (!st.current?.walk || (e.target as HTMLElement).closest?.('input, [role=dialog]') || e.metaKey || e.ctrlKey) return; const n = e.key.toLowerCase(); if (n === 'escape' && !useStore.getState().dialog && !document.querySelector('[role=menu]')) { e.preventDefault(); e.stopImmediatePropagation(); return useStore.setState({ walking: false }) }
      // the number of a layout goes straight to it
      const digit = !e.altKey && !e.shiftKey && /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (digit && useStore.getState().prefs.mode !== 'build') { e.preventDefault(); e.stopImmediatePropagation(); const s = useStore.getState(), l = s.plan.layouts[Number(digit) - 1]; showLayout(Number(digit) - 1); if (l && s.beside) s.set({ beside: null }); return }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(n)) { e.preventDefault(); e.stopImmediatePropagation(); keys.add(n); if (!going) { prev = 0; going = requestAnimationFrame(tick) } } }
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()), blur = () => { keys.clear(); edge = 0; look = null }
    // the view follows the mouse, no button needed, and keeps turning while the mouse rests near the left or right side. A finger still drags.
    const pd = (e: PointerEvent) => { if (st.current?.walk && e.pointerType === 'touch') { look = { x: e.clientX, y: e.clientY }; r.domElement.setPointerCapture(e.pointerId) } }
    const pm = (e: PointerEvent) => {
      const s = st.current; if (!s?.walk) { look = null; edge = 0; return }
      const touch = e.pointerType === 'touch'; if (!touch && mouseNow.current !== 'loose') { look = null; edge = 0; return }
      const by = touch ? 0.004 : -0.003
      if (look) { s.eye.yaw += (e.clientX - look.x) * by; s.eye.pitch = clamp(s.eye.pitch + (e.clientY - look.y) * by, -1.2, 1.2); glide() }
      if (touch) { if (look) look = { x: e.clientX, y: e.clientY }; return }
      look = { x: e.clientX, y: e.clientY }
      const b = r.domElement.getBoundingClientRect(), side = ((e.clientX - b.left) / b.width) * 2 - 1, deep = clamp((Math.abs(side) - 0.76) / 0.24, 0, 1)
      edge = Math.sign(side) * deep * deep
      if (edge && !going) { prev = 0; going = requestAnimationFrame(tick) }
    }
    const pu = (e: PointerEvent) => { if (e.pointerType === 'touch') look = null }, away = () => { look = null; edge = 0 }
    window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku); window.addEventListener('blur', blur)
    r.domElement.addEventListener('pointerdown', pd); r.domElement.addEventListener('pointermove', pm); r.domElement.addEventListener('pointerup', pu); r.domElement.addEventListener('pointerleave', away)
    return () => {
      cancelAnimationFrame(queued); cancelAnimationFrame(going); ro.disconnect(); orbit.dispose(); window.removeEventListener('kamer:panes', size)
      window.removeEventListener('kamer:fit', fit0); window.removeEventListener('kamer:fit3d', fit); window.removeEventListener('kamer:zoom', zoom); window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur)
      st.current?.panes.forEach((p) => dispose(p.root))
      mats.forEach((m) => m.dispose()); mats.clear(); r.dispose(); r.domElement.remove(); st.current = null
    }
  }, [])

  useEffect(() => {
    const s = st.current; if (!s) return
    const was = drawn.current; drawn.current = { plan, geo, items, look: `${prefs.theme} ${apart} ${walk} ${shown.join()} ${redo} ${mode}` }
    // only some furniture changed, as when you drag something: just that is made again, and the rest a moment later
    clearTimeout(later.current)
    if (was && was.look === drawn.current.look && was.geo === geo && !walk && shown.length === 1 && mode === 'all' && was.items.length === items.length && was.plan.others === plan.others && was.plan.yard === plan.yard && was.plan.zones === plan.zones && was.plan.trace === plan.trace && was.plan.wallH === plan.wallH && was.plan.outer === plan.outer) {
      const news = items.filter((i, n) => i !== was.items[n]), old = new Map<string, THREE.Object3D>(); s.panes[0].root.traverse((o) => { if (o.userData.item) old.set(o.userData.item, o) })
      if (news.length < 40 && items.every((i, n) => i.id === was.items[n].id) && news.every((i) => !isStairs(i.kind) && old.has(i.id))) {
        for (const i of news) { const o = old.get(i.id)!, g = thing(i); g.position.set(i.x * M, i.z * M + o.userData.lift, i.y * M); g.rotation.y = (-i.rot * Math.PI) / 180; Object.assign(g.userData, o.userData); g.visible = o.visible; o.parent!.add(g); o.removeFromParent(); dispose(o); for (const w of s.panes[0].walls) if (w.on?.includes(o)) w.on = w.on.map((x) => (x === o ? g : x)) }
        if (news.length) later.current = window.setTimeout(() => { if (grab.current) return; setRedo((n) => n + 1) }, 400)
        return s.draw()
      }
    }
    const many = s.panes.length; for (const p of s.panes) { s.scene.remove(p.root); dispose(p.root) }
    const me = here(plan), all = storeys(plan).filter((f) => walk || f.level <= me.level);     const drop = dropOf(plan), raised = (plan.yard ?? []).filter((q) => q.raised).map((q) => ({ poly: outline(q), top: topOf(q, drop) }))
    s.panes = shown.map((id) => { const root = new THREE.Group(), walls: WallView[] = []; all.forEach((f0, n) => {
      const now = f0.id === me.id, as = <T extends Storey>(q: T): T => (now ? { ...q, active: id } : q), f = as(f0), was0 = storeys(whole).find((q) => q.id === f.id), full = was0 && as(was0), pale = full && (now || walk) ? ghosts(mode, prefs.ghosts, itemsOf(full)) : []
      const l = [...itemsOf(f), ...pale], hit = new Set(pale.length ? worth(issuesIn(mode, findIssues(l, now ? geo : solve(f), stairwells(all[n - 1])), l), l, prefs.warn).flatMap((q) => [q.id, q.other ?? '']) : [])
      const y = (elevation(plan, f.level) + (apart && !walk ? n * 260 : 0)) * M
      const made = build(f, now ? geo : solve(f), itemsOf(f), prefs.theme === 'dark', !now && !apart, stairHoles(all[n - 1]), y, plan.outer, walk, n < all.length - 1, pale, hit, f.level ? 0 : drop, raised, !f.level, all[n - 1])
      if (f.trace?.in3d) {
        const t = f.trace, m = new THREE.MeshBasicMaterial({ transparent: true, opacity: Math.max(0.35, t.op), depthWrite: false }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(t.w * M, t.h * M).rotateX(-Math.PI / 2), m)
        sheet.position.set(t.x * M, 0.004, t.y * M); sheet.rotation.y = (-t.rot * Math.PI) / 180; sheet.visible = false; made.root.add(sheet)
        void getImage(t.img).then((u) => u && new THREE.TextureLoader().load(u, (x) => { x.colorSpace = THREE.SRGBColorSpace; m.map = x; m.needsUpdate = true; sheet.visible = true; st.current?.draw() }))
      }
      // the sun comes in as if there was nothing above the floor you're on, so upstairs doesn't throw its shadows down here
      if (f.level > me.level) made.root.traverse((o) => { o.castShadow = false })
      root.add(made.root); walls.push(...made.walls)
      if (now) {
        const was = s.y, spread = spreadNow.current !== apart; s.y = y; spreadNow.current = apart
        // another floor: the view goes up or down with you, and stays as close as it was
        if (spread && was !== y && !s.walk) window.dispatchEvent(new Event('kamer:fit3d'))
        else if (!spread && was !== y && !s.walk) { s.cam.position.y += y - was; s.orbit.target.y += y - was; s.orbit.update() }
      }
    })
    root.add(garden(plan.yard ?? [], drop)); s.scene.add(root); return { root, walls } })
    if (many !== s.panes.length) { window.dispatchEvent(new Event('kamer:panes')); if (!walk && !many) window.dispatchEvent(new Event('kamer:fit3d')) }
    s.scene.background = new THREE.Color(walk ? '#cfe0ea' : LOOKS_2D[prefs.theme].bg); s.lawn.visible = walk; s.lawn.position.y = -0.06 - drop * M
    s.ground = walk ? groundOf(plan) : []
    if (walk && (s.at !== me.id || useStore.getState().walkAt)) stand(s, geo, items, elevation(plan, me.level))
    s.at = me.id; s.follow = false
    // inside, the shadows are for the house alone: a big garden would leave them coarse
    const b = bounds(geo, walk ? items : [...items, ...corners(plan.yard ?? [])]) ?? { x: 0, y: 0, w: 400, h: 400 }, cx = (b.x + b.w / 2) * M, cz = (b.y + b.h / 2) * M, R = (Math.max(b.w, b.h) * M) / 1.6 + 1
    s.sun.position.set(cx - R * 0.7, R * 2.2, cz + R * 0.5); s.sun.target.position.set(cx, 0, cz)
    Object.assign(s.sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 5 }); s.sun.shadow.camera.updateProjectionMatrix()
    s.draw()
  }, [plan, geo, items, prefs.theme, prefs.ghosts, apart, walk, shown.join(), redo])

  useEffect(() => { st.current?.draw() }, [prefs.tall])
  useEffect(() => { window.dispatchEvent(new Event('kamer:panes')) }, [prefs.library, walk, shown.length])
  const split = useStore((q) => q.split && q.view === '2d'), sel = useStore((q) => q.sel), can = !walk && shown.length === 1, picked = can && sel?.type === 'item' ? items.filter((i) => sel.ids.includes(i.id)) : [], one = picked.length === 1 ? picked[0] : undefined
  // next to the plan: a picture you choose is looked at straight on, from inside the room
  const art = split && one?.kind === 'art' ? one : undefined
  const spreadNow = useRef<boolean | null>(null), lastDrag = useRef<{ clientX: number; clientY: number } | null>(null), rail = useRef<THREE.Line | null>(null)
  const grab = useRef<Grab | null>(null), press = useRef<{ x: number; y: number; id: string | null; add: boolean } | null>(null), seen = useRef<{ id: string; x: number; y: number; rot: number } | null>(null)
  const faceArt = (i: Item) => {
    const s = st.current; if (!s) return
    const n = rotate({ x: 0, y: 1 }, i.rot), room = geo.rooms.find((r) => inside(add(i, n, 20), r.poly)); let far = 90
    while (far < Math.max(260, i.w * 1.6) && (!room || inside(add(i, n, far + 35), room.poly))) far += 10
    close.current = true; window.dispatchEvent(new Event('kamer:panes')); const p = add(i, n, far), mid = s.y + (i.z + i.h / 2) * M
    s.orbit.maxPolarAngle = Math.PI * 0.6; s.orbit.target.set(i.x * M, Math.min(mid, s.y + 1.35), i.y * M); s.cam.position.set(p.x * M, s.y + 1.55, p.y * M); s.orbit.update(); s.draw()
  }
  useEffect(() => {
    const s = st.current, was = seen.current; if (!s) return
    seen.current = art ? { id: art.id, x: art.x, y: art.y, rot: art.rot } : null
    if (!art || grab.current) return
    if (was && was.id === art.id && was.rot === art.rot) { const by = new THREE.Vector3((art.x - was.x) * M, 0, (art.y - was.y) * M); if (by.lengthSq()) { s.cam.position.add(by); s.orbit.target.add(by); s.orbit.update(); s.draw() } return }
    faceArt(art)
  }, [art?.id, art?.rot, art?.x, art?.y])
  // what's chosen has a box round it, with a dot on each side to pull
  const marks = useRef<{ box: THREE.Group; dots: { side: Dot; at: THREE.Sprite }[] }>({ box: new THREE.Group(), dots: [] })
  useEffect(() => {
    const s = st.current, m = marks.current; if (!s) return
    m.box.traverse((o) => { if (o instanceof THREE.LineSegments) o.geometry.dispose() }); m.box.clear(); m.dots = []; s.scene.add(m.box)
    const at = new Map<string, THREE.Object3D>(); if (picked.length) s.panes[0]?.root.traverse((o) => { if (o.userData.item) at.set(o.userData.item, o) })
    for (const i of picked) {
      const o = at.get(i.id); if (!o) continue
      const g = new THREE.Group(), box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(i.w * M, i.h * M, i.d * M)), OUTLINE); o.updateWorldMatrix(true, false); o.matrixWorld.decompose(g.position, g.quaternion, g.scale); box.position.y = (i.h / 2) * M; box.renderOrder = 9; g.add(box)
      if (i === one && !i.locked) for (const side of ['left', 'right', 'back', 'front', 'top'] as const) {
        if ((side === 'top' && i.h <= 3) || (i.kind === 'art' && (side === 'back' || side === 'front'))) continue
        const d = new THREE.Sprite(dotLook()), v = SIDES3[side]; d.position.set(v[0] * i.w * M / 2, ((side === 'top' ? 1 : 0.5) * i.h) * M, v[2] * i.d * M / 2); d.renderOrder = 10; g.add(d); m.dots.push({ side, at: d })
      }
      m.box.add(g)
    }
    // the handle to turn it, on the floor in front
    const free = picked.filter((i) => !i.locked), o = free[0] && at.get(free[0].id)
    if (o && !free.some((i) => hangs(i))) {
      const c = middleOf(free), n = rotate({ x: 0, y: 1 }, free[0].rot), r = Math.max(...free.flatMap((i) => footprint(i).flat()).map((p) => dot(sub(p, c), n))) + 26, d = new THREE.Sprite(turnLook()), y = new THREE.Vector3(); o.getWorldPosition(y)
      d.position.set((c.x + n.x * r) * M, y.y + 0.02, (c.y + n.y * r) * M); d.renderOrder = 11; m.box.add(d); m.dots.push({ side: 'turn', at: d })
    }
    s.draw()
  })
  /** Brings what's chosen into the middle, from its front and a little above. A picture is looked at straight on. */
  const lookAt = (l: Item[]) => {
    const s = st.current; if (!s || s.walk || !l.length) return
    if (l.length === 1 && l[0].kind === 'art') return faceArt(l[0])
    const c = middleOf(l), n = rotate({ x: 0, y: 1 }, l[0].rot + 24), top = Math.max(...l.map((i) => i.z + i.h)), low = Math.min(...l.map((i) => i.z)), wide = Math.max(top - low, 60, ...l.flatMap((i) => footprint(i).flat()).map((p) => dist(p, c) * 2)), far = clamp((wide * 1.9) / Math.min(1, s.cam.aspect), 240, 1800)
    if (close.current) { close.current = false; window.dispatchEvent(new Event('kamer:panes')) }
    s.orbit.maxPolarAngle = Math.PI / 2 - 0.03; s.orbit.target.set(c.x * M, s.y + ((top + low) / 2) * M, c.y * M); s.cam.position.set((c.x + n.x * far * 0.8) * M, s.y + ((top + low) / 2 + far * 0.6) * M, (c.y + n.y * far * 0.8) * M); s.orbit.update(); s.draw()
  }
  const focus = useRef(() => {}); focus.current = () => lookAt(picked)
  useEffect(() => { const go = () => focus.current(); window.addEventListener('kamer:focus', go); return () => window.removeEventListener('kamer:focus', go) }, [])
  /** The line from your eye through the mouse. */
  const aim = (e: { clientX: number; clientY: number }) => { const s = st.current!, b = holder.current!.getBoundingClientRect(), ray = new THREE.Raycaster(); s.cam.updateMatrixWorld(); ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), s.cam); return ray }
  /** What's under the mouse in 3D. */
  const under = (e: { clientX: number; clientY: number }) => {
    const s = st.current!, b = holder.current!.getBoundingClientRect(), v = new THREE.Vector3()
    const dot = marks.current.dots.map((d) => { d.at.getWorldPosition(v).project(s.cam); return { side: d.side, far: Math.hypot(((v.x + 1) / 2) * b.width + b.left - e.clientX, ((1 - v.y) / 2) * b.height + b.top - e.clientY) } }).filter((d) => d.far < (d.side === 'turn' ? 15 : 11)).sort((a, c) => a.far - c.far)[0]
    const up = (o: THREE.Object3D | null, f: (o: THREE.Object3D) => boolean): THREE.Object3D | null => { for (; o; o = o.parent) if (f(o)) return o; return null }
    const hit = aim(e).intersectObjects(s.panes.map((p) => p.root), true).find((h) => !up(h.object, (o) => !o.visible)), id = hit && (up(hit.object, (o) => !!o.userData.item)?.userData.item as string | undefined)
    return { dot: dot?.side, at: hit?.point, item: id ? items.find((i) => i.id === id) : undefined }
  }
  /** Hangs on a wall, so it's moved over that wall and not over the floor. */
  const hangs = (i: Item) => { if (i.kind !== 'art' && i.z < 20) return false; const near = nearestFace(i, geo); return !!near && near.d < i.d / 2 + 6 && (i.kind === 'art' || perchHeight(i, items, true) === null) }
  /* Furniture on its way in from the list */
  const carry = useStore((q) => q.carry), alone = !split, [client, setClient] = useState<{ x: number; y: number; over: boolean } | null>(null), ghost = useRef(new THREE.Group()), last = useRef<{ clientX: number; clientY: number } | null>(null)
  /** Where on the plan you're pointing. Things that hang or stand on something go by what you see there, the rest by the floor. */
  const spot = (e: { clientX: number; clientY: number }): Pt | null => {
    const s = st.current, c = useStore.getState().carry; if (!s || s.walk || s.panes.length > 1 || !c || !holder.current?.contains(document.elementFromPoint(e.clientX, e.clientY))) return null
    const at = ((c.preset.z ?? 0) > 20 && under(e).at) || aim(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -s.y), new THREE.Vector3())
    return at && at.distanceTo(s.cam.position) < 80 ? { x: at.x / M, y: at.z / M } : null
  }
  const preview = () => {
    const s = st.current, g = ghost.current, c = useStore.getState().carry; if (!s) return
    const had = g.children.length; dispose(g); g.clear(); s.scene.add(g)
    const p = c?.live && last.current ? spot(last.current) : null
    if (p) for (const i of landingSet(c!.preset, p, c!.turn)) { const o = thing(i); o.position.set(i.x * M, s.y + i.z * M + 0.003, i.y * M); o.rotation.y = (-i.rot * Math.PI) / 180; g.add(o) }
    if (had || p) s.draw()
    return !!p
  }
  useEffect(() => { const over = !!preview(); setClient((q) => (q ? { ...q, over } : q)) }, [carry])
  useEffect(() => {
    const only = () => useStore.getState().view === '3d', set = useStore.getState().set
    const mv = (e: PointerEvent) => {
      const c = useStore.getState().carry; if (!c) return
      if (only() && !c.held && e.pointerType === 'mouse' && !e.buttons) return set({ carry: { ...c, live: true, held: true } })
      last.current = e; const live = c.live || Math.hypot(e.clientX - c.sx, e.clientY - c.sy) > 6; if (only() && live !== c.live) set({ carry: { ...c, live } })
      if (live) { const over = !!preview(); if (only()) setClient({ x: e.clientX, y: e.clientY, over }) }
    }
    const end = (e: PointerEvent) => {
      const c = useStore.getState().carry; if (!c || c.held) return
      const p = e.type === 'pointercancel' ? null : spot(e), near = !p && Math.hypot(e.clientX - c.sx, e.clientY - c.sy) < 40
      if (p && c.live) { set({ carry: null }); return addItem(c.preset, p, c.turn) }
      if (!only()) return // next to the plan, the plan sees to the rest
      if (near && (e.type !== 'pointercancel' || e.pointerType === 'mouse')) { last.current = e; setClient({ x: e.clientX, y: e.clientY, over: false }); return set({ carry: { ...c, live: true, held: true } }) }
      set({ carry: null })
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end, true); window.addEventListener('pointercancel', end, true)
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end, true); window.removeEventListener('pointercancel', end, true) }
  }, [])
  const down = (e: React.PointerEvent) => {
    if (carry?.held && can && !e.button) { const p = spot(e); e.stopPropagation(); e.preventDefault(); press.current = null; if (p) { addItem(carry.preset, p, carry.turn); useStore.getState().set({ carry: e.shiftKey ? carry : null }) } return }
    press.current = null; if (!can || e.button || !st.current || (e.target as Element).tagName !== 'CANVAS') return
    const { dot, at, item } = under(e), mine = item && picked.includes(item); press.current = { x: e.clientX, y: e.clientY, id: item?.id ?? null, add: e.shiftKey || e.metaKey || e.ctrlKey }
    if (!dot && !mine) return // the view turns, and a click without moving chooses
    const start = picked.filter((i) => !i.locked), lead = dot === 'turn' ? start[0] : dot ? one! : item!; if ((e.metaKey || e.ctrlKey) && !dot || !start.length || lead.locked) return
    e.stopPropagation(); e.preventDefault(); holder.current!.setPointerCapture(e.pointerId)
    const n = rotate({ x: 0, y: 1 }, lead.rot), hung = start.length === 1 && hangs(lead), v = dot && SIDES3[dot], a = v && rotate({ x: v[0], y: v[2] }, lead.rot), axis = v ? new THREE.Vector3(a!.x, v[1], a!.y) : new THREE.Vector3(), from = at?.clone() ?? new THREE.Vector3()
    if (dot) marks.current.dots.find((d) => d.side === dot)!.at.getWorldPosition(from)
    grab.current = { lead, start, dot, hung, axis, at: from, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(hung ? new THREE.Vector3(n.x, 0, n.y) : new THREE.Vector3(0, 1, 0), from), u0: 0, mid: middleOf(start), moved: false, ways: [new THREE.Vector3(n.y, 0, -n.x), new THREE.Vector3(0, 1, 0), ...(hung ? [] : [new THREE.Vector3(n.x, 0, n.y)])] }
    if (dot === 'turn') grab.current.u0 = angleOf(sub({ x: from.x / M, y: from.z / M }, grab.current.mid))
    else if (dot) grab.current.u0 = slide(aim(e).ray, from, axis) ?? 0
    useStore.setState({ tool: 'select' })
  }
  const drag = (e: React.PointerEvent) => {
    if (!can || !st.current) return
    if (carry) return
    const g = grab.current, el = holder.current!; if (!g) { if (!e.buttons) { const u = under(e); el.style.cursor = u.dot || (u.item && picked.includes(u.item)) ? 'grab' : u.item ? 'pointer' : '' } return }
    e.stopPropagation(); lastDrag.current = { clientX: e.clientX, clientY: e.clientY }; pull(e) }
  /** Which of the three directions the mouse is going in, as it looks on the screen. It takes a clear turn to change over. */
  const wayOf = (g: Grab, e: { clientX: number; clientY: number }) => {
    const s = st.current!, b = holder.current!.getBoundingClientRect(), on = (p: THREE.Vector3) => { const v = p.clone().project(s.cam); return { x: ((v.x + 1) / 2) * b.width, y: ((1 - v.y) / 2) * b.height } }, o = on(g.at), m = { x: e.clientX - press.current!.x, y: e.clientY - press.current!.y }, far = Math.hypot(m.x, m.y)
    const d = g.ways.map((w) => { const q = on(g.at.clone().addScaledVector(w, 0.2)); return { x: q.x - o.x, y: q.y - o.y } }), long = Math.max(...d.map((q) => Math.hypot(q.x, q.y)))
    const fits = d.map((q) => { const l = Math.hypot(q.x, q.y); return l < long * 0.12 ? -1 : Math.abs(q.x * m.x + q.y * m.y) / (l * (far || 1)) }), best = fits.indexOf(Math.max(...fits))
    return g.way === undefined || (far > 24 && fits[best] > fits[g.way] + 0.05) ? best : g.way
  }
  /** A line through what's being moved, along the way it's kept to. */
  const showRail = (g?: Grab) => {
    const s = st.current, had = rail.current; if (had) { had.removeFromParent(); had.geometry.dispose(); rail.current = null }
    if (s && g?.way !== undefined) { const w = g.ways[g.way], c = new THREE.Vector3(g.mid.x * M, s.y + (g.lead.z + g.lead.h / 2) * M, g.mid.y * M); rail.current = new THREE.Line(new THREE.BufferGeometry().setFromPoints([c.clone().addScaledVector(w, -40), c.clone().addScaledVector(w, 40)]), OUTLINE); rail.current.renderOrder = 9; s.scene.add(rail.current) }
    if (had || rail.current) s?.draw()
  }
  /** Carries on with what's being dragged. Also when Shift goes down or up without the mouse moving. */
  const pull = (e: { clientX: number; clientY: number; shiftKey: boolean }) => {
    const g = grab.current, el = holder.current!; if (!g || !press.current) return
    if (!g.moved && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) < 4) return
    el.style.cursor = 'grabbing'; const ray = aim(e).ray, i = g.lead, change = (l: Map<string, Partial<Item>>) => { patchItems([...l.keys()], (q) => l.get(q.id)!, !g.moved); g.moved = true }
    if (g.dot === 'turn') {
      const to = ray.intersectPlane(g.plane, new THREE.Vector3()); if (!to) return
      // settles on square when it's close; Shift goes in steps of 15°
      const r = i.rot + angleOf(sub({ x: to.x / M, y: to.z / M }, g.mid)) - g.u0, square = Math.round(r / 90) * 90, by = (e.shiftKey ? Math.round(r / 15) * 15 : prefs.magnet && Math.abs(r - square) < 4 ? square : Math.round(r)) - i.rot
      return change(new Map(g.start.map((q) => { const p = add(g.mid, rotate(sub(q, g.mid), by)); return [q.id, { x: p.x, y: p.y, rot: Math.round(norm360(q.rot + by) * 10) / 10 }] })))
    }
    if (g.dot) {
      const u = slide(ray, g.at, g.axis); if (u === null) return
      const key = g.dot === 'top' ? 'h' : g.dot === 'left' || g.dot === 'right' ? 'w' : 'd', to = clamp(Math.round(i[key] + (u - g.u0) / M), 2, key === 'h' ? 600 : 2000), f = to / i[key]
      const size = e.shiftKey ? { w: Math.round(i.w * f * 10) / 10, d: Math.round(i.d * f * 10) / 10, h: Math.min(600, Math.round(i.h * f * 10) / 10) } : { [key]: to }
      const by = key === 'h' ? 0 : (to - i[key]) / 2 // the opposite side stays where it is
      return change(new Map([[i.id, { ...size, x: i.x + g.axis.x * by, y: i.y + g.axis.z * by }]]))
    }
    const kept = e.shiftKey ? wayOf(g, e) : undefined; if (kept !== g.way) { g.way = kept; showRail(g) }
    let by: THREE.Vector3
    if (g.way !== undefined) { const u = slide(ray, g.at, g.ways[g.way]); if (u === null) return; by = g.ways[g.way].clone().multiplyScalar(Math.round(u / M)) }
    else { const to = ray.intersectPlane(g.plane, new THREE.Vector3()); if (!to) return; by = to.sub(g.at).multiplyScalar(1 / M) }
    if (by.length() > 3000) return
    if (g.way === 1 && !g.hung) {
      // straight up or down, from the floor to the ceiling, and it settles on what's below it
      const rest = perchHeight(i, items.filter((q) => !g.start.some((s) => s.id === q.id)), true) ?? 0, low = Math.min(...g.start.map((q) => q.z)), top = Math.max(...g.start.map((q) => q.z + q.h))
      let up = clamp(by.y, -low, Math.max(0, plan.wallH - top)); if (prefs.magnet && Math.abs(i.z + up - rest) < 5) up = rest - i.z
      return change(new Map(g.start.map((q) => [q.id, { x: q.x, y: q.y, z: Math.round((q.z + up) * 10) / 10 }])))
    }
    if (g.hung) {
      const t = rotate({ x: 1, y: 0 }, i.rot), side = Math.round(by.x * t.x + by.z * t.y), next = add(i, t, side), near = nearestFace({ ...i, ...next }, geo)
      return change(new Map([[i.id, { z: Math.round(clamp(i.z + by.y, 0, Math.max(0, plan.wallH - i.h))), ...(near && near.d < i.d / 2 + 6 ? next : {}) }]]))
    }
    const others = items.filter((q) => !g.start.some((s) => s.id === q.id)); let at: Pt = g.way !== undefined ? { x: i.x + by.x, y: i.y + by.z } : { x: Math.round(i.x + by.x), y: Math.round(i.y + by.z) }
    if (prefs.magnet && !e.shiftKey) { const m = magnet({ ...i, ...at }, geo, others, 9); if (m.lines.length) at = m }
    // kept to a line it still comes up against a wall, as far as that's along the line
    if (prefs.magnet && g.way !== undefined) { const w = { x: g.ways[g.way].x, y: g.ways[g.way].z }, m = magnet({ ...i, ...at }, geo, others, 9); if (m.lines.length) at = add(i, w, dot(sub(m, i), w)) }
    const dx = at.x - i.x, dy = at.y - i.y
    change(new Map(g.start.map((q) => { const n = { ...q, x: q.x + dx, y: q.y + dy }, stood = perchHeight(q, others, true), on = q.z > 0.5 && stood !== null && Math.abs(stood - q.z) < 1; return [q.id, { x: n.x, y: n.y, z: perchHeight(n, others, on) ?? (on ? 0 : q.z) }] })))
  }
  const again = useRef(pull); again.current = pull
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Shift' && !e.repeat && grab.current?.moved && lastDrag.current) again.current({ ...lastDrag.current, shiftKey: e.type === 'keydown' }) }
    window.addEventListener('keydown', key); window.addEventListener('keyup', key)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', key) }
  }, [])
  const drop = (e: React.PointerEvent) => {
    const g = grab.current, p = press.current; grab.current = null; press.current = null; showRail(); if (holder.current) holder.current.style.cursor = ''
    if (g?.moved) { clearTimeout(later.current); later.current = window.setTimeout(() => setRedo((n) => n + 1), 60); return }
    if (!p || (g && (g.dot || !p.add)) || !can || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) return
    const was = sel?.type === 'item' ? sel.ids : [], all = p.id ? withGroup([p.id], items) : []
    const ids = p.add ? (p.id && was.includes(p.id) ? was.filter((x) => !all.includes(x)) : [...was, ...all]) : all
    useStore.getState().set({ sel: ids.length ? { type: 'item', ids } : null, tool: 'select' })
  }
  const go = (on: boolean) => {
    const s = st.current; if (!s) return
    s.walk = on; s.orbit.enabled = !on; window.dispatchEvent(new Event('kamer:panes'))
    if (on) s.at = ''
    else window.dispatchEvent(new Event('kamer:fit3d'))
    s.draw(); setWalk(on); useStore.setState({ walking: on })
  }
  /** Holds the mouse, or lets go of it. */
  const letGo = useRef<(() => void) | null>(null), turn = useRef(0)
  const free = (to: 'free' | 'loose' = 'free') => { turn.current++; letGo.current?.(); letGo.current = null; setMouse(to) }
  const take = async () => {
    if (letGo.current || !hasMouse() || !st.current) return
    const mine = ++turn.current
    const stop = await holdMouse(st.current.r.domElement, (dx, dy) => { const s = st.current; if (!s?.walk) return; s.eye.yaw -= dx * 0.003; s.eye.pitch = clamp(s.eye.pitch - dy * 0.003, -1.2, 1.2); s.draw() }, (why) => { free(why === 'fail' ? 'loose' : 'free'); if (why === 'esc') useStore.setState({ walking: false }) })
    if (mine !== turn.current) return stop?.()
    letGo.current = stop; setMouse(stop ? 'held' : 'loose')
  }
  useEffect(() => { if (!walk) return; void take(); return () => free() }, [walk])
  useEffect(() => { useStore.setState({ held: walk && mouse === 'held' }); return () => useStore.setState({ held: false }) }, [walk, mouse])
  // a click gives the mouse back, and so does anything that opens on top
  const busy = useStore((q) => !!q.dialog || q.tour !== null || q.calc)
  useEffect(() => { if (busy && letGo.current) free() }, [busy])
  useEffect(() => { if (mouse !== 'held') return; const click = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); free() }; window.addEventListener('click', click, true); return () => window.removeEventListener('click', click, true) }, [mouse])
  // how to get around: there for a moment, then out of the way
  const [tip, setTip] = useState(true)
  useEffect(() => { setTip(true); const t = setTimeout(() => setTip(false), 7000); return () => clearTimeout(t) }, [walk])
  // pointed out on the plan: straight in
  useEffect(() => { if (useStore.getState().walkAt) go(true); return () => useStore.setState({ walking: false }) }, [])
  useEffect(() => { if (walking !== walk) go(walking) }, [walking])
  /** From above, a double-click on a floor puts you down there. */
  const land = (e: React.MouseEvent) => {
    const s = st.current; if (!s || walk || (can && under(e).item)) return
    const b0 = holder.current!.getBoundingClientRect(), { cols, rows } = gridOf(s.panes.length), b = { width: b0.width / cols, height: b0.height / rows, left: b0.left, top: b0.top }; const on = paneAt(s.panes.length, (e.clientX - b0.left) / b0.width, (e.clientY - b0.top) / b0.height); if (on < 0) return; const spot3 = cellOf(s.panes.length, on); b.left += spot3.col * b.width; b.top += spot3.row * b.height
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), s.cam)
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -s.y), new THREE.Vector3()), p = at && { x: at.x / M, y: at.z / M }
    if (p && geo.rooms.some((r) => inside(p, r.poly))) { if (split) return useStore.setState({ walkAt: p, view: '3d' }); useStore.setState({ walkAt: p }); go(true) }
  }
  const centre = !split && !walk && prefs.library && shown.length === 1 ? 'calc(50% + 174px)' : '50%'
  return (
    <div className="absolute inset-0">
      <div ref={holder} onPointerDownCapture={down} onPointerMoveCapture={drag} onPointerUpCapture={drop} onPointerCancelCapture={drop} onClick={() => { if (walk) void take() }} onContextMenu={(e) => { if (carry) { e.preventDefault(); useStore.getState().set({ carry: null }) } }} onDoubleClick={land} className="h-full w-full [&>canvas]:block" />
      {failed && <p className="absolute inset-0 grid place-items-center text-muted">This computer can’t show 3D here. The plan still works.</p>}
      {walk && mouse === 'held' && <div data-held className="fixed inset-0 z-[60] cursor-none" />}
      {!failed && can && picked.length > 0 && <button className={`glass icon absolute !h-10 !w-10 ${split ? 'bottom-4 right-16' : 'bottom-[68px] right-4'}`} title="Look at what’s chosen (Z)" aria-label="Look at what’s chosen" onClick={() => lookAt(picked)}><Focus size={16} /></button>}
      {!failed && split && <button className="glass icon absolute bottom-4 right-4 !h-10 !w-10" title="See everything in 3D" aria-label="See everything in 3D" onClick={() => window.dispatchEvent(new Event('kamer:fit3d'))}><Maximize size={15} /></button>}
      {alone && carry?.live && client && !client.over && createPortal(<svg data-held className="pointer-events-none fixed z-[60]" style={{ left: client.x, top: client.y, transform: 'translate(-50%, -50%)', opacity: 0.85 }} width={Math.min(130, carry.preset.w * 0.5)} height={Math.min(130, carry.preset.d * 0.5)} viewBox={`${-carry.preset.w / 2} ${-carry.preset.d / 2} ${carry.preset.w} ${carry.preset.d}`}><Shape i={{ ...carry.preset, ...carry.preset.opt }} /></svg>, document.body)}
      {alone && carry?.held && <p className="pointer-events-none absolute top-[76px] z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-4 py-2 font-medium text-panel" style={{ left: centre }}>Click to put it down. Q and E turn it, Esc lets go.</p>}
      {!failed && one && !carry && <p data-hung style={{ left: centre }} className="pointer-events-none absolute top-[76px] max-w-[94%] -translate-x-1/2 truncate rounded-full bg-panel/85 px-3 py-1 text-[12px] text-soft"><b className="text-ink">{hangs(one) ? `${fmt(one.z, prefs.unit)} off the floor` : `${fmt(one.w, prefs.unit, false)} × ${fmt(one.d, prefs.unit, false)} × ${fmt(one.h, prefs.unit)}`}</b>. {one.locked ? 'It’s locked.' : hangs(one) ? 'Drag to move it, pull a dot to resize.' : 'Drag to move it, with Shift to keep it in a line. Pull a dot to resize, or turn it by the arrow.'}</p>}
      {!failed && !walk && !split && tip && !one && !carry && <p style={{ left: centre }} className="pointer-events-none absolute top-[76px] -translate-x-1/2 whitespace-nowrap rounded-full bg-panel/85 px-3 py-1 text-[12px] text-soft">Drag to turn, scroll to zoom. Click furniture to change it, double-click a floor to walk in.</p>}
      {!failed && walk && mouse === 'held' && <p data-exit className="pointer-events-none absolute right-5 top-5 whitespace-nowrap rounded-full bg-black/25 px-4 py-1.5 text-[12px] font-medium text-white/70"><b>Esc</b> to exit</p>}
      {!failed && walk && mouse === 'held' && !beside && mode !== 'build' && whole.layouts.length > 1 && <div data-pick className="pointer-events-none absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-black/25 p-1 text-[12px] font-medium text-white/70">
        {whole.layouts.slice(0, 9).map((l, n) => { const on = l.id === whole.active; return <span key={l.id} className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 ${on ? 'bg-white/25 text-white' : ''}`}>{!((on || whole.layouts.length < 5) && saysNumber(l.name, n + 1)) && <b>{n + 1}</b>}{(on || whole.layouts.length < 5) && <span className="max-w-[140px] truncate">{l.name}</span>}</span> })}
        <span className="mx-1 h-4 w-px bg-white/25" /><span className="flex gap-1.5 px-1.5"><b>X</b>flip</span><span className="flex gap-1.5 pl-1 pr-3"><b>Y</b>side by side</span>
      </div>}
      {!failed && walk && mouse !== 'held' && <div className="glass absolute left-1/2 top-5 z-10 -translate-x-1/2 flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full p-1 pr-3.5 text-[12px]">
        <button className="pill !h-7 !text-[12px]" aria-label="Exit the walk" onClick={() => useStore.setState({ walking: false })}><X size={13} />Exit <kbd className="font-sans text-muted">Esc</kbd></button>
        <span className="text-soft">{mouse === 'free' && hasMouse() ? 'Click the view to look around' : tip ? 'Walk with the arrow keys or W A S D' : hasMouse() ? 'Move the mouse to look around' : 'Drag to look around'}</span>
      </div>}
    </div>
  )
}

