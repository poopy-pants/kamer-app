import { describe, expect, it, vi } from 'vitest'
import { PICS } from './pics'
import { chairsAt, isTable, mostSeats, seatFor, seatsOf, tuckMost } from './seats'
import { fitRoom } from './beside'
import { cutOut } from './spaces'
import { addLoop, addRound, addWall, bendWall, closeGap, gapAt, slot, aimWall, nodeAt, setRoom, stretchWall } from './edit'
import { facesOf, joinedTo, makeKind, steady, carryWall, detachWall, fuse, isCorner, isLoose, pullEnd, removeWalls, skewWalls, slideWall, straighten } from './joints'
import { add, angleOf, dist, solve, sub, toSegment } from './geometry'
import { mend, emptyPlan, ell, examplePlan, fromPreset, isPlan, rect } from './plans'
import { CEILING, stackAt, stackOf, backToWall, drawOrder, findIssues, findTight, gaps, lift, magnet, perchHeight, putOver, putUnder, worth } from './fit'
import { fmt, parse } from './units'
import { CATALOG, others } from './catalog'
import { partsOf } from './parts'
import { CATALOG as ALL } from './catalog'
import type { Geo } from './geometry'
import type { Item, Plan, Pt } from './types'
import { inside } from './geometry'
import { fitKitchen, sidesOf, swapUnit, UNITS, WISHES } from './kitchen'
import { answer, work } from './calc'
import { whyNot } from './updates'
import { labelSpot } from './labels'
import { areaOf, boxOf, dropOf, farSide, stepsDown, topOf, GROUND, heart, newYard, outline, resizeBox, yardsOf } from './yard'
import { ghosts, issuesIn, isStructure, mayItem, mayOpening, mayTool, seenPlan } from './modes'
import { forRoom, kindOf, missing, ROOM_NAMES } from './rooms'
import { drapes, hangPast, ribbon, track } from './curtains'
import { stairPlan, STAIRS, stairWalls, stepsOf, walkLine } from './stairs'
import { finishOf, MATERIALS, pieceOf } from './floors'
import { wallColour } from './paint'
import { tagBox, tagsOf } from '../canvas/Drawing'
import { blocked, footing, groundOf, stride } from './walk'
import { addStorey, below, duplicateStorey, moveStorey, elevation, goTo, here, removeStorey, rescale, stairwells, storeys } from './storeys'

// GitHub's Macs can be slow: this only stops a test that never ends, it doesn't time them.
vi.setConfig({ testTimeout: 60000 })

const room = (w = 400, h = 300) => { const p = emptyPlan(); addLoop(p, rect(0, 0, w, h), 11); return p }
describe('rooms', () => {
  it('measures a rectangle inside the walls', () => {
    const g = solve(room()); expect(g.rooms).toHaveLength(1); expect(g.rooms[0].area).toBeCloseTo(120000)
    expect(g.rooms[0].edges.map((e) => Math.round(e.len))).toEqual([400, 300, 400, 300])
    const xs = g.walls.flatMap((w) => w.quad.map((q) => q.x)); expect(Math.min(...xs)).toBeCloseTo(-11); expect(Math.max(...xs)).toBeCloseTo(411)
  })
  it('is the same drawn the other way round', () => {
    const p = emptyPlan(); addLoop(p, rect(0, 0, 400, 300).reverse(), 11); const g = solve(p)
    expect(g.rooms[0].area).toBeCloseTo(120000); expect(Math.min(...g.walls.flatMap((w) => w.quad.map((q) => q.y)))).toBeCloseTo(-11)
  })
  it('handles an L', () => { const p = emptyPlan(); addLoop(p, ell(0, 0, 500, 400, 200, 150), 11); expect(solve(p).rooms[0].area).toBeCloseTo(500 * 400 - 200 * 150) })
  it('splits in two with a wall across, and loses its thickness once', () => {
    const p = room(); addWall(p, nodeAt(p, { x: 200, y: 0 }, 2), nodeAt(p, { x: 200, y: 300 }, 2), 11); const g = solve(p)
    expect(g.rooms).toHaveLength(2); expect(g.rooms.reduce((s, r) => s + r.area, 0)).toBeCloseTo(120000 - 11 * 300)
  })
  it('takes the footprint of a wall that sticks into the room off its floor', () => {
    const p = room(); addWall(p, nodeAt(p, { x: 200, y: 0 }, 2), nodeAt(p, { x: 200, y: 100 }, 2), 11); const g = solve(p)
    expect(g.rooms).toHaveLength(1); expect(g.rooms[0].area).toBeCloseTo(118900)
  })
})
describe('changing walls', () => {
  it('keeps a rectangle square when one wall gets longer', () => {
    const p = room(); stretchWall(p, p.walls[0].id, 50); const g = solve(p)
    expect(g.rooms[0].area).toBeCloseTo(450 * 300); expect(g.rooms[0].edges.map((e) => Math.round(e.len))).toEqual([450, 300, 450, 300])
  })
  it('works on an L', () => { const p = emptyPlan(); addLoop(p, ell(0, 0, 500, 400, 200, 150), 11); stretchWall(p, p.walls[1].id, 30); expect(solve(p).rooms[0].area).toBeCloseTo(500 * 400 - 200 * 120) })
  it('turns a wall and keeps its length', () => { const p = room(); aimWall(p, p.walls[0].id, 30); const n = (id: string) => p.nodes.find((q) => q.id === id)!; expect(dist(n(p.walls[0].a), n(p.walls[0].b))).toBeCloseTo(400) })
  it('slides a wall', () => { const p = room(); slideWall(p, p.walls[1].id, { x: 60, y: 0 }); expect(solve(p).rooms[0].area).toBeCloseTo(460 * 300) })
})
describe('fit', () => {
  const g = solve(room())
  it('says when something is too wide for the room', () => {
    const big = fromPreset('Three-seater sofa', 200, 100, 0, { w: 410 }); expect(findIssues([big], g).some((i) => i.text.includes('wall'))).toBe(true)
    expect(findIssues([{ ...big, w: 400 }], g)).toHaveLength(0)
  })
  it('lets chairs go under tables but not sofas into beds', () => {
    expect(findIssues([fromPreset('Dining table, 6 seats', 200, 150), fromPreset('Dining chair', 200, 110)], g)).toHaveLength(0)
    expect(findIssues([fromPreset('Queen bed', 200, 150), fromPreset('Armchair', 200, 110)], g)).toHaveLength(1)
  })
  it('measures the gaps to the walls', () => {
    const i = fromPreset('Coffee table', 100, 100), m = Object.fromEntries(gaps(i, g, [i]).map((q) => [q.side, q.d]))
    expect(m.left).toBeCloseTo(45); expect(m.right).toBeCloseTo(245); expect(m.back).toBeCloseTo(70); expect(m.front).toBeCloseTo(170)
  })
  it('puts a back against the wall, on any side', () => {
    for (const [x, y, rot] of [[200, 50, 0], [350, 150, 90], [200, 250, 180], [50, 150, 270]]) {
      const i = fromPreset('Bookshelf', x, y), n = { ...i, ...backToWall(i, g)! }
      expect(n.rot).toBeCloseTo(rot); expect(findIssues([n], g)).toHaveLength(0); expect(gaps(n, g, [n]).find((q) => q.side === 'back')!.d).toBeCloseTo(0)
    }
  })
  it('pulls flush with the magnet', () => { const i = fromPreset('Coffee table', 60, 34), m = magnet(i, g, [i], 10); expect(m.x).toBeCloseTo(55); expect(m.y).toBeCloseTo(30) })
  it('notices a blocked door', () => {
    const p = room(); p.openings.push({ id: 'o', wall: p.walls[0].id, kind: 'door', pos: 200, w: 81, h: 203, sill: 0 })
    expect(findIssues([fromPreset('Armchair', 200, 60)], solve(p)).some((i) => i.text.includes('door'))).toBe(true)
  })
})
describe('everything else', () => {
  it('reads sizes', () => {
    expect(parse('320', 'cm')).toBe(320); expect(parse('3,2 m', 'cm')).toBe(320); expect(parse('3200mm', 'cm')).toBe(320); expect(parse('10\'6"', 'cm')).toBeCloseTo(320.04); expect(parse('sofa', 'cm')).toBeNull(); expect(parse('3.2', 'm')).toBe(320)
    expect(parse(fmt(320.04, 'ft'), 'ft')).toBeCloseTo(320.04)
  })
  it('has an example where everything fits', () => { const p = examplePlan(); expect(isPlan(p)).toBe(true); for (const l of p.layouts) expect(findIssues(l.items, solve(p))).toEqual([]) })
  it('draws every item within its own size', () => {
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length)
    for (const c of CATALOG.filter((x) => x.cat !== 'Stairs')) for (const q of partsOf(c)) { expect(Math.abs(q.x) + q.w / 2, c.name).toBeLessThanOrEqual(c.w / 2 + 2); expect(Math.abs(q.y) + q.d / 2, c.name).toBeLessThanOrEqual(c.d / 2 + 2); expect(q.z + q.h, c.name).toBeLessThanOrEqual(c.h + 25) }
  })
})
describe('floors', () => {
  it('keeps each floor to itself, and comes back unchanged', () => {
    const p = examplePlan(), ground = structuredClone(here(p)); addStorey(p, true)
    expect(p.floor!.level).toBe(1); expect(p.walls).toHaveLength(9); expect(p.layouts[0].items).toHaveLength(0); expect(p.openings.every((o) => o.kind === 'window')).toBe(true)
    expect(isPlan(p)).toBe(true); expect(elevation(p, 1)).toBe(280)
    p.walls.pop(); goTo(p, ground.id); expect(here(p)).toEqual(ground); expect(storeys(p).map((s) => s.name)).toEqual(['Ground floor', 'First floor'])
    removeStorey(p); expect(p.floor!.level).toBe(0); expect(p.floor!.name).toBe('Ground floor'); expect(storeys(p)).toHaveLength(1)
  })
  it('warns about furniture over the stairs', () => {
    const p = room(); p.layouts[0].items = [fromPreset('Straight stairs', 60, 150, 0, { d: 280 })]; addStorey(p, true)
    const w = stairwells(below(p)); expect(w).toHaveLength(1); expect(findIssues([fromPreset('Armchair', 60, 100)], solve(p), w).some((i) => i.text.includes('stairs'))).toBe(true); expect(findIssues([fromPreset('Armchair', 300, 150)], solve(p), w)).toHaveLength(0)
  })
})
describe('stairs', () => {
  it('climb all the way up inside their own size, whatever the style', () => {
    for (const c of CATALOG.filter((x) => x.cat === 'Stairs')) for (const steps of [undefined, 5, 22]) {
      const { treads, outline, going } = stairPlan({ ...c, steps }), n = stepsOf({ ...c, steps })
      expect(treads, c.name).toHaveLength(n); expect(going).toBeGreaterThan(5); expect(going).toBeLessThan(400)
      for (const p of [...treads.flatMap((t) => t.poly), ...outline]) { expect(Math.abs(p.x), c.name).toBeLessThanOrEqual(c.w / 2 + 0.01); expect(Math.abs(p.y), c.name).toBeLessThanOrEqual(c.d / 2 + 0.01) }
      const parts = partsOf({ ...c, ...c.opt, steps }).filter((q) => q.s === 'poly'); expect(Math.max(...parts.map((q) => q.z + q.h))).toBeCloseTo(c.h)
    }
  })
  it('are comfortable to start with', () => { for (const c of CATALOG.filter((x) => x.cat === 'Stairs')) { expect(c.h / stepsOf(c), c.name).toBeLessThanOrEqual(20); expect(stairPlan(c).going, c.name).toBeGreaterThanOrEqual(c.kind === 'stairs-spiral' ? 15 : 24.9) } })
})
it('brings a plan typed in millimetres to size', () => {
  const p = examplePlan(), before = solve(p).rooms.map((r) => r.area); addStorey(p, true); rescale(p, 10); rescale(p, 0.1)
  solve(p).rooms.forEach((r, i) => expect(r.area).toBeCloseTo(before[i], 2)); expect(isPlan(p)).toBe(true)
})
it('draws every floor, and copes with ones it does not know', () => {
  for (const floor of Object.keys(MATERIALS) as (keyof typeof MATERIALS)[]) for (const size of [undefined, 5, 120]) for (const color of [...MATERIALS[floor].colours, '#000000', '#ffffff']) {
    const p = pieceOf(finishOf({ floor, size, color })); expect(p.w).toBeGreaterThan(0); expect(p.h).toBeGreaterThan(0); expect(p.ink.length).toBeGreaterThan(0)
    expect(JSON.stringify(p), floor).not.toMatch(/NaN|undefined|null|#[0-9a-f]*-/)
  }
  expect(finishOf({ floor: 'walnut' })).toMatchObject({ kind: 'oak', c: '#937053' }); expect(finishOf({ floor: 'lava' as never, color: 'red' }).c).toBe(MATERIALS.oak.colours[0])
})
describe('curved walls', () => {
  const bay = (bend: number) => { const p = room(); bendWall(p, p.walls[1].id, bend); return p }
  it('add and take away the right amount of floor', () => {
    const g = solve(bay(-0.5)), half = (Math.PI * 150 * 150) / 2 // a semicircle 300 across, outwards
    expect(g.rooms).toHaveLength(1); expect(g.rooms[0].area / (120000 + half)).toBeCloseTo(1, 2); expect(g.rooms[0].edges).toHaveLength(4)
    expect(g.rooms[0].edges.find((e) => e.curved)!.len / (Math.PI * 150)).toBeCloseTo(1, 2)
    expect(solve(bay(0.3)).rooms[0].area).toBeLessThan(120000)
  })
  it('keep the thickness outside, and the corners real', () => { const g = solve(bay(-0.5)); expect(Math.max(...g.walls.flatMap((w) => w.quad.map((q) => q.x)))).toBeCloseTo(561, 0); expect(g.rooms[0].nodes).toHaveLength(4) })
  it('make a round room', () => {
    const p = emptyPlan(); addRound(p, 0, 0, 400, 11); const g = solve(p)
    expect(g.rooms).toHaveLength(1); expect(g.rooms[0].area / (Math.PI * 200 * 200)).toBeCloseTo(1, 1); expect(g.rooms[0].edges).toHaveLength(4); expect(isPlan(p)).toBe(true)
    const pts = g.walls.flatMap((w) => [w.a, w.b]); for (const q of pts) expect(Math.hypot(q.x - 200, q.y - 200)).toBeCloseTo(200, 1)
  })
  it('carry doors and windows, and go back to straight', () => {
    const p = room(), id = p.walls[1].id; p.openings.push({ id: 'o', wall: id, kind: 'window', pos: 150, w: 100, h: 120, sill: 90 })
    bendWall(p, id, -0.4); const o = solve(p).openings[0]; expect(o.host.curved).toBe(true); expect(Math.max(...o.band!.inner.map((q) => q.x))).toBeCloseTo(520, 0); expect(o.c.y).toBeCloseTo(150, 0); expect(o.far - o.near).toBeGreaterThan(11)
    bendWall(p, id, 0); expect(p.openings[0].pos).toBeCloseTo(150); expect(p.walls[1].bend).toBeUndefined(); expect(solve(p).rooms[0].area).toBeCloseTo(120000)
  })
  it('stop furniture', () => { expect(findIssues([fromPreset('Armchair', 430, 60)], solve(bay(-0.5))).some((i) => i.text.includes('wall'))).toBe(true); expect(findIssues([fromPreset('Armchair', 470, 150)], solve(bay(-0.5)))).toHaveLength(0) })
})
describe('what goes under what', () => {
  const g = solve(room()), names = (l: { name: string }[]) => l.map((i) => i.name)
  it('tucks chairs under tables by itself, and small things under desks', () => {
    const t = fromPreset('Dining table, 6 seats', 200, 150), c = fromPreset('Dining chair', 200, 110); expect(names(drawOrder([c, t]))).toEqual(['Dining chair', 'Dining table, 6 seats']); expect(names(drawOrder([t, c]))).toEqual(['Dining chair', 'Dining table, 6 seats'])
    expect(findIssues([fromPreset('Desk', 200, 150), fromPreset('Bedside table', 180, 150)], g)).toHaveLength(0)
  })
  it('does as it is told, either way round', () => {
    const b = fromPreset('Queen bed', 200, 150), a = fromPreset('Wardrobe, 2 doors', 200, 100); expect(findIssues([a, b], g)).toHaveLength(1)
    const u = putUnder([a, b], a.id, b.id); expect(names(drawOrder(u))[0]).toBe('Wardrobe, 2 doors'); expect(findIssues(u, g)).toHaveLength(0)
    const o = putOver(u, a.id, b.id); expect(names(drawOrder(o))[1]).toBe('Wardrobe, 2 doors'); expect(findIssues(o, g)).toHaveLength(1)
  })
})
describe('walking', () => {
  const house = (kind = 'Straight stairs') => { const p = room(700, 700); p.layouts[0].items = [fromPreset(kind, 350, 350, 0, { h: 280 })]; p.openings.push({ id: 'd', wall: p.walls[0].id, kind: 'door', pos: 100, w: 81, h: 203, sill: 0 }); addStorey(p, true); return p }
  const climb = (kind: string) => { // follow the middle of every step, a little at a time
    const p = house(kind), g = groundOf(p), i = storeys(p)[0].layouts[0].items[0], way = walkLine(i).map((q) => ({ x: i.x + q.x, y: i.y + q.y })); let y = 0
    for (let k = 1; k < way.length; k++) for (let t = 0; t <= 1; t += 0.05) y = footing(g, { x: way[k - 1].x + (way[k].x - way[k - 1].x) * t, y: way[k - 1].y + (way[k].y - way[k - 1].y) * t }, y)
    return y
  }
  it('gets to the top of every kind of stairs', () => { for (const c of CATALOG.filter((x) => x.cat === 'Stairs')) expect(climb(c.name), c.name).toBeCloseTo(280) })
  it('steps off onto the floor above, and not through it', () => { const g = groundOf(house()); expect(footing(g, { x: 350, y: 120 }, 280)).toBe(280); expect(footing(g, { x: 100, y: 100 }, 0)).toBe(0); expect(footing(g, { x: 350, y: 540 }, 280)).toBeLessThan(60) })
  it('is stopped by walls, but not in doorways', () => { const g = groundOf(house()); expect(blocked(g, { x: 300, y: 5 }, 0)).toBe(true); expect(blocked(g, { x: 100, y: 5 }, 0)).toBe(false); expect(blocked(g, { x: 100, y: 5 }, 280)).toBe(true); expect(stride(g, { x: 300, y: 20 }, { x: 10, y: -10 }, 0)).toEqual({ x: 310, y: 20 }) })
})
it('moves and copies floors', () => {
  const p = examplePlan(); addStorey(p, true); const up = p.floor!.id; moveStorey(p, -1); expect(p.floor).toMatchObject({ id: up, level: 0, name: 'Ground floor' }); expect(p.others![0]).toMatchObject({ level: 1, name: 'First floor' })
  duplicateStorey(p); expect(storeys(p).map((s) => s.level)).toEqual([0, 1, 2]); expect(new Set(storeys(p).map((s) => s.id)).size).toBe(3); expect(isPlan(p)).toBe(true)
})
it('paints a wall for the room, or its own colour', () => {
  const p = room(); let g = solve(p); setRoom(p, g.rooms[0], { paint: '#8fa38a' }); p.walls[0].paintR = p.walls[0].paintL = '#b5654a'; g = solve(p)
  const inner = (n: number) => { const w = g.byId.get(p.walls[n].id)!; return wallColour(g, p, w, (-w.side) as 1 | -1) }
  expect(inner(1)).toEqual({ c: '#8fa38a', room: true }); expect(inner(0).c).toBe('#b5654a'); const w = g.byId.get(p.walls[1].id)!; expect(wallColour(g, { outer: '#33373c' }, w, w.side)).toEqual({ c: '#33373c', room: false })
})
describe('rooms and their furniture', () => {
  it('only suggests things that exist', () => { expect(missing()).toEqual([]); for (const r of ROOM_NAMES) expect(forRoom(r).length, r).toBeGreaterThan(5) })
  it('knows a room by its name', () => { for (const [n, k] of [['Main bedroom', 'Bedroom'], ['Slaapkamer 2', 'Bedroom'], ['Sitkamer', 'Lounge'], ['Kombuis', 'Kitchen'], ['En-suite', 'Bathroom'], ['Bathroom', 'Bathroom'], ['TV room', 'Lounge'], ['Home office', 'Study'], ['Stoep', 'Patio and garden'], ['Garden', 'Patio and garden'], ['Kids bedroom', 'Bedroom'], ['Nursery', 'Kids’ room']]) expect(kindOf(n), n).toBe(k); expect(kindOf('')).toBeNull(); expect(kindOf('Xyz')).toBeNull() })
})
describe('curtains', () => {
  it('hang inside the room and open up', () => {
    const p = room(); p.openings.push({ id: 'o', wall: p.walls[0].id, kind: 'window', pos: 200, w: 120, h: 120, sill: 90 }); const q = solve(p).openings[0], line = track(q, { style: 'curtain', open: 0 })
    for (const v of line) expect(v.y).toBeCloseTo(8); expect(Math.abs(line[0].x - line[1].x)).toBeCloseTo(148)
    const wide = (o: number) => { const x = drapes(line, o)[0].map((v) => v.x); return Math.max(...x) - Math.min(...x) }; expect(wide(0)).toBeCloseTo(74, 0); expect(wide(1)).toBeLessThan(18)
  })
})
describe('walls beside stairs', () => {
  it('run the whole way, outside the steps, for every style', () => {
    for (const s of STAIRS) for (const flip of [false, true]) {
      const q = stairWalls({ kind: s.kind, w: s.w, d: s.d, h: 280, wall: 'both', flip }); expect(q.length, s.name).toBeGreaterThan(s.kind === 'stairs-spiral' ? 5 : 1)
      for (const v of q.flat()) { expect(Number.isFinite(v.x + v.y)).toBe(true); expect(Math.abs(v.x)).toBeLessThan(s.w / 2 + 14); expect(Math.abs(v.y)).toBeLessThan(s.d / 2 + 14) }
    }
    const one = stairWalls({ kind: 'stairs', w: 90, d: 400, h: 280, wall: 'left' }); expect(one).toHaveLength(1); expect(one[0].map((v) => v.x)).toEqual([-45, -45, -53, -53])
  })
  it('still let you walk up', () => {
    const p = room(700, 700); p.layouts[0].items = [fromPreset('Straight stairs', 350, 350, 0, { h: 280, wall: 'both' })]; addStorey(p, true); const g = groundOf(p); let at = { x: 350, y: 600 }, y = 0
    for (let k = 0; k < 260; k++) { at = stride(g, at, { x: 0, y: -2 }, y); y = footing(g, at, y) } expect(y).toBe(280); expect(blocked(g, { x: 297, y: 350 }, 100)).toBe(true)
  })
})
describe('modes', () => {
  it('know the building from the furniture', () => {
    expect(ALL.filter(isStructure).map((c) => c.cat === 'Stairs' || /pillar/.test(c.name)).every(Boolean)).toBe(true); expect(ALL.filter(isStructure).length).toBe(11)
    for (const c of ALL) expect(mayItem('build', c)).toBe(!mayItem('furnish', c))
    expect(mayTool('furnish', 'wall')).toBe(false); expect(mayTool('furnish', 'tape')).toBe(true); expect(mayTool('build', 'wall')).toBe(true); expect(mayOpening('furnish', { kind: 'door' })).toBe(false); expect(mayOpening('furnish', { kind: 'window' })).toBe(true)
  })
  it('hide the furniture without touching the plan', () => {
    const p = room(); p.layouts[0].items = [fromPreset('Straight stairs', 100, 200), fromPreset('Armchair', 300, 200)]; p.openings.push({ id: 'o', wall: p.walls[0].id, kind: 'window', pos: 200, w: 120, h: 120, sill: 90, curtain: { style: 'curtain', open: 0 } }); const was = JSON.stringify(p), q = seenPlan('build', p)
    expect(q.layouts[0].items).toHaveLength(1); expect(q.openings[0].curtain).toBeUndefined(); expect(JSON.stringify(p)).toBe(was); expect(seenPlan('furnish', p)).toBe(p)
  })
})
describe('ghosts, tight spots and the list', () => {
  it('shows what the building hits, not how the furniture stands', () => {
    const g = solve(room()), a = fromPreset('Armchair', 200, 150), b = fromPreset('Queen bed', 200, 150), c = fromPreset('Straight stairs', 200, 150), s = fromPreset('Two-seater sofa', 200, 20), l = [a, b, c, s]
    expect(ghosts('build', true, l)).toHaveLength(3); expect(ghosts('build', false, l)).toHaveLength(0); expect(ghosts('all', true, l)).toHaveLength(0)
    const all = findIssues(l, g), got = issuesIn('build', all, l), has = (x: string, y: string) => got.some((i) => [i.id, i.other].includes(x) && [i.id, i.other].includes(y))
    expect(has(a.id, b.id)).toBe(false); expect(has(a.id, c.id)).toBe(true); expect(got.some((i) => i.id === s.id && i.text.includes('wall'))).toBe(true); expect(issuesIn('all', all, l)).toBe(all)
  })
  it('knows when something can’t be used', () => {
    const g = solve(room(400, 400)), w = fromPreset('Wardrobe, 2 doors', 200, 30), bed = fromPreset('Queen bed', 200, 208)
    expect(findTight([w, bed], g).map((i) => i.id)).toEqual([w.id]); expect(findTight([w, { ...bed, y: 280 }], g)).toHaveLength(0)
    expect(findTight([fromPreset('Desk', 200, 35), fromPreset('Office chair', 200, 90)], g)).toHaveLength(0) // its own chair isn't in the way
    const n = solve(room(230, 400)); expect(findTight([fromPreset('Queen bed', 115, 100)], n)).toHaveLength(1); expect(findTight([fromPreset('Queen bed', 80, 100), fromPreset('Bedside table', 185, 25)], n)).toHaveLength(0)
  })
})
describe('kitchens', () => {
  const k = (w = 400, h = 300) => { const p = room(w, h); return { p, geo: solve(p) } }
  const top = (geo: Geo) => { const r = geo.rooms[0]; return sidesOf(r).findIndex((s) => Math.abs(s.a.y) < 1 && Math.abs(s.b.y) < 1) }
  it('fill a wall exactly, with nothing overlapping', () => {
    for (const w of [240, 317, 400, 523, 700]) for (const flip of [false, true]) {
      const { geo } = k(w), got = fitKitchen(geo, geo.rooms[0], top(geo), [], { ...WISHES, flip }), l = got.items
      expect(l.reduce((s, i) => s + i.w, 0), String(w)).toBeCloseTo(w, 0); expect(findIssues(l, geo)).toEqual([]); if (w >= 317) expect(got.left).toEqual([])
      for (const i of l) expect(i.w).toBeGreaterThan(14.9)
    }
  })
  it('go round corners', () => {
    const { geo } = k(400, 350), got = fitKitchen(geo, geo.rooms[0], top(geo), [], { ...WISHES, left: true, right: true, wash: true, tall: true, wallcabs: true })
    expect(got.left).toEqual([]); expect(findIssues(got.items, geo)).toEqual([]); expect(new Set(got.items.map((i) => i.rot)).size).toBe(3); expect(got.items.filter((i) => i.name === 'Corner cupboard')).toHaveLength(2)
  })
  it('stay clear of doors, and put the sink under the window', () => {
    const { p } = k(500); p.openings.push({ id: 'd', wall: p.walls[0].id, kind: 'door', pos: 60, w: 81, h: 203, sill: 0 }, { id: 'w', wall: p.walls[0].id, kind: 'window', pos: 330, w: 100, h: 100, sill: 100 })
    const geo = solve(p), got = fitKitchen(geo, geo.rooms[0], top(geo), [], { ...WISHES, wallcabs: true }), sink = got.items.find((i) => i.kind === 'sink')!
    expect(findIssues(got.items, geo)).toEqual([]); expect(Math.abs(sink.x - geo.openings.find((o) => o.o.id === 'w')!.c.x)).toBeLessThan(25); expect(got.items.some((i) => i.kind === 'fridge' && Math.abs(i.x - 330) < 80)).toBe(false)
  })
  it('leave no cupboard behind when a fridge on its own is changed for a narrower one', () => {
    const f = [{ ...fromPreset('Double-door fridge', 200, 40), w: 95 }], got = swapUnit(f, f[0].id, 'fridge', () => true); if (typeof got === 'string') throw new Error(got)
    expect(got.items).toHaveLength(1); expect(got.items[0].kind).toBe('fridge'); expect(got.items[0].w).toBeLessThan(95)
    const back = swapUnit(got.items, f[0].id, 'double', () => true); if (typeof back === 'string') throw new Error(back); expect(back.items).toHaveLength(1)
    // with a counter on the right it stays against that
    const c = { ...fromPreset('Counter, 60 cm', 277.5, 33), locked: true }, two = swapUnit([f[0], c], f[0].id, 'fridge', () => true); if (typeof two === 'string') throw new Error(two); const q = two.items.find((i) => i.kind === 'fridge')!; expect(two.items).toHaveLength(2); expect(q.x + q.w / 2).toBeCloseTo(247.5)
  })
  it('say what has no space', () => { const { geo } = k(170, 400); expect(fitKitchen(geo, geo.rooms[0], top(geo), [], WISHES).left.length).toBeGreaterThan(0) })
  it('let one unit be changed for another', () => {
    const { geo } = k(), row = fitKitchen(geo, geo.rooms[0], top(geo), [], { ...WISHES, dish: false }).items, sum = (l: Item[]) => l.reduce((s, i) => s + i.w, 0), yes = () => true
    for (const i of row) for (const u of UNITS) { const got = swapUnit(row, i.id, u.id, () => false); if (typeof got === 'string') continue; expect(sum(got.items), `${i.name} to ${u.name}`).toBeCloseTo(400, 0); expect(findIssues(got.items, geo)).toEqual([]); expect(got.items.find((q) => q.id === got.id)!.kind).toBe(u.kind) }
    const c = [fromPreset('Counter, 120 cm', 200, 30)], d = swapUnit(c, c[0].id, 'dish', yes); if (typeof d === 'string') throw new Error(d); expect(d.items.map((i) => [i.kind, i.w])).toEqual([['udish', 60], ['counter', 60]])
    const s = [fromPreset('Counter, 60 cm', 200, 30)]; expect(typeof swapUnit(s, s[0].id, 'wide', () => false)).toBe('string'); expect(typeof swapUnit(s, s[0].id, 'wide', yes)).toBe('object')
  })
})
describe('the ground outside', () => {
  it('rounds corners and knows a rectangle', () => {
    const r = [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 200 }, { x: 0, y: 200 }]; expect(boxOf(r)).toEqual({ w: 300, h: 200 }); expect(areaOf(outline({ pts: r, round: 50 }))).toBeLessThan(60000); expect(areaOf(resizeBox(r, 400, 100))).toBeCloseTo(40000); expect(boxOf([...r.slice(0, 3), { x: 20, y: 200 }])).toBeNull()
    expect(inside(heart([{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 50 }, { x: 50, y: 50 }, { x: 50, y: 300 }, { x: 0, y: 300 }]), [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 50 }, { x: 50, y: 50 }, { x: 50, y: 300 }, { x: 0, y: 300 }])).toBe(true)
  })
  it('is only on the lowest floor, and is checked in files', () => { const p = room(); p.yard = GROUND.map((g) => newYard(g, [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }])); expect(yardsOf(p)).toHaveLength(12); expect(isPlan(p)).toBe(true); addStorey(p, true); expect(yardsOf(p)).toHaveLength(0); expect(p.yard).toHaveLength(12); expect(isPlan({ ...p, yard: [{ id: 'x' }] })).toBe(false); for (const y of p.yard!) expect(finishOf(y).kind).toBe(y.floor) })
})
describe('a space that isn’t closed', () => {
  // two rooms with a landing between them, open at the bottom, like a real plan had
  const landing = () => { const p = emptyPlan(); addLoop(p, rect(0, 0, 380, 480), 11); addLoop(p, rect(640, 0, 280, 475), 11); const a = nodeAt(p, { x: 380, y: 0 }, 1), b = nodeAt(p, { x: 640, y: 0 }, 1); addWall(p, a, b, 11); return p }
  it('is closed by one square wall, and gets a floor', () => {
    const p = landing(), at = { x: 500, y: 200 }; expect(solve(p).rooms).toHaveLength(2); const g = gapAt(p, at)!; expect(g).not.toBeNull(); expect(g.from.y).toBeCloseTo(g.to.y)
    closeGap(p, g, false); expect(solve(p).rooms).toHaveLength(3); expect(gapAt(p, at)).toBeNull()
  })
  it('can stay open, with a floor all the same', () => { const p = landing(); closeGap(p, gapAt(p, { x: 500, y: 200 })!, true); const g = solve(p); expect(g.rooms).toHaveLength(3); expect(g.openings[0].o.kind).toBe('arch'); expect(blocked(groundOf(p), { x: 510, y: 478 }, 0)).toBe(false) })
  it('isn’t the garden', () => { const p = landing(); expect(gapAt(p, { x: -200, y: 200 })).toBeNull(); expect(gapAt(p, { x: 100, y: 100 })).toBeNull(); expect(gapAt(room(), { x: 900, y: 900 })).toBeNull() })
})
describe('a hall between rooms that were drawn on their own', () => {
  // four separate boxes standing against each other, as in the plan this came from: nothing is joined corner to corner
  const boxes = () => { const p = emptyPlan(); addLoop(p, rect(0, 0, 380, 365), 11); addLoop(p, rect(391, 0, 280, 370), 11); addLoop(p, rect(-210, 376, 380, 480), 11); addLoop(p, rect(460, 381, 280, 475), 11); return p }
  it('gets a floor of its own once it’s closed', () => {
    const p = boxes(), at = { x: 300, y: 600 }; expect(solve(p).rooms).toHaveLength(4)
    const g = gapAt(p, at)!; expect(g).not.toBeNull(); closeGap(p, g, false)
    const s = solve(p), hall = s.rooms.find((r) => r.found)!; expect(s.rooms).toHaveLength(5); expect(inside(at, hall.poly)).toBe(true)
    const xs = hall.poly.map((q) => q.x), wide = Math.max(...xs) - Math.min(...xs); expect(wide).toBeCloseTo(460 - 11 - 170 - 11, 1); expect(hall.edges.some((e) => Math.abs(e.len - wide) < 0.2)).toBe(true)
    setRoom(p, hall, { name: 'Landing', floor: 'tile' }); const again = solve(p).rooms.find((r) => r.found)!; expect(again.name).toBe('Landing'); expect(again.look.floor).toBe('tile')
  })
  it('isn’t found twice, or where there’s none', () => { for (const p of [room(), examplePlan()]) expect(solve(p).rooms.some((r) => r.found)).toBe(false); const p = emptyPlan(); addRound(p, 0, 0, 500, 11); expect(solve(p).rooms).toHaveLength(1) })
  it('is quick enough to drag', () => { const p = emptyPlan(); for (let k = 0; k < 12; k++) addLoop(p, rect((k % 4) * 411, Math.floor(k / 4) * 311, 400, 300), 11); let best = Infinity; for (let k = 0; k < 20; k++) { const t = performance.now(); solve(p); best = Math.min(best, performance.now() - t) } expect(best).toBeLessThan(100) }) // a few ms here; GitHub's Macs are many times slower, and busy
})
describe('doors when walls move', () => {
  const plan = () => { const p = room(400, 300); const left = p.walls[3], a = p.nodes.find((n) => n.id === left.a)!; p.openings.push({ id: 'd', wall: left.id, kind: 'door', pos: a.y > 100 ? 220 : 80, w: 81, h: 203, sill: 0 }); return p } // its middle is at y = 80
  const y = (p: ReturnType<typeof plan>) => solve(p).openings[0].c.y, bottom = (p: ReturnType<typeof plan>) => p.walls[2].id
  it('stay where they are', () => { const p = plan(); expect(y(p)).toBeCloseTo(80); slideWall(p, bottom(p), { x: 0, y: -100 }); expect(solve(p).rooms[0].area).toBeCloseTo(80000); expect(y(p)).toBeCloseTo(80); slideWall(p, p.walls[0].id, { x: 0, y: -50 }); expect(y(p)).toBeCloseTo(80) })
  it('stop at the end of the wall', () => { const p = plan(); slideWall(p, p.walls[0].id, { x: 0, y: 90 }); expect(y(p)).toBeCloseTo(90 + 40.5); slideWall(p, bottom(p), { x: 0, y: -100 }); expect(y(p)).toBeGreaterThan(130) })
  it('don’t pass each other', () => {
    const p = room(400, 300), w = p.walls[0].id, d = (id: string, pos: number) => ({ id, wall: w, kind: 'door' as const, pos, w: 80, h: 203, sill: 0 }); p.openings.push(d('x', 100), d('y', 300)); const [x] = p.openings
    expect(slot(p, x, w, 390)).toBeCloseTo(220); expect(slot(p, x, w, 10)).toBeCloseTo(40); expect(slot(p, x, p.walls[1].id, 150)).toBeCloseTo(150)
    slideWall(p, p.walls[1].id, { x: -170, y: 0 }); const o = solve(p).openings.map((q) => q.o); expect(Math.abs(o[0].pos - o[1].pos)).toBeGreaterThan(79.9)
  })
})
describe('sliding a wall that another carries on from', () => {
  const two = () => { const p = room(400, 300), a = nodeAt(p, { x: 400, y: 0 }, 1), b = nodeAt(p, { x: 400, y: 300 }, 1), c = nodeAt(p, { x: 700, y: 0 }, 1), d = nodeAt(p, { x: 700, y: 300 }, 1); addWall(p, a, c, 11); addWall(p, c, d, 11); addWall(p, d, b, 11); return p }
  const straight = (p: ReturnType<typeof two>) => solve(p).walls.every((w) => Math.min(Math.abs(w.dir.x), Math.abs(w.dir.y)) < 0.001)
  it('leaves a clean step, inwards and outwards', () => {
    for (const by of [-100, 80]) { const p = two(); expect(solve(p).rooms).toHaveLength(2); slideWall(p, p.walls[2].id, { x: 0, y: by }); const g = solve(p); expect(g.rooms, String(by)).toHaveLength(2); expect(straight(p)).toBe(true); const r = g.rooms.find((q) => q.label.x < 400)!, o = g.rooms.find((q) => q.label.x > 400)!; expect(r.area / 400).toBeCloseTo(300 + by, 0); expect(Math.abs(o.area - 300 * 289)).toBeLessThan(5000) }
  })
  it('keeps the door between the rooms where it was', () => { const p = two(), w = p.walls[1].id; p.openings.push({ id: 'd', wall: w, kind: 'door', pos: 80, w: 81, h: 203, sill: 0 }); const y = solve(p).openings[0].c.y; slideWall(p, p.walls[2].id, { x: 0, y: -100 }); expect(solve(p).openings[0].c.y).toBeCloseTo(y) })
})
describe('walls that touch without being joined', () => {
  it('divide a room in two, with floor right up to both faces', () => {
    const p = room(1000, 500); p.nodes.push({ id: 'x', x: 400, y: 0.2 }, { id: 'y', x: 400, y: 499.9 }); p.walls.push({ id: 'mid', a: 'x', b: 'y', t: 11 })
    const g = solve(p); expect(g.rooms).toHaveLength(2); expect(g.rooms.reduce((s, r) => s + r.area, 0)).toBeCloseTo(989 * 500, -2); expect(g.rooms.map((r) => Math.round(Math.max(...r.edges.map((e) => e.len))))).toEqual(expect.arrayContaining([500]))
    setRoom(p, g.rooms.find((r) => r.label.x < 400)!, { name: 'Left' }); expect(solve(p).rooms.filter((r) => r.name === 'Left')).toHaveLength(1); expect(new Set(g.rooms.map((r) => r.key)).size).toBe(2)
  })
  it('leave no strip where two walls of a side stand at different depths', () => {
    // a room whose left side is a dividing wall above, and the wall of a small toilet below, a wall's thickness further in
    const p = emptyPlan(); addLoop(p, rect(0, 550, 365, 305), 11); addLoop(p, rect(0, 0, 354, 539), 11); const n = (x: number, y: number) => nodeAt(p, { x, y }, 0.4), a = n(354, 0), b = n(1160, 0), c = n(1160, 855), d = n(365, 855); addWall(p, a, b, 11); addWall(p, b, c, 11); addWall(p, c, d, 11)
    const g = solve(p); expect(g.rooms).toHaveLength(3); const big = g.rooms.reduce((x, y) => (x.area > y.area ? x : y)); for (const q of [{ x: 367, y: 300 }, { x: 378, y: 700 }, { x: 1150, y: 850 }]) expect(inside(q, big.poly), JSON.stringify(q)).toBe(true); expect(inside({ x: 370, y: 700 }, big.poly)).toBe(false)
  })
})
describe('patios with steps, areas and names', () => {
  const sq = [{ x: 0, y: 311 }, { x: 400, y: 311 }, { x: 400, y: 600 }, { x: 0, y: 600 }]
  it('step down to the garden, and you can walk it', () => {
    const p = room(400, 300); p.openings.push({ id: 'o', wall: p.walls[2].id, kind: 'sliding', pos: 200, w: 200, h: 210, sill: 0 }); expect(dropOf(p)).toBe(0)
    const y = newYard(GROUND.find((g) => g.raised)!, sq); y.steps = [farSide(sq, solve(p).walls.flatMap((w) => w.quad))]; expect(y.steps).toEqual([2]); p.yard = [y]; expect(dropOf(p)).toBe(45); expect(isPlan(p)).toBe(true)
    const st = stepsDown(y, 45); expect(st.map((s) => s.top)).toEqual([-15, -30]); expect(Math.max(...st.flatMap((s) => s.poly.map((q) => q.y)))).toBeCloseTo(660); expect(Math.min(...st.flatMap((s) => s.poly.map((q) => q.y)))).toBeCloseTo(600)
    const g = groundOf(p); let at = { x: 200, y: 150 }, h = 0; const seen: number[] = []; for (let k = 0; k < 330; k++) { at = stride(g, at, { x: 0, y: 2 }, h); h = footing(g, at, h); if (seen[seen.length - 1] !== h) seen.push(h) } expect(seen).toEqual([0, -15, -30, -45])
    for (let k = 0; k < 330; k++) { at = stride(g, at, { x: 0, y: -2 }, h); h = footing(g, at, h) } expect(h).toBe(0)
  })
  it('names move off the furniture', () => { const poly = rect(0, 0, 400, 300), home = { x: 200, y: 150 }; expect(labelSpot(poly, home, 80, 40, [])).toBe(home); const s = labelSpot(poly, home, 80, 40, [rect(100, 80, 200, 140)])!; expect(s).not.toBeNull(); expect(s.x < 60 || s.x > 340 || s.y < 60 || s.y > 240).toBe(true); expect(labelSpot(poly, home, 80, 40, [rect(0, 0, 400, 300)])).toBeNull() })
  it('no warnings about what you say is fine', () => {
    const g = solve(room(400, 300)), a = { ...fromPreset('King bed', 200, 150), id: 'a' } as Item, b = { ...a, id: 'b', x: 230 }, c = { ...a, id: 'c', x: 0 }, n = (l: Item[], on = true) => worth(findIssues(l, g), l, on).map((i) => i.id + (i.other ?? ''))
    expect(n([a, b]).length).toBeGreaterThan(0); expect(n([{ ...a, fine: true }, b])).not.toContain('ab'); expect(n([c]).length).toBeGreaterThan(0); expect(n([{ ...c, fine: true }])).toEqual([]); expect(n([a, b, c], false)).toEqual([])
  })
  it('a room is named in its middle, and beside the bed when that stands there', () => {
    const p = room(400, 300), g = solve(p), bed = { ...fromPreset('King bed', 200, 150), id: 'b' } as Item, one = (l: Item[], k = 1) => tagsOf(g, [], l, k, false)[0]
    expect(one([]).at).toEqual(g.rooms[0].label); const t = one([bed]), q = tagBox(t, 1); expect(t.covered).toBeFalsy(); expect(findIssues([bed, { ...bed, id: 'n', z: 0, rot: 0, x: t.at.x, y: t.at.y, w: q.x1 - q.x0, d: q.y1 - q.y0 }], g).some((i) => i.other)).toBe(false); expect(one([], 0.05).covered).toBe(true)
  })
  it('named areas belong to their floor', () => { const p = room(); p.zones = [{ id: 'z', name: 'TV room', pts: sq }]; addStorey(p, true); expect(p.zones).toBeUndefined(); goTo(p, storeys(p)[0].id); expect(p.zones).toHaveLength(1); expect(isPlan({ ...p, zones: [{ id: 1 }] })).toBe(false) })
  it('a kitchen can take part of a wall', () => { const g = solve(room(700, 400)), r = g.rooms[0], n = sidesOf(r).findIndex((s) => Math.abs(s.a.y) < 1 && Math.abs(s.b.y) < 1), l = fitKitchen(g, r, n, [], WISHES, [150, 520]).items; expect(l.reduce((s, i) => s + i.w, 0)).toBeCloseTo(370, 0); expect(Math.min(...l.map((i) => i.x - i.w / 2))).toBeCloseTo(150, 0) })
})
describe('the calculator', () => {
  const c = (t: string, u: 'cm' | 'mm' | 'ft' = 'cm') => { const v = work(t, u); return v && answer(v, u) }
  it('does sums', () => { expect(c('2+3×4')).toBe('14'); expect(c('(2+3)*4')).toBe('20'); expect(c('10 / 4')).toBe('2.5'); expect(c('-3 + 5')).toBe('2'); expect(c('200 × 15%')).toBe('30'); expect(c('√16')).toBe('4'); expect(c('0.1+0.2')).toBe('0.3'); expect(c('1,5 + 1')).toBe('2.5') })
  it('knows lengths and areas', () => { expect(c('3.2m + 45cm')).toBe('365 cm'); expect(c('3.2m + 45')).toBe('365 cm'); expect(c('4800mm / 3', 'mm')).toBe('1600 mm'); expect(c('3m × 4m')).toBe('12 m²'); expect(c('12m2 / 4m')).toBe('300 cm'); expect(c('10\'6"', 'ft')).toBe('10.5 ft'); expect(c('60cm × 4')).toBe('240 cm') })
  it('waits for the rest of a sum', () => { for (const t of ['', '2 +', '3 / 0', 'abc', '3m + 2m2', ')', '2 2']) expect(work(t, 'cm'), t).toBeNull(); expect(c('(2+3')).toBe('5') })
})
describe('patio heights, and swapping one thing for another like it', () => {
  it('a patio has its own height and number of steps', () => {
    const p = room(400, 300), y = newYard(GROUND.find((g) => g.raised)!, rect(0, 311, 400, 200)); y.steps = [2]; p.yard = [y]; p.raise = 60
    expect(topOf(y, dropOf(p))).toBe(0); expect(stepsDown(y, 60).map((s) => s.top)).toEqual([-15, -30, -45])
    y.high = 30; expect(topOf(y, 60)).toBe(-30); expect(stepsDown(y, 60).map((s) => s.top)).toEqual([-45]); y.count = 2; expect(stepsDown(y, 60).map((s) => Math.round(s.top))).toEqual([-40, -50])
    p.raise = 0; expect(topOf(y, dropOf(p))).toBe(30); expect(isPlan(p)).toBe(true); expect(footing(groundOf(p), { x: 200, y: 400 }, 0)).toBe(30)
  })
  it('knows what is like what', () => {
    expect(others({ name: 'TV, 55 inch', kind: 'tv', w: 123, d: 26 }).list.map((q) => q.name)).toContain('TV, 85 inch'); expect(others({ name: 'My telly', kind: 'tv', w: 150, d: 30 }).now?.name).toBe('TV, 65 inch')
    for (const c of CATALOG) expect(others(c).list.every(Boolean), c.name).toBe(true)
  })
})
describe('walls that start in the open, and garden walls', () => {
  it('a wall from an open spot onto another wall keeps both its ends', () => {
    const p = room(400, 300), w = addWall(p, nodeAt(p, { x: 150, y: 120 }, 0.5), nodeAt(p, { x: 200, y: 300 }, 0.5), 11)
    const got = p.walls.find((q) => q.id === w)!; expect(p.nodes.some((n) => n.id === got.a) && p.nodes.some((n) => n.id === got.b)).toBe(true); expect(mend(p)).toBe(0); expect(p.walls).toHaveLength(6)
  })
  it('mends a plan with a wall that lost an end', () => {
    const p = room(400, 300); p.walls.push({ id: 'x', a: 'gone', b: p.nodes[0].id, t: 11 }); p.openings.push({ id: 'o', wall: 'x', kind: 'door', pos: 50, w: 81, h: 203, sill: 0 })
    expect(() => nodeAt(p, { x: 150, y: 120 }, 0.5)).toThrow(); expect(mend(p)).toBe(1); expect(p.openings).toHaveLength(0); expect(p.walls).toHaveLength(4); expect(() => nodeAt(p, { x: 150, y: 120 }, 0.5)).not.toThrow()
  })
  it('garden walls make no room, and stay off the floor above', () => {
    const p = room(400, 300), at = [{ x: 411, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 300 }, { x: 411, y: 300 }]
    for (let k = 0; k < 3; k++) addWall(p, nodeAt(p, at[k], 0.5), nodeAt(p, at[k + 1], 0.5), 22, false, 180)
    const g = solve(p); expect(g.rooms).toHaveLength(1); expect(g.rooms[0].area).toBe(120000); expect(isPlan(p)).toBe(true); addStorey(p, true); expect(p.walls).toHaveLength(4); expect(p.nodes).toHaveLength(4)
  })
})

describe('a room drawn against another', () => {
  const near = (w = 400, h = 300) => { const p = emptyPlan(); addLoop(p, rect(0, 0, w, h), 11); return solve(p).walls }
  const fit = (a: Pt, b: Pt, t = 11) => fitRoom(a, b, near(), 14, t, (v) => Math.round(v / 5) * 5)
  it('takes the shared wall, wherever on it the pointer is', () => {
    for (const x of [390, 400, 405, 411, 424]) for (const y of [-20, -11, -4, 0, 12]) for (const y2 of [290, 300, 306, 311, 322]) {
      const f = fit({ x, y }, { x: 700, y: y2 }); expect([f.x0, f.y0, f.y1]).toEqual([411, 0, 300]); expect(f.x1 - f.x0).toBe(290)
      const g = fit({ x: 700, y: y2 }, { x, y }); expect([g.x0, g.y0, g.y1]).toEqual([411, 0, 300]) } })
  it('does the same above, below and to the left', () => {
    const up = fit({ x: 3, y: -8 }, { x: 405, y: -250 }); expect([up.x0, up.x1, up.y1]).toEqual([0, 400, -11])
    const down = fit({ x: -9, y: 303 }, { x: 409, y: 500 }); expect([down.x0, down.x1, down.y0]).toEqual([0, 400, 311])
    const left = fit({ x: -3, y: -9 }, { x: -300, y: 308 }); expect([left.x1, left.y0, left.y1]).toEqual([-11, 0, 300]) })
  it('is as thick as the wall it shares, and free elsewhere', () => {
    const f = fit({ x: 405, y: 0 }, { x: 700, y: 300 }, 22); expect(f.t).toEqual({ top: 11, right: 22, bottom: 11, left: 11 })
    const g = fit({ x: 2003, y: 2002 }, { x: 2302, y: 2203 }); expect([g.x0, g.y0, g.x1, g.y1]).toEqual([2005, 2000, 2300, 2205]); expect(g.on).toEqual([]) })
  it('goes past both walls where two rooms stand back to back', () => {
    const p = emptyPlan(); addLoop(p, rect(0, 0, 400, 300), 11); addLoop(p, rect(411, 0, 300, 300), 11)
    const f = fitRoom({ x: 405, y: 303 }, { x: 716, y: 600 }, solve(p).walls, 14, 11, Math.round); expect([f.x0, f.x1, f.y0]).toEqual([411, 711, 311]) })
})

describe('tables that come with chairs', () => {
  const sets = CATALOG.filter((p) => seatsOf(p)), stand = (p: (typeof CATALOG)[number], rot = 0): Item => ({ id: 't', kind: p.kind, name: p.name, w: p.w, d: p.d, h: p.h, z: 0, rot, color: p.color, x: 500, y: 400 })
  it('have as many as their name says, none in the way of another', () => {
    expect(sets).toHaveLength(11)
    for (const p of sets) for (const rot of [0, 90, 30]) { const t = stand(p, rot), c = seatFor(p), l = chairsAt(t, c, seatsOf(p), 'g'), said = /(\d+) seats/.exec(p.name); expect(l, p.name).toHaveLength(said ? Number(said[1]) : seatsOf(p)); expect(findIssues([t, ...l], solve(emptyPlan())), p.name).toEqual([]) } })
  it('all face the table', () => { for (const p of sets) for (const c of chairsAt(stand(p, 90), seatFor(p), seatsOf(p), 'g')) { const a = (c.rot * Math.PI) / 180, to = -Math.sin(a) * (500 - c.x) + Math.cos(a) * (400 - c.y); expect(to, p.name).toBeGreaterThan(20) } })
  it('take any number up to what fits', () => { for (const p of sets) { const c = seatFor(p), most = mostSeats(p, c); expect(most).toBeGreaterThanOrEqual(seatsOf(p)); for (let n = 1; n <= most; n++) { const l = chairsAt(stand(p), c, n, 'g'); expect(l, `${p.name} ${n}`).toHaveLength(n); expect(findIssues(l, solve(emptyPlan())), `${p.name} ${n}`).toEqual([]) } } })
  it('push in as far as they go without meeting', () => { for (const p of sets) { const c = seatFor(p), n = seatsOf(p), most = tuckMost(p, c, n); expect(most, p.name).toBeGreaterThanOrEqual(14); expect(most).toBeLessThanOrEqual(c.d); for (const tuck of [-30, 0, 999]) { const t = { ...stand(p), tuck }, l = chairsAt(t, c, n, 'g'); expect(findIssues([t, ...l], solve(emptyPlan())), `${p.name} ${tuck}`).toEqual([]) } } })
  it('leaves coffee tables and halls alone', () => { for (const n of ['Coffee table', 'Side table', 'Console table', 'Workbench']) { const p = CATALOG.find((q) => q.name === n)!; expect([seatsOf(p), isTable(p)]).toEqual([0, false]) } })
})

describe('the opening stairs come up through', () => {
  const size = (p: Pt[]) => Math.abs(p.reduce((s, a, k) => { const b = p[(k + 1) % p.length]; return s + a.x * b.y - b.x * a.y }, 0) / 2), left = (l: ReturnType<typeof cutOut>) => l.reduce((s, q) => s + size(q.outer) - q.holes.reduce((n, h) => n + size(h), 0), 0)
  const room = rect(0, 0, 400, 300)
  it('is a hole in the middle of a room', () => { const l = cutOut(room, [rect(100, 100, 90, 150)]); expect(l).toHaveLength(1); expect(l[0].holes).toHaveLength(1); expect(left(l)).toBeCloseTo(120000 - 13500, 0) })
  it('is cut from both rooms when it lies across them', () => { const h = rect(350, 50, 150, 100); expect(left(cutOut(room, [h]))).toBeCloseTo(120000 - 5000, 0); expect(left(cutOut(rect(411, 0, 300, 300), [h]))).toBeCloseTo(90000 - 8900, 0) })
  it('can cut a room in two, or take all of it', () => { expect(cutOut(room, [rect(100, -20, 90, 400)])).toHaveLength(2); expect(cutOut(room, [rect(-5, -5, 500, 400)])).toHaveLength(0); expect(cutOut(room, [])[0].outer).toBe(room) })
})

describe('pictures', () => {
  const all = CATALOG.filter((p) => p.cat === 'Pictures')
  it('each have something in the frame', () => { expect(all.length).toBeGreaterThan(14); for (const p of all) expect(PICS.some((q) => q.id === p.opt?.pic), p.name).toBe(true) })
  it('hang flat on the wall, over furniture, but not over a window', () => {
    const p = emptyPlan(); addLoop(p, rect(0, 0, 400, 300), 11); const g = solve(p), a = all.find((q) => q.name === 'Portrait')!, hung = { ...fromPreset('Portrait', 200, 40), z: a.z! }, i = { ...hung, ...backToWall(hung, g) } as Item
    expect(i.y).toBeCloseTo(2); expect(findIssues([i, fromPreset('Sideboard', 200, 22.5)], g)).toEqual([])
    p.openings.push({ id: 'w', wall: p.walls[0].id, kind: 'window', pos: 200, w: 120, h: 110, sill: 90 }); expect(findIssues([i], solve(p)).map((q) => q.text).join()).toContain('window') })
  it('stand on a counter', () => { const c = fromPreset('Counter, 90 cm', 100, 100); expect(perchHeight(fromPreset('Small photo frame', 100, 95), [c])).toBe(c.z + c.h) })
})

describe('an outside wall with a window', () => {
  it('stays an outside wall with a garden wall against it', () => {
    const p = room(800, 400), top = p.walls[0]; p.openings.push({ id: 'v', wall: top.id, kind: 'window', pos: 200, w: 120, h: 120, sill: 90 })
    expect(solve(p).byId.get(top.id)!.between).toBe(false)
    p.nodes.push({ id: 'l1', x: 0, y: -11 }, { id: 'l2', x: 800, y: -11 }); addWall(p, 'l1', 'l2', 11, false, 100); expect(solve(p).byId.get(top.id)!.between).toBe(false)
  })
})

describe('things above one another', () => {
  it('can all be reached, but a rug or a chair under a table doesn’t get in the way', () => {
    const cab = fromPreset('Counter, 120 cm', 200, 40), plant = { ...fromPreset('Small plant', 200, 30), z: cab.h }, up = { ...fromPreset('Wall cupboard', 200, 25), z: 145 }, rug = fromPreset('Rug, 160 × 230', 200, 60)
    if (plant.z + plant.h > 144) plant.h = 40
    const l = [rug, cab, plant, up]; expect(stackAt({ x: 200, y: 30 }, l).map((i) => i.id)).toEqual([up.id, plant.id, cab.id]); expect(stackOf(plant, l).map((i) => i.id)).toEqual([up.id, plant.id, cab.id])
    expect(stackAt({ x: 250, y: 60 }, l)).toEqual([]); const t = fromPreset(CATALOG.find((c) => c.kind === 'table')!.name, 0, 0), c = fromPreset(CATALOG.find((q) => q.kind === 'chair')!.name, 0, 40); expect(stackAt({ x: 0, y: 30 }, [t, c])).toEqual([])
  })
})
describe('openings for stairs', () => {
  const up = (kind: string) => { const p = room(900, 900); p.layouts[0].items = [fromPreset(kind, 450, 450, 0, { h: 280 })]; addStorey(p, true); return p }
  const all = CATALOG.filter((x) => x.cat === 'Stairs').map((x) => x.name)
  it('have a railing with a way out', () => { for (const c of all) {
    const p = up(c), g = groundOf(p), i = storeys(p)[0].layouts[0].items[0], rails = g[1].rails; expect(rails.length, c).toBeGreaterThan(0)
    // walk up the middle, then straight on
    const way = walkLine(i).map((q) => ({ x: i.x + q.x, y: i.y + q.y })); let at = way[0], h = 0
    for (const to of way.slice(1)) for (let k = 0; k < 400 && dist(at, to) > 2; k++) { const d = dist(at, to); at = stride(g, at, { x: (to.x - at.x) / d * 2, y: (to.y - at.y) / d * 2 }, h); h = footing(g, at, h) }
    expect(h, c).toBeCloseTo(280)
    let out = 0; for (let a = 0; a < 360; a += 10) { let q = at; for (let k = 0; k < 100; k++) q = stride(g, q, { x: Math.cos(a / 57.3) * 2, y: Math.sin(a / 57.3) * 2 }, 280); if (g[1].geo.rooms.some((r) => inside(q, r.poly)) && !g[1].wells.some((w) => inside(q, w)) && footing(g, q, 280) === 280) out++ } expect(out, c).toBeGreaterThan(0)
  } })
  it('can’t be fallen into, nor can you fall off the stairs', () => { const bad: string[] = []; for (const c of all) {
    const p = up(c), g = groundOf(p); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, i = storeys(p)[0].layouts[0].items[0]
    const starts = [{ q: { x: 60, y: 60 }, h: 280 }, { q: { x: 840, y: 840 }, h: 280 }, ...g[0].steps.map((s) => ({ q: { x: s.poly.reduce((t, v) => t + v.x, 0) / s.poly.length, y: s.poly.reduce((t, v) => t + v.y, 0) / s.poly.length }, h: s.top }))]
    for (const s of starts) for (let r = 0; r < 6; r++) { let at = s.q, h = s.h, a = 0; for (let k = 0; k < 150; k++) { if (k % 25 === 0) a = r % 2 ? Math.atan2(i.y - at.y, i.x - at.x) + (rnd() - 0.5) * 2 : rnd() * 6.283; at = stride(g, at, { x: Math.cos(a) * 3, y: Math.sin(a) * 3 }, h); const n = footing(g, at, h); if (h - n > 50) bad.push(`${c} ${Math.round(at.x)},${Math.round(at.y)} from ${h}`); h = n } }
  } expect(bad).toEqual([]) }, 60000)
  it('need no railing against a wall', () => { const p = room(400, 700); p.layouts[0].items = [fromPreset('Straight stairs', 45, 300, 0, { h: 280 })]; addStorey(p, true); const l = groundOf(p)[1].rails; expect(l).toHaveLength(1); expect(Math.min(...l[0].map((q) => q.x))).toBeGreaterThan(10) })
})

describe('changing walls after they’re drawn', () => {
  const how = { reach: 12, step: 1 }, square = (p: Plan) => solve(p).walls.every((w) => Math.min(Math.abs(w.dir.x), Math.abs(w.dir.y)) < 0.001)
  const N = (p: Plan, id: string) => p.nodes.find((n) => n.id === id)!, by = (p: Plan, x: number, y: number) => p.nodes.find((n) => dist(n, { x, y }) < 0.5)!
  /** a hall wall that runs on past a wall coming down from it, a little out of line, as in a house that's been changed a lot */
  const hall = (off: number) => { const p = emptyPlan(); p.nodes = [{ id: 'l', x: 0, y: -off }, { id: 'm', x: 100, y: 0 }, { id: 'r', x: 400, y: off }, { id: 'd', x: 100, y: 200 }]; p.walls = [{ id: 'left', a: 'l', b: 'm', t: 11 }, { id: 'right', a: 'm', b: 'r', t: 11, flip: true }, { id: 'down', a: 'm', b: 'd', t: 11 }]; return p }
  const reach = (p: Plan) => Math.max(...solve(p).walls.flatMap((w) => w.quad.map((q) => Math.min(...p.walls.map((v) => toSegment(q, N(p, v.a), N(p, v.b)).d)))))
  it('no spikes where walls are nearly in line', () => { for (const off of [2, 5, 8]) for (const flip of [true, false]) { const p = hall(off); p.walls[1].flip = flip; for (const w of solve(p).walls) { const xs = w.quad.map((q) => q.x), a = Math.min(w.a.x, w.b.x), b = Math.max(w.a.x, w.b.x); expect(Math.min(...xs)).toBeGreaterThan(a - 14); expect(Math.max(...xs)).toBeLessThan(b + 14) } expect(reach(p)).toBeLessThan(16) } })
  it('sliding one leaves the others in their own line', () => {
    for (const d of [-60, -8, 8, 60]) { const p = hall(4), dir = (id: string) => { const w = p.walls.find((q) => q.id === id)!; return angleOf(sub(N(p, w.b), N(p, w.a))) }, left = dir('left'), down = dir('down'), right = dir('right'); slideWall(p, 'right', { x: 0, y: d }); expect(dir('left')).toBeCloseTo(left); expect(dir('down')).toBeCloseTo(down); expect(dir('right')).toBeCloseTo(right) }
  })
  it('an end is pulled along its own line, and joins what it meets', () => {
    const p = room(600, 400); p.nodes.push({ id: 'x', x: 200, y: 100 }, { id: 'y', x: 200, y: 250 }); p.walls.push({ id: 'in', a: 'x', b: 'y', t: 11 })
    pullEnd(p, 'in', 'b', { x: 206, y: 391 }, how); pullEnd(p, 'in', 'a', { x: 195, y: 9 }, how); expect(square(p)).toBe(true); expect(solve(p).rooms).toHaveLength(2)
    pullEnd(p, 'in', 'a', { x: 203, y: 150 }, how); expect(solve(p).rooms).toHaveLength(1); expect(N(p, p.walls.find((w) => w.id === 'in')!.a)).toMatchObject({ x: 200, y: 150 }); expect(square(p)).toBe(true)
  })
  it('a loose end can be turned, and settles on square', () => { const p = emptyPlan(); p.nodes = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 200, y: 0 }]; p.walls = [{ id: 'w', a: 'a', b: 'b', t: 11 }]; pullEnd(p, 'w', 'b', { x: 6, y: 180 }, how); expect(N(p, 'b').x).toBeCloseTo(0); expect(N(p, 'b').y).toBeCloseTo(180) })
  it('a corner stays square', () => { const p = room(400, 300), w = p.walls[0]; expect(isCorner(p, w.id, 'b')).toBe(true); pullEnd(p, w.id, 'b', { x: 470, y: -30 }, how); expect(square(p)).toBe(true); expect(solve(p).rooms[0].area).toBeCloseTo(470 * 330) })
  it('two loose walls make a corner', () => { const p = emptyPlan(); p.nodes = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 200, y: 0 }, { id: 'c', x: 300, y: 40 }, { id: 'd', x: 300, y: 300 }]; p.walls = [{ id: 'w', a: 'a', b: 'b', t: 11 }, { id: 'v', a: 'c', b: 'd', t: 11 }]; pullEnd(p, 'w', 'b', { x: 296, y: 5 }, how); expect(p.walls[0].b).toBe(p.walls[1].a); expect(N(p, p.walls[0].b)).toMatchObject({ x: 300, y: 0 }) })
  it('delete one and pull another in its place', () => {
    const p = room(400, 300), top = p.walls[0].id; p.openings.push({ id: 'o', wall: p.walls[1].id, kind: 'window', pos: 150, w: 100, h: 120, sill: 90 }); removeWalls(p, [p.walls[2].id]); expect(solve(p).rooms).toHaveLength(0); const out = solve(p).walls.map((w) => w.out)
    slideWall(p, top, { x: 0, y: 40 }); expect(square(p)).toBe(true); expect(solve(p).walls.map((w) => w.out)).toEqual(out)
    const right = p.walls[1]; pullEnd(p, right.id, 'b', { x: 400, y: 260 }, how); const c = by(p, 400, 260), l = by(p, 0, 300); addWall(p, c.id, nodeAt(p, { x: 0, y: 260 }, 1), 11); expect(solve(p).rooms).toHaveLength(1); expect(l).toBeTruthy(); expect(p.openings).toHaveLength(1)
  })
  it('walls split by one that’s gone become whole again, with their windows', () => {
    const p = room(600, 400), a = nodeAt(p, { x: 200, y: 0 }, 1), b = nodeAt(p, { x: 200, y: 400 }, 1), id = addWall(p, a, b, 11)!, late = p.walls.find((w) => { const m = solve(p).byId.get(w.id)!; return Math.abs(m.a.y) < 1 && Math.abs(m.b.y) < 1 && (m.a.x + m.b.x) / 2 > 300 })!
    p.openings.push({ id: 'o', wall: late.id, kind: 'window', pos: 200, w: 100, h: 120, sill: 90 }); const c = solve(p).openings[0].c; expect(p.walls).toHaveLength(7); removeWalls(p, [id]); expect(p.walls).toHaveLength(4); expect(solve(p).rooms).toHaveLength(1); expect(dist(solve(p).openings[0].c, c)).toBeLessThan(0.01)
  })
  it('detach one, move it, and it joins again', () => {
    const p = room(600, 400), a = nodeAt(p, { x: 200, y: 0 }, 1), b = nodeAt(p, { x: 200, y: 400 }, 1), id = addWall(p, a, b, 11)!; detachWall(p, id); expect(isLoose(p, id)).toBe(true); expect(p.walls).toHaveLength(5)
    carryWall(p, id, { x: 150, y: 3 }, how); const g = solve(p); expect(g.rooms).toHaveLength(2); expect(square(p)).toBe(true); expect(isLoose(p, id)).toBe(false); expect(g.byId.get(id)!.a.x).toBeCloseTo(350)
    fuse(p, p.nodes.map((n) => n.id), id); expect(solve(p).rooms).toHaveLength(2)
  })
  it('slid all the way to the next wall it uses up the piece in between', () => { const p = emptyPlan(); addLoop(p, ell(0, 0, 500, 400, 200, 150), 11); const g = solve(p), w = g.walls.find((q) => Math.abs(q.dir.y) < 0.01 && Math.abs(q.a.y - 250) < 1)!; slideWall(p, w.wall.id, { x: 0, y: 900 }); fuse(p, p.nodes.map((n) => n.id)); expect(square(p)).toBe(true); expect(p.walls).toHaveLength(4); expect(solve(p).rooms[0].area).toBeCloseTo(200000) })
  it('skew walls can be made straight', () => { const p = hall(4); expect(skewWalls(p)).toHaveLength(2); straighten(p); expect(skewWalls(p)).toHaveLength(0); expect(square(p)).toBe(true); expect(p.walls).toHaveLength(3) })
  it('nothing bends, whatever is pulled where', () => {
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let r = 0; r < 60; r++) {
      const p = room(600, 400); addWall(p, nodeAt(p, { x: 200, y: 0 }, 1), nodeAt(p, { x: 200, y: 400 }, 1), 11); addWall(p, nodeAt(p, { x: 200, y: 180 }, 1), nodeAt(p, { x: 600, y: 180 }, 1), 11)
      for (let k = 0; k < 5; k++) { const w = p.walls[Math.floor(rnd() * p.walls.length)], m = solve(p).byId.get(w.id)!; if (rnd() < 0.5) { const s = Math.round((rnd() - 0.5) * 300); slideWall(p, w.id, { x: -m.dir.y * s, y: m.dir.x * s }) } else { const e = rnd() < 0.5 ? 'a' : 'b', q = N(p, w[e]), t = (rnd() - 0.5) * 260; pullEnd(p, w.id, e, isCorner(p, w.id, e) ? { x: q.x + t, y: q.y + (rnd() - 0.5) * 200 } : add(q, m.dir, t), how) } fuse(p, p.nodes.map((n) => n.id), w.id)
        expect(square(p), `${r}.${k}`).toBe(true); expect(p.nodes.every((n) => Number.isFinite(n.x + n.y))).toBe(true) }
    }
  })
})

describe('curtains by furniture', () => {
  const line = [{ x: 0, y: 8 }, { x: 200, y: 8 }], face = { x: 100, y: 0 }, into = { x: 0, y: 1 }, box = (x0: number, x1: number, y0: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y0 + 60 }, { x: x0, y: y0 + 60 }]
  it('hang free when nothing is close', () => { expect(hangPast(line, 0.5, 2, 230, face, into, [{ z: 0, top: 80, feet: [box(50, 150, 30)] }])).toHaveLength(1) })
  it('never go through it', () => { for (const y0 of [0, 1, 3, 5, 9]) for (const top of [45, 90, 210, 300]) for (const p of hangPast(line, 0.5, 2, 230, face, into, [{ z: 0, top, feet: [box(50, 150, y0)] }])) { if (p.z0 < top - 0.1) for (const q of ribbon(p.line, 0.5)) expect(inside({ x: q.x, y: q.y }, box(51, 149, y0 + 0.01)), `${y0} ${top}`).toBe(false); expect(p.z1).toBeGreaterThan(p.z0) } })
  it('go on above it', () => { expect(hangPast(line, 0.5, 2, 230, face, into, [{ z: 0, top: 90, feet: [box(50, 150, 0)] }]).some((p) => p.z0 > 89 && p.z1 === 230)).toBe(true) })
})
describe('standing on things', () => {
  const shelf = fromPreset('Low bookshelf', 100, 100)
  it('a plant stands on a bookshelf, however high that is', () => { const p = fromPreset('Small plant', 110, 100); expect(p.z).not.toBe(80); expect(perchHeight(p, [shelf])).toBe(80); expect(perchHeight({ ...p, x: 400 }, [shelf])).toBeNull(); const z = perchHeight(p, [shelf])!; expect(findIssues([shelf, { ...p, w: 50, d: 42, h: 133, z }], solve(room(800, 600))).filter((i) => i.id === p.id || i.id === shelf.id).some((i) => /overlap/.test(JSON.stringify(i)))).toBe(false) })
  it('puts right one that had sunk in, and leaves the rest', () => { const p = { ...fromPreset('Small plant', 110, 100), z: 75 }, on = { ...fromPreset('Table lamp', 80, 100), z: 80 }, up = { ...fromPreset('Wall cupboard', 100, 100), z: 145 }, [a, b, c, d] = lift([shelf, p, on, up]); expect([a.z, b.z, c.z, d.z]).toEqual([0, 80, 80, 145]) })
  it('anything raised is lifted out, but not things on the floor', () => { const m = { ...fromPreset('Printer', 100, 100), z: 74 }; expect(perchHeight(m, [shelf])).toBe(80); expect(perchHeight({ ...m, z: 0 }, [shelf])).toBeNull(); expect(perchHeight({ ...m, z: 215 }, [shelf])).toBeNull() })
})
describe('lamps and bunk beds', () => {
  it('are in the list, and stay within their size', () => { for (const c of CATALOG.filter((q) => q.cat === 'Lamps' || /bunk|loft/i.test(q.name))) for (const p of partsOf({ ...c })) { const t = p.to ?? { x: p.x, y: p.y, z: p.z + p.h }; for (const q of [p, t]) { expect(Math.abs(q.x) + p.w / 2, c.name).toBeLessThan(c.w / 2 + 3); expect(Math.abs(q.y) + p.d / 2, c.name).toBeLessThan(c.d / 2 + 3) } expect(Math.max(p.z + p.h, t.z), c.name).toBeLessThan(c.h + 1) } expect(CATALOG.filter((q) => q.cat === 'Lamps').length).toBeGreaterThan(5) })
  it('has none that hang from the ceiling, but still draws the ones in older plans', () => { for (const k of CEILING) { expect(CATALOG.some((c) => c.kind === k), k).toBe(false); expect(partsOf({ ...fromPreset('Floor lamp', 0, 0), kind: k }).length).toBeGreaterThan(1) } })
})

describe('measured walls', () => {
  const run = (pts: [number, number][], flip: boolean, as?: 'in' | 'out', low?: number) => { const p = emptyPlan(); p.nodes = pts.map(([x, y], k) => ({ id: `n${k}`, x, y })); steady(p, () => { p.walls = pts.map((_, k) => ({ id: `w${k}`, a: `n${k}`, b: `n${(k + 1) % pts.length}`, t: 22, ...(flip ? { flip } : {}), ...(as ? { as } : {}), ...(low ? { low } : {}) })) }); return p }
  const L: [number, number][] = [[0, 0], [600, 0], [600, 300], [300, 300], [300, 500], [0, 500]]
  const box = (p: Plan) => { const q = solve(p).walls.flatMap((w) => w.quad); return [Math.min(...q.map((c) => c.x)), Math.min(...q.map((c) => c.y)), Math.max(...q.map((c) => c.x)), Math.max(...q.map((c) => c.y))].map((n) => Math.round(n * 10) / 10 + 0) }
  const inner = (p: Plan) => solve(p).rooms[0].edges.map((e) => Math.round(e.len * 10) / 10).sort((a, b) => a - b)
  it('typed on the inside stays the inside, and on the outside the outside', () => {
    for (const pts of [L, [...L].reverse() as typeof L]) for (const flip of [true, false]) {
      const a = run(pts, flip, 'in'); expect(inner(a)).toEqual([200, 300, 300, 300, 500, 600]); expect(box(a)).toEqual([-22, -22, 622, 522])
      const b = run(pts, flip, 'out'); expect(box(b)).toEqual([0, 0, 600, 500]); expect(inner(b)).toEqual([200, 256, 256, 300, 456, 556])
    }
  })
  it('a wall never jumps to its other side when a room closes', () => { for (const flip of [true, false]) { const p = run(L, flip); expect(box(p)).toEqual(flip === false ? [-22, -22, 622, 522] : [0, 0, 600, 500]) } })
  it('garden walls round a house become house walls, standing where they stood', () => {
    for (const flip of [true, false]) {
      const p = run(L, flip, undefined, 180), was = box(p); expect(solve(p).rooms.length).toBe(0)
      expect(joinedTo(p, 'w0', true).length).toBe(6); makeKind(p, joinedTo(p, 'w0', true), 'in', 22)
      expect(solve(p).rooms.length).toBe(1); expect(box(p)).toEqual(was); const wide = inner(p); for (const w of p.walls) w.t = 11; expect(inner(p)).toEqual(wide); expect(p.walls.every((w) => w.t === 11 && !w.low)).toBe(true)
    }
  })
  it('with inside walls joined on: all of it stays where it stands', () => {
    for (const flip of [true, false]) for (const pick of [1, 5]) {
      const p = run([[0, 0], [600, 0], [600, 500], [0, 500]], flip, undefined, 180), join = (a: Pt, b: Pt) => addWall(p, nodeAt(p, a, 0.5), nodeAt(p, b, 0.5), 11)
      join({ x: 250, y: 0 }, { x: 250, y: 500 }); join({ x: 250, y: 200 }, { x: 600, y: 200 })
      p.openings = [{ id: 'd', wall: p.walls.find((w) => w.low)!.id, kind: 'door', pos: 100, w: 81, h: 203, sill: 0 }]; const at = solve(p).openings[0].c, was = box(p), out = p.walls.filter((w) => w.low).map((w) => w.id), before = new Set(solve(p).walls.map((w) => [Math.min(...w.quad.map((c) => c.x)), Math.min(...w.quad.map((c) => c.y)), Math.max(...w.quad.map((c) => c.x)), Math.max(...w.quad.map((c) => c.y))].map((n) => Math.round(n)).join()))
      expect(solve(p).rooms.length).toBe(0); if (pick === 1) makeKind(p, out, 'in', 22); else for (const id of out) makeKind(p, [id], 'in', 22)
      const g = solve(p); expect(g.rooms.length).toBe(3); expect(box(p)).toEqual(was); expect(dist(g.openings[0].c, at)).toBeLessThan(22.1); const walls = (q: Plan) => solve(q).walls.map((w) => [Math.min(...w.quad.map((c) => c.x)), Math.min(...w.quad.map((c) => c.y)), Math.max(...w.quad.map((c) => c.x)), Math.max(...w.quad.map((c) => c.y))].map((n) => Math.round(n)).join()).sort(); expect(solve(p).walls.every((w) => Math.min(Math.abs(w.dir.x), Math.abs(w.dir.y)) < 1e-6)).toBe(true); for (const k of walls(p)) expect(before.has(k) || k.split(',').some((_, n) => [...before].some((m) => { const c = m.split(','); return c[n] === k.split(',')[n] && c[(n + 2) % 4] === k.split(',')[(n + 2) % 4] }))).toBe(true)
      // 11 of wall between the two on the left and right, 44 round the outside when it was drawn along that
      const w = flip ? 556 : 600, h = flip ? 456 : 500; expect(Math.round(g.rooms.reduce((n, r) => n + r.area, 0))).toBeCloseTo(w * h - 11 * h - 11 * (g.rooms.map((r) => { const xs = r.poly.map((q) => q.x); return [Math.min(...xs), Math.max(...xs) - Math.min(...xs)] }).sort((a, b) => b[0] - a[0])[0][1]), -1)
    }
  })
  it('a corner of two walls has no gap in it, whichever sides their thickness is on', () => {
    for (const f1 of [true, false]) for (const f2 of [true, false]) for (const top of [30, 60, 110, 160]) for (const far of [0, 5, 9]) {
      const p = run([[0, 0], [200, 0], [200, 300], [0, 300]], false), join = (a: Pt, b: Pt, f: boolean) => { let id = ''; steady(p, () => { id = addWall(p, nodeAt(p, a, 0.5), nodeAt(p, b, 0.5), 11, f)! }); return id }
      const h = join({ x: 0, y: 126 }, { x: 110, y: 126 }, f1); join({ x: top, y: 0 }, { x: 110 - far, y: 126 }, f2)
      const whole = (n: number) => { const g = solve(p), c = { x: 110 - far, y: n }, hit = (q: Pt) => g.rooms.some((r) => inside(q, r.poly)) || g.walls.some((w) => inside(q, w.quad)); expect(g.rooms.length).toBe(2); expect(p.walls.length).toBe(8); for (let k = 0; k < 360; k += 7) for (const d of [2, 5, 9, 14]) expect(hit({ x: c.x + d * Math.cos(k), y: c.y + d * Math.sin(k) })).toBe(true) }
      whole(126); slideWall(p, h, { x: 0, y: 25 }); steady(p, () => fuse(p, p.nodes.map((n) => n.id), h)); expect(p.walls.length).toBe(8)
    }
  })
  it('each side of a wall has its own size, and either can be set', () => {
    const p = run(L, false, 'in'); expect(facesOf(solve(p), 'w0').map((f) => Math.round(f.len))).toEqual([600, 644]); expect(facesOf(solve(p), 'w2').map((f) => Math.round(f.len))).toEqual([300, 300])
    const out = facesOf(solve(p), 'w0')[1].len; stretchWall(p, 'w0', 700 - out); expect(facesOf(solve(p), 'w0').map((f) => Math.round(f.len))).toEqual([656, 700])
  })
  it('curtains hang inside, whichever way the walls were drawn', () => {
    for (const low of [undefined, 180]) for (const flip of [true, false]) {
      const p = run(L, flip, undefined, low); p.openings = [{ id: 'o', wall: 'w0', kind: 'window', pos: 300, w: 120, h: 120, sill: 40, curtain: { style: 'curtain', open: 0.5 } }]
      const g = solve(p), y = track(g.openings[0], p.openings[0].curtain!)[0].y; expect(y).toBeCloseTo(flip && low ? 30 : solve(p).walls[0].a.y + 8, 0); expect(y).toBeGreaterThan(5)
    }
  })
})

describe('looking for updates', () => {
  it('says what went wrong, and only blames the connection when it might be that', () => {
    expect(whyNot('None of the fallback platforms `["darwin-aarch64-app", "darwin-aarch64"]` were found in the response `platforms` object')).toContain('still being prepared')
    expect(whyNot('the platform `windows-x86_64` was not found in the response `platforms` object')).toContain('still being prepared')
    expect(whyNot(new Error('error sending request for url'))).toContain('connection')
  })
})
