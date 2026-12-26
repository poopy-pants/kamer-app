import { useEffect, useRef, useState, useMemo } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { FloorLook, Item, Pt, Storey, Yard } from '../model/types'
import { add, bounds, clamp, dot, gapOf, inside, solve, sub, toSegment, unit } from '../model/geometry'
import type { Geo, OpeningGeo, WallGeo } from '../model/geometry'
import { findIssues, footprint, leaves } from '../model/fit'
import { canHang, drapes, FABRICS, isCloth, ribbon, track } from '../model/curtains'
import { isStairs, stairWallsAt } from '../model/stairs'
import { partsOf } from '../model/parts'
import { gridOf, lastAt, layoutOf, panesOf, useItems, useStore } from '../store'
import { LOOKS_2D } from './look'
import { finishOf, materialOf, pieceOf } from '../model/floors'
import type { Finish } from '../model/floors'
import { DOOR, FRAME, hex, PLASTER, wallColour } from '../model/paint'
import { footing, groundOf, stride } from '../model/walk'
import type { Ground } from '../model/walk'
import { ghosts, issuesIn, seenPlan } from '../model/modes'
import { elevation, goTo, here, itemsOf, SLAB, stairHoles, stairwells, storeys } from '../model/storeys'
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
/** The same repeating piece the plan is drawn with, as a texture. */
function floorTexture(f: Finish) {
  const p = pieceOf(f), c = document.createElement('canvas'), z = Math.min(8, 1400 / Math.max(p.w, p.h))
  c.width = Math.round(p.w * z); c.height = Math.round(p.h * z)
  const x = c.getContext('2d')!; x.scale(c.width / p.w, c.height / p.h); x.fillStyle = p.base; x.fillRect(0, 0, p.w, p.h)
  for (const q of p.ink) { const d = new Path2D(q.d); if (q.fill) { x.fillStyle = q.fill; x.fill(d) } if (q.line) { x.strokeStyle = q.line; x.lineWidth = q.w ?? 1; x.stroke(d) } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(100 / p.w, 100 / p.h); t.rotation = (-f.turn * Math.PI) / 180; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
/** A flat shape on the plan, stood up between two heights. */
function prism(poly: Pt[], z0: number, z1: number, m: THREE.Material, holes: Pt[][] = []) {
  const flat = (l: Pt[]) => l.map((p) => new THREE.Vector2(p.x * M, -p.y * M)), shape = new THREE.Shape(flat(poly))
  for (const h of holes) if (h.every((p) => inside(p, poly))) shape.holes.push(new THREE.Path(flat(h)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: (z1 - z0) * M, bevelEnabled: false })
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
function buildWall(w: WallGeo, openings: OpeningGeo[], H: number, m: Faces) {
  const g = new THREE.Group()
  const at = (s: number, v: number) => add(add(w.a, w.dir, s), w.out, v)
  const holes = openings.map((q) => { const s = dot(sub(q.c, w.a), w.dir); return { s0: clamp(s - q.o.w / 2, 0, w.len), s1: clamp(s + q.o.w / 2, 0, w.len), o: q.o } }).filter((h) => h.s1 - h.s0 > 1).sort((a, b) => a.s0 - b.s0)
  let s = 0
  const piece = (a: number, b: number, z0: number, z1: number) => {
    if (z1 - z0 < 0.5) return
    const first = a <= 0.01, end = b >= w.len - 0.01
    if (b - a < 0.05) return
    g.add(slab([at(a, 0), at(b, 0), at(end ? w.o1 : b, w.wall.t), at(first ? w.o0 : a, w.wall.t)], z0, z1, m))
  }
  for (const h of holes) { if (h.s0 < s) continue; piece(s, h.s0, 0, H); piece(h.s0, h.s1, 0, Math.min(H, h.o.sill)); piece(h.s0, h.s1, Math.min(H, h.o.sill + h.o.h), H); s = h.s1 }
  piece(s, w.len, 0, H)
  return g
}

interface WallView { solid: boolean; y: number; full: THREE.Object3D; low: THREE.Object3D; mid: THREE.Vector3; out: THREE.Vector3; between: boolean }
/** One floor. solid: a floor under the one in view, seen as the outside of the house. */
function build(plan: Storey, geo: Geo, items: Item[], dark: boolean, solid: boolean, wells: Pt[][], y: number, outer: string | undefined, roof: boolean, above: boolean, faint: Item[] = [], hit: Set<string> = new Set(), drop = 0, patios: { poly: Pt[]; top: number }[] = [], ground = true) {
  const stairs = items.filter((i) => isStairs(i.kind)), feet = stairs.flatMap((i) => footprint(i).map((poly) => ({ i, poly })))
  const beside = (w: WallGeo) => feet.find(({ poly }) => poly.some((v) => toSegment(v, w.a, w.b).d < w.wall.t + 14) || [w.a, w.b, { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }].some((p) => inside(p, poly) || poly.some((v, k) => toSegment(p, v, poly[(k + 1) % poly.length]).d < 14)))
  // seen from inside or outside, walls by the stairs go on up through the opening to the next floor
  const TOP = above && (roof || solid) ? plan.wallH + SLAB - 1 : plan.wallH
  const root = new THREE.Group(), walls: WallView[] = [], H = plan.wallH
  const plaster = (c: string) => mat(c), wm = mat(hex(outer, PLASTER)), cut = new THREE.MeshStandardMaterial({ color: dark ? '#cfd3da' : '#8a9099', roughness: 0.95 })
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
    const side = (s: 1 | -1) => plaster(wallColour(geo, { outer }, w, s).c), by = w.wall.low ? undefined : beside(w), full = buildWall(w, mine, w.wall.low ?? (by ? TOP : H), [side((-w.side) as 1 | -1), side(w.side), wm]), low = buildWall(w, mine, w.between && !by ? Math.min(110, H) : 8, [cut, cut, cut])
    for (const q of mine) if (q.host === w) {
      if (q.o.curtain && canHang(q.o)) {
        const c = q.o.curtain, line = track(q, c), m = mat(hex(c.color, FABRICS[0]), false, c.style === 'sheer' ? 0.55 : 1), top = Math.min(H - 2, q.o.sill + q.o.h + (isCloth(c) ? 14 : 5)), foot = isCloth(c) ? (c.long || q.o.sill < 5 ? 2 : Math.max(2, q.o.sill - 14)) : 0
        if (isCloth(c)) { for (const d of drapes(line, c.open)) full.add(prism(ribbon(d, 0.5), foot, top - 2, m)); full.add(prism(ribbon(line, 1.4), top - 2, top, mat('#4b5058'))) }
        else {
          const drop = (top - q.o.sill + 3) * Math.max(0.07, 1 - c.open), end = top - 4 - drop
          full.add(prism(ribbon(line, 3), top - 4, top, m))
          if (c.style === 'blind') full.add(prism(ribbon(line, 0.4), end, top - 4, m)); else for (let z = top - 7; z > end; z -= 5) full.add(prism(ribbon(line, 2.1), z, z + 0.6, m))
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
        const leaf = prism([add(l.hinge, n, -1), add(l.open, n, -1), add(l.open, n), add(l.hinge, n)], 1, q.o.h, mat(hex(q.o.color, DOOR))); (w.between && !w.wall.low ? root : full).add(leaf)
        // a handle on both sides, near the free edge
        const e = add(l.hinge, d, l.r - 7), steel = mat('#8a8f96'); for (const s of [-2.6, 1.6]) { const a = add(e, n, s), b = add(add(e, d, -11), n, s), v = { x: n.x * 0.5, y: n.y * 0.5 }; const lever = prism([add(a, v, -1), add(b, v, -1), add(b, v), add(a, v)], 101, 103.4, steel), plate = prism([add(add(a, d, 2), n, s < 0 ? 1.4 : -0.2), add(add(a, d, -2), n, s < 0 ? 1.4 : -0.2), add(add(a, d, -2), n, s < 0 ? 0 : 0.8), add(add(a, d, 2), n, s < 0 ? 0 : 0.8)], 95, 109, steel); (w.between && !w.wall.low ? root : full).add(lever, plate) }
      }
    }
    low.visible = false; root.add(full, low)
    if (w.wall.low) { full.position.y = -drop * M; continue } // stands on the ground outside, and never hides
    // a wall inside the house that's beside stairs shows right up to the ceiling, unless it would hide them
    const away = by && w.between ? unit(sub({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, by.i)) : w.out
    walls.push({ solid, y, full, low, between: w.between && !by, mid: new THREE.Vector3((w.a.x + w.b.x) / 2 * M, y + 1, (w.a.y + w.b.y) / 2 * M), out: new THREE.Vector3(away.x, 0, away.y) })
  }
  const pale = new Set(faint)
  for (const i of [...items, ...faint]) {
    const ghost = pale.has(i), struck = hit.has(i.id), g = new THREE.Group(), mat = (c: string, glass = false) => (ghost ? matOf(struck ? '#f0533f' : c, false, struck ? 0.38 : 0.26) : matOf(c, glass))
    if (i.wall && isStairs(i.kind)) for (const q of stairWallsAt(i)) {
      const m = mat(hex(geo.rooms.find((r) => inside(i, r.poly))?.paint, PLASTER)), full = slab(q, i.z, TOP, [m, m, m]), low = slab(q, i.z, i.z + 8, [cut, cut, cut]), c = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 }, o = unit(sub({ x: (q[2].x + q[3].x) / 2, y: (q[2].y + q[3].y) / 2 }, c))
      low.visible = false; root.add(full, low); walls.push({ solid, y, full, low, between: false, mid: new THREE.Vector3(c.x * M, y + 1, c.y * M), out: new THREE.Vector3(o.x, 0, o.y) })
    }
    for (const p of partsOf(i)) {
      if (p.tall || p.mark) continue
      if (p.s === 'poly') { g.add(prism(p.pts!, p.z, p.z + p.h, mat(p.c))); continue }
      if (p.s === 'bar') {
        const a = new THREE.Vector3(p.x * M, p.z * M, p.y * M), b = new THREE.Vector3(p.to!.x * M, p.to!.z * M, p.to!.y * M), rod = new THREE.Mesh(new THREE.CylinderGeometry(p.r * M, p.r * M, a.distanceTo(b), 8), mat(p.c))
        rod.position.lerpVectors(a, b, 0.5); rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); rod.castShadow = true; g.add(rod); continue
      }
      const w = p.w * M, h = p.h * M, d = p.d * M, r = Math.min(p.r * M, w / 2.1, h / 2.1, d / 2.1)
      const geom = p.s === 'box' ? (r > 0.012 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d)) : p.s === 'cyl' ? new THREE.CylinderGeometry(0.5, 0.5, h, 32).scale(w, 1, d) : new THREE.SphereGeometry(0.5, 20, 14).scale(w, h, d)
      const mesh = new THREE.Mesh(geom, mat(p.c, p.glass)); mesh.position.set(p.x * M, (p.z + p.h / 2) * M, p.y * M); mesh.castShadow = !p.glass; mesh.receiveShadow = true; g.add(mesh)
    }
    if (ghost) g.traverse((m) => { m.castShadow = m.receiveShadow = false })
    const out = ground && !geo.rooms.some((r) => inside(i, r.poly)), sunk = out ? -([...patios].reverse().find((q) => inside(i, q.poly))?.top ?? -drop) * M : 0 // out in the garden, or up on a patio
    g.position.set(i.x * M, i.z * M - sunk + (i.h > 3 ? 0.002 : 0.001), i.y * M); g.rotation.y = (-i.rot * Math.PI) / 180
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
interface Eye { x: number; z: number; yaw: number; pitch: number }
export function View3D() {
  const { plan: whole, geo: full, prefs } = useStore(), items = useItems(), mode = prefs.mode, beside = useStore((q) => q.beside), shown = beside && whole.layouts.length > 1 ? panesOf(whole, beside).map((l) => l.id) : [whole.active]
  const plan = useMemo(() => seenPlan(mode, whole), [mode, whole]), geo = useMemo(() => (mode === 'build' ? solve(plan) : full), [mode, plan, full])
  const holder = useRef<HTMLDivElement>(null), [walk, setWalk] = useState(false), walking = useStore((q) => q.walking), apart = useStore((q) => q.apart), [failed, setFailed] = useState(false)
  const st = useRef<{ r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; orbit: OrbitControls; sun: THREE.DirectionalLight; panes: { root: THREE.Object3D; walls: WallView[] }[]; eye: Eye; walk: boolean; y: number; foot: number; ground: Ground[]; lawn: THREE.Mesh; at: string; follow: boolean; draw: () => void } | null>(null)

  useEffect(() => {
    const el = holder.current!
    let r: THREE.WebGLRenderer
    try { r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }) } catch { setFailed(true); return }
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1
    el.appendChild(r.domElement); r.domElement.dataset.three = '1'
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.05, 200), orbit = new OrbitControls(cam, r.domElement)
    orbit.maxPolarAngle = Math.PI / 2 - 0.03; orbit.minDistance = 1; orbit.maxDistance = 60
    scene.add(new THREE.HemisphereLight('#ffffff', '#e6ddcf', 2.55))
    const sun = new THREE.DirectionalLight('#fff4e0', 1.35); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target)
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(90, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9b596', roughness: 1 })); lawn.position.y = -0.06; lawn.receiveShadow = true; lawn.visible = false; scene.add(lawn)
    let queued = 0
    const paint = () => {
      queued = 0
      const s = st.current; if (!s) return
      if (s.walk) { cam.position.set(s.eye.x, s.foot * M + 1.6, s.eye.z); cam.rotation.set(s.eye.pitch, s.eye.yaw, 0, 'YXZ') }
      // one picture for each layout, all from the same place
      const n = s.panes.length, { cols, rows } = gridOf(n), all = r.getSize(new THREE.Vector2()), w0 = all.x / cols, h0 = all.y / rows
      r.setScissorTest(n > 1)
      s.panes.forEach((p, i) => {
        s.panes.forEach((q) => { q.root.visible = q === p })
        for (const w of p.walls) {
          const facing = new THREE.Vector3().subVectors(cam.position, w.mid).dot(w.out) > 0
          const open = !s.walk && !w.solid && (w.between || facing)
          w.full.visible = !open; w.low.visible = open
        }
        const x = (i % cols) * w0, y = all.y - (Math.floor(i / cols) + 1) * h0
        r.setViewport(x, y, w0, h0); r.setScissor(x, y, w0, h0); r.render(scene, cam)
      })
    }
    const draw = () => { if (!queued) queued = requestAnimationFrame(paint) }
    st.current = { r, scene, cam, orbit, sun, panes: [], eye: { x: 0, z: 0, yaw: 0, pitch: -0.08 }, walk: false, y: 0, foot: 0, ground: [], lawn, at: '', follow: false, draw }
    orbit.addEventListener('change', draw)
    const size = () => { const b = el.getBoundingClientRect(); if (!b.width) return; const { cols, rows } = gridOf(st.current?.panes.length ?? 1); r.setSize(b.width, b.height); cam.aspect = b.width / cols / (b.height / rows); cam.updateProjectionMatrix(); draw() }
    window.addEventListener('kamer:panes', size)
    const ro = new ResizeObserver(size); ro.observe(el); size()
    // stand back far enough to see everything
    const fit = () => {
      const now = useStore.getState(), b = bounds(now.geo, [...(now.beside ? panesOf(now.plan, now.beside).flatMap((l) => l.items) : layoutOf(now.plan).items), ...corners(now.plan.yard ?? [])]) ?? { x: 0, y: 0, w: 400, h: 400 }, y = st.current?.y ?? 0
      const c = new THREE.Vector3((b.x + b.w / 2) * M, y * 0.6 + 0.4, (b.y + b.h / 2) * M), far = (Math.max(b.w, b.h * 1.25, 300) * M + y * 0.9) * Math.max(1, 1.25 / cam.aspect)
      cam.position.set(c.x + far * 0.35, c.y + far * 1.05, c.z + far * 1.05); orbit.target.copy(c); orbit.update(); draw()
    }
    fit()
    const zoom = (e: Event) => { cam.position.sub(orbit.target).multiplyScalar(1 / (e as CustomEvent).detail).add(orbit.target); orbit.update(); draw() }
    window.addEventListener('kamer:fit', fit); window.addEventListener('kamer:zoom', zoom)

    // walking about: drag to look, arrows or WASD to move
    const keys = new Set<string>(); let look: { x: number; y: number } | null = null, prev = 0, going = 0
    const tick = (t: number) => {
      const s = st.current; if (!s || !s.walk) { going = 0; return }
      const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t
      const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), a = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0), q = (keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0)
      s.eye.yaw += q * dt * 1.6
      const here0 = { x: s.eye.x / M, y: s.eye.z / M }, v = 170 * dt, to = stride(s.ground, here0, { x: (-Math.sin(s.eye.yaw) * f + Math.cos(s.eye.yaw) * a) * v, y: (-Math.cos(s.eye.yaw) * f - Math.sin(s.eye.yaw) * a) * v }, s.foot)
      s.eye.x = to.x * M; s.eye.z = to.y * M
      const under = footing(s.ground, to, s.foot), left = under - s.foot
      s.foot = Math.abs(left) < 0.4 ? under : s.foot + left * Math.min(1, dt * 11)
      // arrived on another floor: the tabs follow
      const on = s.ground.find((g) => Math.abs(g.y - s.foot) < 1); if (on && on.id !== s.at) { s.at = on.id; s.follow = true; useStore.getState().edit((p) => goTo(p, on.id), false) }
      if (!keys.size && s.foot === under) { draw(); going = 0; return }
      draw(); going = requestAnimationFrame(tick)
    }
    const kd = (e: KeyboardEvent) => { if (!st.current?.walk || (e.target as HTMLElement).closest?.('input, [role=dialog]') || e.metaKey || e.ctrlKey) return; const n = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(n)) { e.preventDefault(); e.stopImmediatePropagation(); keys.add(n); if (!going) { prev = 0; going = requestAnimationFrame(tick) } } }
    const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()), blur = () => keys.clear()
    const pd = (e: PointerEvent) => { if (st.current?.walk) { look = { x: e.clientX, y: e.clientY }; r.domElement.setPointerCapture(e.pointerId) } }
    const pm = (e: PointerEvent) => { const s = st.current; if (!look || !s?.walk) return; s.eye.yaw += (e.clientX - look.x) * 0.004; s.eye.pitch = clamp(s.eye.pitch + (e.clientY - look.y) * 0.004, -1.2, 1.2); look = { x: e.clientX, y: e.clientY }; draw() }
    const pu = () => { look = null }
    window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku); window.addEventListener('blur', blur)
    r.domElement.addEventListener('pointerdown', pd); r.domElement.addEventListener('pointermove', pm); r.domElement.addEventListener('pointerup', pu)
    return () => {
      cancelAnimationFrame(queued); cancelAnimationFrame(going); ro.disconnect(); orbit.dispose(); window.removeEventListener('kamer:panes', size)
      window.removeEventListener('kamer:fit', fit); window.removeEventListener('kamer:zoom', zoom); window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur)
      st.current?.panes.forEach((p) => dispose(p.root))
      mats.forEach((m) => m.dispose()); mats.clear(); r.dispose(); r.domElement.remove(); st.current = null
    }
  }, [])

  useEffect(() => {
    const s = st.current; if (!s) return
    const many = s.panes.length; for (const p of s.panes) { s.scene.remove(p.root); dispose(p.root) }
    const me = here(plan), all = storeys(plan).filter((f) => walk || f.level <= me.level);     const drop = dropOf(plan), raised = (plan.yard ?? []).filter((q) => q.raised).map((q) => ({ poly: outline(q), top: topOf(q, drop) }))
    s.panes = shown.map((id) => { const root = new THREE.Group(), walls: WallView[] = []; all.forEach((f0, n) => {
      const now = f0.id === me.id, as = <T extends Storey>(q: T): T => (now ? { ...q, active: id } : q), f = as(f0), was0 = storeys(whole).find((q) => q.id === f.id), full = was0 && as(was0), pale = full && (now || walk) ? ghosts(mode, prefs.ghosts, itemsOf(full)) : []
      const l = [...itemsOf(f), ...pale], hit = new Set(pale.length ? issuesIn(mode, findIssues(l, now ? geo : solve(f), stairwells(all[n - 1])), l).flatMap((q) => [q.id, q.other ?? '']) : [])
      const y = (elevation(plan, f.level) + (apart && !walk ? n * 260 : 0)) * M
      const made = build(f, now ? geo : solve(f), itemsOf(f), prefs.theme === 'dark', !now && !apart, stairHoles(all[n - 1]), y, plan.outer, walk, n < all.length - 1, pale, hit, f.level ? 0 : drop, raised, !f.level)
      if (f.trace?.in3d) {
        const t = f.trace, m = new THREE.MeshBasicMaterial({ transparent: true, opacity: Math.max(0.35, t.op), depthWrite: false }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(t.w * M, t.h * M).rotateX(-Math.PI / 2), m)
        sheet.position.set(t.x * M, 0.004, t.y * M); sheet.rotation.y = (-t.rot * Math.PI) / 180; sheet.visible = false; made.root.add(sheet)
        void getImage(t.img).then((u) => u && new THREE.TextureLoader().load(u, (x) => { x.colorSpace = THREE.SRGBColorSpace; m.map = x; m.needsUpdate = true; sheet.visible = true; st.current?.draw() }))
      }
      root.add(made.root); walls.push(...made.walls)
      if (now) { const was = s.y; s.y = y; if (was !== y && !s.walk) window.dispatchEvent(new Event('kamer:fit')) }
    })
    root.add(garden(plan.yard ?? [], drop)); s.scene.add(root); return { root, walls } })
    if (many !== s.panes.length) { window.dispatchEvent(new Event('kamer:panes')); if (!walk) window.dispatchEvent(new Event('kamer:fit')) }
    s.scene.background = new THREE.Color(walk ? '#cfe0ea' : LOOKS_2D[prefs.theme].bg); s.lawn.visible = walk; s.lawn.position.y = -0.06 - drop * M
    s.ground = walk ? groundOf(plan) : []
    if (walk && (s.at !== me.id || useStore.getState().walkAt)) stand(s, geo, items, elevation(plan, me.level))
    s.at = me.id; s.follow = false
    const b = bounds(geo, [...items, ...corners(plan.yard ?? [])]) ?? { x: 0, y: 0, w: 400, h: 400 }, cx = (b.x + b.w / 2) * M, cz = (b.y + b.h / 2) * M, R = (Math.max(b.w, b.h) * M) / 1.6 + 1
    s.sun.position.set(cx - R * 0.7, R * 2.2, cz + R * 0.5); s.sun.target.position.set(cx, 0, cz)
    Object.assign(s.sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: R * 5 }); s.sun.shadow.camera.updateProjectionMatrix()
    s.draw()
  }, [plan, geo, items, prefs.theme, prefs.ghosts, apart, walk, shown.join()])

  const go = (on: boolean) => {
    const s = st.current; if (!s) return
    s.walk = on; s.orbit.enabled = !on; s.cam.fov = on ? 68 : 42; s.cam.updateProjectionMatrix()
    if (on) s.at = ''
    else window.dispatchEvent(new Event('kamer:fit'))
    s.draw(); setWalk(on); useStore.setState({ walking: on })
  }
  // how to get around: there for a moment, then out of the way
  const [tip, setTip] = useState(true)
  useEffect(() => { setTip(true); const t = setTimeout(() => setTip(false), 7000); return () => clearTimeout(t) }, [walk])
  // pointed out on the plan: straight in
  useEffect(() => { if (useStore.getState().walkAt) go(true); return () => useStore.setState({ walking: false }) }, [])
  useEffect(() => { if (walking !== walk) go(walking) }, [walking])
  /** From above, a double-click on a floor puts you down there. */
  const land = (e: React.MouseEvent) => {
    const s = st.current; if (!s || walk) return
    const b0 = holder.current!.getBoundingClientRect(), { cols, rows } = gridOf(s.panes.length), b = { width: b0.width / cols, height: b0.height / rows, left: b0.left, top: b0.top }; b.left += Math.floor((e.clientX - b.left) / b.width) * b.width; b.top += Math.floor((e.clientY - b.top) / b.height) * b.height
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), s.cam)
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -s.y), new THREE.Vector3()), p = at && { x: at.x / M, y: at.z / M }
    if (p && geo.rooms.some((r) => inside(p, r.poly))) { useStore.setState({ walkAt: p }); go(true) }
  }
  return (
    <div className="absolute inset-0">
      <div ref={holder} onDoubleClick={land} className="h-full w-full [&>canvas]:block" />
      {failed && <p className="absolute inset-0 grid place-items-center text-muted">This computer can’t show 3D here. The plan still works.</p>}
      {!failed && tip && <p className="pointer-events-none absolute left-1/2 top-[70px] -translate-x-1/2 rounded-full bg-panel/85 px-3 py-1 text-[12px] text-soft">{walk ? 'Drag to look around. Walk with the arrow keys or W A S D, up the stairs too.' : 'Drag to turn, scroll to zoom. Double-click a floor to walk in there.'}</p>}
    </div>
  )
}

