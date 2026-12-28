/** The pictures that can hang in a frame, drawn for Kamer: flat shapes, back to front. */
export interface Ink { d: string; fill?: string; line?: string; w?: number }
export interface Pic { id: string; name: string; w: number; h: number; base: string; ink: Ink[] }
const c = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${r * 2} 0a${r} ${ry} 0 1 0 ${-r * 2} 0Z`
const leaf = (x: number, y: number, len: number, wide: number, deg: number) => { const a = (deg * Math.PI) / 180, u = { x: Math.sin(a), y: -Math.cos(a) }, v = { x: -u.y, y: u.x }, p = (l: number, s: number) => `${(x + u.x * l + v.x * s).toFixed(1)} ${(y + u.y * l + v.y * s).toFixed(1)}`; return `M${p(0, 0)}Q${p(len * 0.45, wide)} ${p(len, 0)}Q${p(len * 0.45, -wide)} ${p(0, 0)}Z` }

export const PICS: Pic[] = [
  { id: 'woman', name: 'Woman in green', w: 70, h: 100, base: '#dcae93', ink: [
    { d: c(35, 46, 27), fill: '#e9c9a6' }, { d: 'M17 48Q14 16 36 15Q58 16 54 50Q56 68 51 74L19 74Q14 66 17 48Z', fill: '#3a2a2a' },
    { d: 'M4 100Q6 77 27 73L43 73Q64 77 66 100Z', fill: '#3f6b57' }, { d: 'M28 58L28 74Q35 83 42 74L42 58Z', fill: '#b9785a' }, { d: 'M22 42Q22 25 35 25Q48 25 48 42Q47 62 35 65Q23 62 22 42Z', fill: '#cf8f6d' },
    { d: 'M21 44Q20 22 36 21Q50 22 49 44Q46 33 38 29Q30 38 21 44Z', fill: '#3a2a2a' }, { d: 'M26 44q3 -2.4 6 0M38 44q3 -2.4 6 0', line: '#3a2a2a', w: 1.3 }, { d: 'M35 45L33.6 52L36 52.4', line: '#a5664a', w: 1.1 }, { d: 'M31 57.6Q35 55.8 39 57.6Q35 61 31 57.6Z', fill: '#a8443c' }, { d: c(21.6, 55, 1.8) + c(48.4, 55, 1.8), fill: '#e2b04a' } ] },
  { id: 'man', name: 'Man with a hat', w: 70, h: 100, base: '#6d8a96', ink: [
    { d: 'M0 62Q30 52 70 66L70 100L0 100Z', fill: '#577382' }, { d: 'M3 100Q6 78 26 74L44 74Q64 78 67 100Z', fill: '#2f3a4c' }, { d: 'M28 60L28 76L35 85L42 76L42 60Z', fill: '#8a5a41' }, { d: 'M26 75L35 85L44 75L48 80L35 98L22 80Z', fill: '#ece4d4' },
    { d: 'M22 40L48 40Q49 64 35 68Q21 64 22 40Z', fill: '#a87052' }, { d: 'M22 50Q23 66 35 70Q47 66 48 50Q44 56 35 55Q26 56 22 50Z', fill: '#2c2524' }, { d: 'M31 60Q35 58.6 39 60Q35 62.4 31 60Z', fill: '#c98c78' }, { d: 'M25.5 46h6M38.5 46h6', line: '#2c2524', w: 1.5 }, { d: 'M35 46L33.4 53L36.4 53.2', line: '#7f4f38', w: 1.1 },
    { d: 'M10 39Q35 31 60 39Q35 45 10 39Z', fill: '#c9973f' }, { d: 'M21 37Q22 17 30 19Q35 22 40 19Q48 17 49 37Q35 41 21 37Z', fill: '#d9a94e' }, { d: 'M21 34Q35 39 49 34L49 38Q35 42 21 38Z', fill: '#7a3b2c' } ] },
  { id: 'dog', name: 'Good dog', w: 70, h: 90, base: '#e3b84f', ink: [
    { d: 'M12 90Q12 66 26 60L44 60Q58 66 58 90Z', fill: '#8a5a3a' }, { d: 'M27 66Q35 90 43 66Z', fill: '#f0e6d6' }, { d: 'M18 30Q20 16 35 16Q50 16 52 30Q54 52 45 60Q35 68 25 60Q16 52 18 30Z', fill: '#9c6843' },
    { d: 'M20 22Q8 22 8 44Q10 56 17 52Q22 40 24 24Z', fill: '#5d3a26' }, { d: 'M50 22Q62 22 62 44Q60 56 53 52Q48 40 46 24Z', fill: '#5d3a26' }, { d: 'M31 17Q35 34 33 42Q26 46 26 54Q28 64 35 64Q42 64 44 54Q44 46 37 42Q35 34 39 17Z', fill: '#f0e6d6' },
    { d: c(27, 37, 2.6) + c(43, 37, 2.6), fill: '#241a16' }, { d: 'M30 47Q35 44.6 40 47Q39 52 35 53Q31 52 30 47Z', fill: '#241a16' }, { d: 'M35 53L35 57M29 57Q32 60 35 57Q38 60 41 57', line: '#241a16', w: 1.2 }, { d: 'M22 63Q35 71 48 63L49 68Q35 76 21 68Z', fill: '#b8432f' } ] },
  { id: 'hills', name: 'Mountains at dusk', w: 100, h: 70, base: '#f1c9a0', ink: [
    { d: c(68, 25, 8), fill: '#f7ebcf' }, { d: 'M0 38L14 25L24 32L40 14L54 30L64 23L82 36L100 27L100 70L0 70Z', fill: '#c98876' }, { d: 'M0 46L18 36L34 46L52 34L72 47L88 39L100 45L100 70L0 70Z', fill: '#8f5f6b' }, { d: 'M0 55Q22 44 46 54T100 52L100 70L0 70Z', fill: '#4f4a63' }, { d: 'M0 64Q30 55 60 63T100 61L100 70L0 70Z', fill: '#2d3246' } ] },
  { id: 'sea', name: 'Boats at sea', w: 100, h: 68, base: '#bcd6da', ink: [
    { d: 'M0 13Q24 8 46 13T100 10L100 21Q60 25 0 20Z', fill: '#dbe7e4' }, { d: 'M0 34L100 34L100 68L0 68Z', fill: '#3d7f8c' }, { d: 'M0 34L100 34L100 40Q50 43 0 40Z', fill: '#5b9aa2' }, { d: 'M0 55Q26 49 52 55T100 54L100 68L0 68Z', fill: '#2a6472' }, { d: 'M62 34Q74 25 100 27L100 34Z', fill: '#7d9a86' },
    { d: 'M33 15L33 42L18 42Z', fill: '#f5efe2' }, { d: 'M35 20L35 42L46 42Z', fill: '#d8674b' }, { d: 'M15 44L50 44L45 50L21 50Z', fill: '#5a3a2c' }, { d: 'M73 28L73 40L66 40Z', fill: '#f5efe2' }, { d: 'M74.5 30L74.5 40L80 40Z', fill: '#f5efe2' }, { d: 'M65 41L82 41L79 44L68 44Z', fill: '#3a4750' }, { d: 'M8 60h14M58 60h16M84 50h10M54 48h9', line: '#8fbcc0', w: 1.1 } ] },
  { id: 'windmill', name: 'Karoo windmill', w: 100, h: 70, base: '#e8d3a8', ink: [
    { d: c(24, 22, 9), fill: '#e2854f' }, { d: 'M0 44L20 43L26 34L48 34L54 43L78 42L84 37L100 37L100 70L0 70Z', fill: '#a9866f' }, { d: 'M0 48Q40 43 100 48L100 70L0 70Z', fill: '#c99b58' }, { d: 'M0 60Q40 52 100 60L100 70L0 70Z', fill: '#a8743c' },
    { d: 'M68 60L73 24L78 60M69.5 50h7M70.6 41h4.8M69.5 50L75.4 41M76.5 50L70.6 41', line: '#3d3a3a', w: 1.1 }, { d: Array.from({ length: 10 }, (_, k) => leaf(73, 22, 11, 2.2, k * 36)).join(''), fill: '#4a4a4c' }, { d: 'M73 22L88 20L88 25Z', fill: '#b0472f' }, { d: c(73, 22, 1.8), fill: '#e8d3a8' }, { d: 'M54 60L64 60L63 55L55 55Z', fill: '#6f7f84' } ] },
  { id: 'protea', name: 'Protea', w: 70, h: 100, base: '#efe8da', ink: [
    { d: 'M35 98Q33 76 35 52', line: '#5d6b45', w: 2.6 }, { d: leaf(35, 88, 30, 8, -52) + leaf(35, 80, 30, 8, 54) + leaf(35, 71, 24, 7, -62) + leaf(35, 66, 22, 7, 64), fill: '#7c9365' }, { d: [-74, -50, -26, 26, 50, 74].map((a) => leaf(35, 58, 34, 7.5, a)).join(''), fill: '#d98a90' }, { d: [-60, -38, -14, 14, 38, 60].map((a) => leaf(35, 59, 34, 7, a)).join(''), fill: '#c65c6d' }, { d: [-24, 0, 24].map((a) => leaf(35, 60, 34, 7, a)).join(''), fill: '#e2a3a2' }, { d: 'M22 48Q35 26 48 48Q46 62 35 63Q24 62 22 48Z', fill: '#f3dcc8' }, { d: 'M27 57L29 43M31 59L32.5 39M35 60L35 38M39 59L37.5 39M43 57L41 43', line: '#b8788a', w: 1 } ] },
  { id: 'leaves', name: 'Leaf print', w: 60, h: 90, base: '#f2efe6', ink: [
    { d: 'M30 84Q28 50 32 12', line: '#46614b', w: 1.6 }, { d: [70, 58, 46, 34].map((y, k) => leaf(30, y, 27 - k * 3, 6.4 - k * 0.5, -56) + leaf(30, y - 5, 27 - k * 3, 6.4 - k * 0.5, 58)).join('') + leaf(32, 20, 15, 4, 4), fill: '#5f8465' }, { d: [70, 58, 46, 34].map((y) => `M30 ${y}l-17 -11.5M30 ${y - 5}l17 -10.6`).join(''), line: '#a9c0a4', w: 0.7 } ] },
  { id: 'shapes', name: 'Shapes', w: 70, h: 100, base: '#efe6d6', ink: [
    { d: c(46, 27, 17), fill: '#d8694a' }, { d: 'M8 58A24 24 0 0 1 56 58Z', fill: '#2f4a5f' }, { d: 'M14 58L62 58L62 66L14 66Z', fill: '#dba84a' }, { d: 'M20 92A17 17 0 0 1 54 92Z', fill: '#7d9a86' }, { d: 'M12 14L12 44M17 14L17 44M22 14L22 44', line: '#2f4a5f', w: 1.4 }, { d: c(37, 78, 5), fill: '#efe6d6' } ] },
  { id: 'blocks', name: 'Colour fields', w: 100, h: 70, base: '#e6dccb', ink: [
    { d: 'M6 6L42 5L43 40L6 41Z', fill: '#b9523c' }, { d: 'M46 5L94 6L94 27L46 26Z', fill: '#e0b257' }, { d: 'M46 30L70 30L71 64L46 64Z', fill: '#31495c' }, { d: 'M74 31L94 31L94 64L75 64Z', fill: '#8fa79a' }, { d: 'M6 45L42 44L42 64L6 64Z', fill: '#d9a48a' }, { d: 'M12 56Q24 46 36 56T62 50T90 44', line: '#2a2522', w: 1.6 } ] },
  { id: 'waves', name: 'Brush strokes', w: 100, h: 70, base: '#f0ebe1', ink: [
    { d: 'M-4 54Q20 30 44 44T104 24', line: '#29506b', w: 13 }, { d: 'M-4 62Q26 44 52 55T104 40', line: '#6d9bab', w: 7 }, { d: 'M-4 40Q22 14 48 28T104 8', line: '#d79a5b', w: 6 }, { d: 'M10 18Q34 6 60 15', line: '#29506b', w: 1.6 }, { d: c(80, 54, 5), fill: '#c4553d' } ] },
  { id: 'city', name: 'City at night', w: 100, h: 68, base: '#27344e', ink: [
    { d: c(78, 15, 7), fill: '#f3e3b4' }, { d: 'M0 68L0 38L10 38L10 28L22 28L22 40L30 40L30 18L42 18L42 34L52 34L52 25L64 25L64 42L74 42L74 32L88 32L88 44L100 44L100 68Z', fill: '#3f5478' }, { d: 'M0 68L0 50L14 50L14 44L26 44L26 54L38 54L38 40L50 40L50 52L60 52L60 47L78 47L78 55L92 55L92 50L100 50L100 68Z', fill: '#17202f' },
    { d: 'M33 22h2v2h-2zM37 26h2v2h-2zM33 31h2v2h-2zM55 29h2v2h-2zM59 34h2v2h-2zM13 32h2v2h-2zM78 36h2v2h-2zM83 40h2v2h-2zM17 48h2v2h-2zM41 45h2v2h-2zM45 49h2v2h-2zM64 51h2v2h-2zM71 55h2v2h-2zM5 55h2v2h-2zM30 58h2v2h-2zM86 59h2v2h-2z', fill: '#f2c25a' } ] },
]
export const picOf = (id?: string): Pic => PICS.find((p) => p.id === id) ?? PICS[8]
export const isPicture = (kind: string) => kind === 'art' || kind === 'photo'
/** How a picture fills a frame of this shape: how much bigger, and what's cut off at the sides. */
export function fill(p: Pic, w: number, h: number) { const k = Math.max(w / p.w, h / p.h); return { k, x: (w - p.w * k) / 2, y: (h - p.h * k) / 2 } }
