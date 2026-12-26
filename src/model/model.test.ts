import { describe, expect, it } from 'vitest'
import { chairsAt, isTable, mostSeats, seatFor, seatsOf, tuckMost } from './seats'
import { fitRoom } from './beside'
import { addLoop, addRound, addWall, bendWall, closeGap, gapAt, slot, aimWall, nodeAt, setRoom, slideWall, stretchWall } from './edit'
import { dist, solve } from './geometry'
import { mend, emptyPlan, ell, examplePlan, fromPreset, isPlan, rect } from './plans'
import { backToWall, drawOrder, findIssues, findTight, gaps, magnet, putOver, putUnder } from './fit'
import { fmt, parse } from './units'
import { CATALOG, others } from './catalog'
import { partsOf } from './parts'
import { CATALOG as ALL } from './catalog'
import type { Geo } from './geometry'
import type { Item, Pt } from './types'
import { inside } from './geometry'
import { fitKitchen, sidesOf, swapUnit, UNITS, WISHES } from './kitchen'
import { answer, work } from './calc'
import { labelSpot } from './labels'
import { areaOf, boxOf, dropOf, farSide, stepsDown, topOf, GROUND, heart, newYard, outline, resizeBox, yardsOf } from './yard'
import { shopping, table } from './list'
import { ghosts, issuesIn, isStructure, mayItem, mayOpening, mayTool, seenPlan } from './modes'
import { forRoom, kindOf, missing, ROOM_NAMES } from './rooms'
import { drapes, track } from './curtains'
import { stairPlan, STAIRS, stairWalls, stepsOf, walkLine } from './stairs'
import { finishOf, MATERIALS, pieceOf } from './floors'
import { wallColour } from './paint'
import { blocked, footing, groundOf, stride } from './walk'
import { addStorey, below, duplicateStorey, moveStorey, elevation, goTo, here, removeStorey, rescale, stairwells, storeys } from './storeys'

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
  it('lists the furniture once each, safely', () => {
    const p = room(); p.layouts[0].items = [fromPreset('Dining chair', 100, 100), fromPreset('Dining chair', 200, 100), fromPreset('Straight stairs', 300, 200), { ...fromPreset('Armchair', 100, 200), name: '=1+1, "x"' }]
    const l = shopping(p); expect(l).toHaveLength(2); expect(l.find((q) => q.name === 'Dining chair')!.count).toBe(2); expect(table(l, ',', String, 'cm')).toContain('"\'=1+1, ""x"""')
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
  it('is quick enough to drag', () => { const p = emptyPlan(); for (let k = 0; k < 12; k++) addLoop(p, rect((k % 4) * 411, Math.floor(k / 4) * 311, 400, 300), 11); const t = performance.now(); for (let k = 0; k < 20; k++) solve(p); expect((performance.now() - t) / 20).toBeLessThan(16) })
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
