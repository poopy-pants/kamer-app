import type { ReactNode } from 'react'
import { CURTAINS } from '../model/curtains'
import { DOOR, FRAME } from '../model/paint'
import type { WallKind } from '../model/joints'
import type { Curtain, OpeningKind } from '../model/types'

/** Choose by how it looks: a small picture for each. */
export function Looks<T extends string>({ label, list, value, cols = 3, tall = 52, onSet }: { label: string; list: { id: T; name: string; pic: ReactNode }[]; value: T; cols?: number; tall?: number; onSet: (id: T) => void }) {
  return <div role="radiogroup" aria-label={label}><span className="lab">{label}</span><div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{list.map((o) => <button key={o.id} role="radio" aria-checked={o.id === value} className="flex flex-col justify-start rounded-[12px] p-1 text-center text-[11px] leading-tight hover:bg-hover [&>span]:w-full" style={o.id === value ? { boxShadow: 'inset 0 0 0 2px var(--tape)' } : undefined} onClick={() => { if (o.id !== value) onSet(o.id) }}>
    <span className="mb-1 grid place-items-center rounded-[9px] p-1.5" style={{ background: 'var(--thumb)', height: tall }}>{o.pic}</span><span>{o.name}</span>
  </button>)}</div></div>
}
const LINE = '#4b5058', GLASS = '#a9cbd6'
const Svg = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 48 40" className="h-full w-full" fill="none" stroke={LINE} strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" aria-hidden>{children}</svg>

export const OPENINGS: { id: OpeningKind; name: string; pic: ReactNode }[] = [
  { id: 'door', name: 'Door', pic: <Svg><path d="M15 38V3h18v35" /><path d="M17 38V5h14v33z" fill={DOOR} /><circle cx={28.500} cy={22} r={1.1} fill={LINE} stroke="none" /></Svg> },
  { id: 'double', name: 'Double door', pic: <Svg><path d="M8 38V3h32v35" /><path d="M10 38V5h14v33zM24 38V5h14v33z" fill={DOOR} /><circle cx={21.500} cy={22} r={1.1} fill={LINE} stroke="none" /><circle cx={26.500} cy={22} r={1.1} fill={LINE} stroke="none" /></Svg> },
  { id: 'sliding', name: 'Sliding door', pic: <Svg><path d="M5 5h38v33H5z" fill={FRAME} /><path d="M7.500 7.500h15v28h-15zM25.500 7.500h15v28h-15z" fill={GLASS} /><path d="M11 21.500h7m-2.500-2.500 2.500 2.500-2.500 2.500" /></Svg> },
  { id: 'arch', name: 'Open doorway', pic: <Svg><path d="M5 3h38v35H33V9H15v29H5z" fill="#f4f2ec" /></Svg> },
  { id: 'window', name: 'Window', pic: <Svg><path d="M7 7h34v25H7z" fill={FRAME} /><path d="M9.500 9.500h13v20h-13zM25.500 9.500h13v20h-13z" fill={GLASS} /><path d="M4.500 34h39" strokeWidth={2.4} /></Svg> },
]
/** Seen from above and a little from the front: how thick and how high. */
const block = (w: number, h: number) => <><path d={`M6 ${36 - h}h${36 - w}l${w * 0.7} ${-w * 0.6}H${6 + w * 0.7}z`} fill="#ffffff" /><path d={`M6 ${36 - h}h${36 - w}v${h}H6z`} fill="#e6e2d8" /><path d={`M${42 - w} ${36 - h}l${w * 0.7} ${-w * 0.6}v${h}l${-w * 0.7} ${w * 0.6}z`} fill="#c9c4b8" /></>
export const WALL_KINDS: { id: WallKind; name: string; pic: ReactNode }[] = [{ id: 'in', name: 'Wall', pic: <Svg>{block(6, 27)}</Svg> }, { id: 'yard', name: 'Garden wall', pic: <Svg>{block(11, 12)}<path d="M4 38.500q2-5 4 0q2-6 4 0M36 38.500q2-5 4 0" stroke="#6d8c57" /></Svg> }]
const Pane = ({ children }: { children?: ReactNode }) => <Svg><path d="M8 6h32v28H8z" fill={GLASS} /><path d="M24 6v28" />{children}</Svg>
const folds = (x: number, w: number, n: number) => Array.from({ length: n - 1 }, (_, k) => `M${x + (w * (k + 1)) / n} 6V36`).join('')
const HANGS: Record<Curtain['style'], ReactNode> = {
  curtain: <Pane><path d="M5 5h12v32H5zM31 5h12v32H31z" fill="#c9b8a8" /><path d={folds(5, 12, 4) + folds(31, 12, 4)} strokeWidth={0.8} /><path d="M3 4.500h42" strokeWidth={2.4} /></Pane>,
  sheer: <Pane><path d="M5 5h17v32H5zM26 5h17v32H26z" fill="#ffffff" fillOpacity={0.72} strokeOpacity={0.5} /><path d={folds(5, 17, 6) + folds(26, 17, 6)} strokeWidth={0.7} strokeOpacity={0.5} /><path d="M3 4.500h42" strokeWidth={2.4} /></Pane>,
  blind: <Pane><path d="M7 5h34v16H7z" fill="#e9e2d4" /><path d="M6 5h36" strokeWidth={3.4} /><path d="M24 21v5" /></Pane>,
  slats: <Pane><path d="M7 5h34v20H7z" fill="#e9e2d4" stroke="none" /><path d="M7 5h34M7 9h34M7 13h34M7 17h34M7 21h34M7 25h34" /></Pane>,
}
export const HANGINGS: { id: Curtain['style'] | ''; name: string; pic: ReactNode }[] = [{ id: '', name: 'None', pic: <Pane /> }, ...CURTAINS.map((c) => ({ id: c.style, name: c.name, pic: HANGS[c.style] }))]

const steps = 'M4 37V31h10v-6h10v-6h10v-6h10v24z'
export const SIDES: { id: '' | 'rail' | 'wall'; name: string; pic: ReactNode }[] = [
  { id: '', name: 'Open', pic: <Svg><path d={steps} fill="#c79a66" /></Svg> },
  { id: 'rail', name: 'Railing', pic: <Svg><path d={steps} fill="#c79a66" /><path d="M9 31V17M19 25V11M29 19V5.500M39 13V3" /><path d="M7 18.500 33 3" strokeWidth={2.4} /></Svg> },
  { id: 'wall', name: 'Wall', pic: <Svg><path d={steps} fill="#c79a66" /><path d="M4 3h40v34H4z" fill="#f4f2ec" fillOpacity={0.78} /></Svg> },
]
