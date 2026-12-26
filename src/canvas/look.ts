/** The plan's own colours. Written out in full, not as CSS variables, so an exported picture has them too. */
export interface Look { bg: string; grid: string; wall: string; wallEdge: string; ink: string; soft: string; tape: string; tapeInk: string; bad: string; pick: string; halo: string; glass: string }
export const LOOKS_2D: Record<'dark' | 'light', Look> = {
  dark: { bg: '#21252c', grid: '#343a44', wall: '#e9ebef', wallEdge: '#15181d', ink: '#e9ebef', soft: '#868c96', tape: '#f6c945', tapeInk: '#23262c', bad: '#f0533f', pick: '#f6c945', halo: '#23262c', glass: '#8fb0bd' },
  light: { bg: '#f1f2f3', grid: '#dcdee1', wall: '#30343b', wallEdge: '#ffffff', ink: '#23262c', soft: '#6c727b', tape: '#f6c945', tapeInk: '#23262c', bad: '#d13a28', pick: '#23262c', halo: '#ffffff', glass: '#8fb0bd' },
}
