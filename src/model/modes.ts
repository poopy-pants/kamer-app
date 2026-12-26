import type { Item, Opening, Plan, Preset, Storey, Tool } from './types'
import type { Issue } from './fit'
import { isStairs } from './stairs'
import { canHang } from './curtains'

/** What you're busy with: everything, only the building, or only what goes in it. */
export type Mode = 'all' | 'build' | 'furnish'
export const MODES: { id: Mode; name: string; hint: string }[] = [
  { id: 'all', name: 'Everything', hint: 'Walls and furniture together' },
  { id: 'build', name: 'Structure', hint: 'Only the building. The furniture is hidden.' },
  { id: 'furnish', name: 'Furniture', hint: 'Only the furniture. The building stays put.' },
]
/** Stairs and pillars belong to the building, though they're placed like furniture. */
export const isStructure = (i: Pick<Item | Preset, 'kind' | 'name'>) => isStairs(i.kind) || i.kind === 'pillar' || i.kind === 'column' || i.name === 'Square pillar'
export const mayItem = (m: Mode, i: Pick<Item | Preset, 'kind' | 'name'>) => m === 'all' || isStructure(i) === (m === 'build')
/** Windows can be chosen while furnishing, for their curtains. */
export const mayOpening = (m: Mode, o: Pick<Opening, 'kind'>) => m !== 'furnish' || canHang(o)
export const mayTool = (m: Mode, t: Tool) => (m !== 'furnish' || t === 'select' || t === 'tape' || t === 'kitchen' || t === 'zone') && (m !== 'build' || t !== 'kitchen')
/** The furniture shown faintly behind the building you're working on. */
export const ghosts = (m: Mode, on: boolean, items: Item[]) => (m === 'build' && on ? items.filter((i) => !isStructure(i)) : [])
/** In Structure mode only what the building runs into matters, not how the furniture stands among itself. */
export function issuesIn(m: Mode, issues: Issue[], items: Item[]) {
  if (m !== 'build') return issues
  const built = new Set(items.filter(isStructure).map((i) => i.id))
  return issues.filter((i) => !i.other || built.has(i.id) || built.has(i.other))
}
/** What you can work with: all of it, except the furniture while you work on the building. */
export const seen = (m: Mode, items: Item[]) => (m === 'build' ? items.filter(isStructure) : items)
const bare = <T extends Pick<Storey, 'openings' | 'layouts'>>(s: T): T => ({ ...s, openings: s.openings.map(({ curtain: _, ...o }) => o), layouts: s.layouts.map((l) => ({ ...l, items: l.items.filter(isStructure) })) })
/** The plan as this mode shows it. Only for drawing: never save this one. */
export const seenPlan = (m: Mode, p: Plan): Plan => (m === 'build' ? { ...bare(p), others: p.others?.map(bare) } : p)
