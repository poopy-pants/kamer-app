import type { Plan } from './types'
import { inside } from './geometry'
import type { Geo, WallGeo } from './geometry'

export const PLASTER = '#f3f1ec', DOOR = '#c9a57a', FRAME = '#4b5058'
export const PAINTS = ['#f3f1ec', '#e4ddd0', '#d8cbb8', '#c9b8a8', '#d9b8a6', '#c98f7a', '#b5654a', '#e3c987', '#c9d2bb', '#8fa38a', '#5c7a6a', '#c3d3dc', '#8fa9c0', '#4f6f8f', '#33475b', '#b9a9c4', '#b9bcbc', '#6f7479', '#33373c']
const HEX = /^#[0-9a-f]{6}$/i
export const hex = (c: string | undefined, or: string) => (c && HEX.test(c) ? c : or)

/** What a side of a wall is painted: its own colour, or the room's, or the outside of the house. Side 1 is to the right, going from a to b. */
export function wallColour(geo: Geo, plan: Pick<Plan, 'outer'>, w: WallGeo, side: 1 | -1): { c: string; room: boolean } {
  const own = side === 1 ? w.wall.paintR : w.wall.paintL
  let room = geo.rooms.find((r) => r.edges.some((e) => e.wall === w.wall.id && (e.forward ? 1 : -1) === side))
  // a wall that sticks out into a room has that room on both sides
  if (!room && !geo.rooms.some((r) => r.edges.some((e) => e.wall === w.wall.id))) room = geo.rooms.find((r) => inside({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, r.poly))
  return room ? { c: hex(own, hex(room.paint, PLASTER)), room: true } : { c: hex(own, hex(plan.outer, PLASTER)), room: false }
}
/** The side of a wall that a room is on. */
export const sideIn = (geo: Geo, wall: string, room: string): 1 | -1 => (geo.rooms.find((r) => r.key === room)?.edges.find((e) => e.wall === wall)?.forward ? 1 : -1)
