/** All sizes are in centimetres. The plan's y axis points down the screen; angles are in degrees, clockwise. */
export interface Pt { x: number; y: number }
export interface PlanNode extends Pt { id: string }
/** The line from a to b is the face you'd hold a tape measure against. The thickness goes to the side away from the room. */
export interface Wall { id: string; a: string; b: string; t: number; flip?: boolean
  /** a curved wall: how far it bows out, as a part of the straight distance between its ends. Positive is to the right, going from a to b. Half is a semicircle. */
  bend?: number
  /** paint on the right and left sides, going from a to b, when it isn't the room's */
  paintR?: string; paintL?: string
  /** a wall in the garden: how high it is, in cm. It stands on the ground outside and makes no room. */
  low?: number
  /** drawn and not part of a room yet: its line was measured along what will be the inside or the outside. Gone once a room settles it. */
  as?: 'in' | 'out'
  /** its thickness stays on the side flip says, also when that's the side the room is on */
  held?: boolean }
export type OpeningKind = 'door' | 'double' | 'sliding' | 'arch' | 'window'
/** open: 0 is closed, 1 is all the way open. long: down to the floor. */
export interface Curtain { style: 'curtain' | 'sheer' | 'blind' | 'slats'; color?: string; open: number; long?: boolean }
export interface Opening {
  id: string; wall: string; kind: OpeningKind
  /** centre of the opening, from the wall's a end */
  pos: number; w: number; h: number; sill: number
  hinge?: boolean; swing?: boolean; color?: string; curtain?: Curtain
}
/** walnut is from the first version, which had no colours to choose: it's shown as dark planks. */
export type Floor = 'oak' | 'walnut' | 'herringbone' | 'parquet' | 'laminate' | 'deck' | 'tile' | 'brick' | 'hex' | 'checker' | 'marble' | 'stone' | 'terrazzo' | 'concrete' | 'carpet' | 'vinyl' | 'grass' | 'paver' | 'cobble' | 'gravel' | 'tar' | 'soil' | 'bark' | 'sand' | 'water'
/** What's left out is the material's own: see floors.ts */
export interface FloorLook { floor: Floor; color?: string; size?: number; turn?: number; grout?: string }
/** A room's name and floor stick to whichever room holds this point. */
export interface RoomMeta extends Pt, FloorLook { id: string; name: string; paint?: string }
export interface Item extends Pt {
  id: string; kind: string; name: string
  w: number; d: number; h: number; z: number; rot: number; color: string
  flip?: boolean; locked?: boolean
  /** it's meant to be like this: no warnings about it */
  fine?: boolean
  /** other items this one has been told to go under, or on top of */
  under?: string[]; over?: string[]
  /** a table: how far its chairs are pushed in under it, in cm */
  tuck?: number
  /** items with the same group are chosen and moved together */
  group?: string
  /** stairs only */
  steps?: number; open?: boolean; rail?: 'left' | 'right' | 'both'
  /** a wall up to the ceiling along the stairs */
  wall?: 'left' | 'right' | 'both'
  /** a picture: what's in the frame */
  pic?: string
}
/** A piece of ground outside: a driveway, a lawn. Its corners in order; round: how much they're rounded off; kerb: the colour of its edging. */
export interface Yard extends FloorLook { id: string; name: string; pts: Pt[]; round?: number; kerb?: string
  /** as high as the house's own floor, with steps down along these sides (counted from the first corner) */
  raised?: boolean; steps?: number[]
  /** its own height above the garden, in cm, when it isn't level with the house; and how many steps go down, when that's been chosen */
  high?: number; count?: number }
/** A part of an open room with a name of its own: the kitchen end of a lounge. It can have its own floor. */
export interface Zone extends Partial<FloorLook> { id: string; name: string; pts: Pt[]; round?: number }
export interface Layout { id: string; name: string; items: Item[] }
/** A photo or drawing of a floor plan, laid under the plan to trace. x and y are its middle. */
export interface Trace extends Pt { img: string; w: number; h: number; rot: number; op: number; locked?: boolean; in3d?: boolean }
export interface Storey { id: string; level: number; name: string; wallH: number; nodes: PlanNode[]; walls: Wall[]; openings: Opening[]; rooms: RoomMeta[]; layouts: Layout[]; active: string; trace?: Trace; zones?: Zone[] }
export interface Plan {
  v: 1; id: string; name: string; updated: number; wallH: number
  nodes: PlanNode[]; walls: Wall[]; openings: Opening[]; rooms: RoomMeta[]
  layouts: Layout[]; active: string
  trace?: Trace
  zones?: Zone[]
  /** the ground around the house, the lowest first */
  yard?: Yard[]
  /** how far the ground is below the floor, in cm, when there's a raised patio */
  raise?: number
  /** the outside of the house */
  outer?: string
  /** which floor the walls above belong to, and the floors not in view: see storeys.ts */
  floor?: { id: string; level: number; name: string }; others?: Storey[]
}
export interface Preset { id: string; kind: string; name: string; w: number; d: number; h: number; z?: number; color: string; cat: string; tags?: string; custom?: boolean; opt?: Pick<Item, 'flip' | 'steps' | 'open' | 'rail' | 'wall' | 'pic'> }
export type Tool = 'select' | 'wall' | 'room' | 'door' | 'window' | 'tape' | 'scale' | 'yard' | 'zone' | 'kitchen'
export type Unit = 'cm' | 'm' | 'mm' | 'ft'
export type Sel = { type: 'item' | 'wall' | 'opening' | 'room' | 'trace' | 'storey' | 'yard' | 'zone'; ids: string[] } | null
export const uid = () => Math.random().toString(36).slice(2, 10)
