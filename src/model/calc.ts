import type { Unit } from './types'

/** A number and what it measures: 0 for a plain number, 1 for a length in cm, 2 for an area in cm². */
export interface Value { n: number; dim: number }
const SIZE: Record<string, number> = { mm: 0.1, cm: 1, m: 100, km: 100000, "'": 30.48, ft: 30.48, '"': 2.54, in: 2.54 }
const AREA: Record<string, number> = { mm2: 0.01, cm2: 1, m2: 10000, ha: 1e8, ft2: 929.0304 }

/** Works out a sum. Lengths can be mixed ("3.2m + 45cm"); a bare number beside a length counts in the unit in use. Null when it isn't a sum yet. */
export function work(text: string, unit: Unit): Value | null {
  const src = text.toLowerCase().replace(/²/g, '2').replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/′/g, "'").replace(/[″”“]/g, '"').replace(/(\d)[ \u00a0](?=\d{3}(\D|$))/g, '$1').replace(/(\d),(?=\d)/g, '$1.')
  const re = /\s*(?:(\d+\.?\d*|\.\d+)\s*(mm2|cm2|m2|ft2|ha|mm|cm|km|m(?!\w)|ft|in|'|")?|(sqrt|√)|([-+*/()%^]))/gy, tok: ({ v: Value } | { op: string })[] = []
  let at = 0
  while (at < src.length) {
    if (!src.slice(at).trim()) break
    re.lastIndex = at; const m = re.exec(src); if (!m) return null; at = re.lastIndex
    if (m[1] !== undefined) {
      const n = Number(m[1]), u = m[2], v = !u ? { n, dim: 0 } : u in AREA ? { n: n * AREA[u], dim: 2 } : { n: n * SIZE[u], dim: 1 }, last = tok[tok.length - 1]
      if (u === '"' && last && 'v' in last && last.v.dim === 1) last.v.n += v.n; else tok.push({ v }) // 10'6"
    } else tok.push({ op: m[3] ? 'sqrt' : m[4] })
  }
  let k = 0
  const peek = () => { const t = tok[k]; return t && 'op' in t ? t.op : null }, bare = unit === 'ft' ? 30.48 : SIZE[unit]
  const sum = (): Value | null => { let a = product(); while (a && (peek() === '+' || peek() === '-')) { const op = peek(); k++; let b = product(); if (!b) return null; if (a.dim !== b.dim) { if (a.dim === 0 && b.dim) a = { n: a.n * bare ** b.dim, dim: b.dim }; else if (b.dim === 0) b = { n: b.n * bare ** a.dim, dim: a.dim }; else return null } a = { n: op === '+' ? a.n + b.n : a.n - b.n, dim: a.dim } } return a }
  const product = (): Value | null => { let a = power(); while (a && (peek() === '*' || peek() === '/')) { const op = peek(); k++; const b = power(); if (!b || (op === '/' && !b.n)) return null; a = op === '*' ? { n: a.n * b.n, dim: a.dim + b.dim } : { n: a.n / b.n, dim: a.dim - b.dim } } return a }
  const power = (): Value | null => { const a = one(); if (!a || peek() !== '^') return a; k++; const b = one(); return b && !b.dim ? { n: a.n ** b.n, dim: a.dim * b.n } : null }
  const one = (): Value | null => {
    const t = tok[k]; if (!t) return null; k++
    let v: Value | null
    if ('v' in t) v = t.v
    else if (t.op === '-') { const a = one(); return a && { n: -a.n, dim: a.dim } }
    else if (t.op === 'sqrt') { const a = one(); return a && a.n >= 0 ? { n: Math.sqrt(a.n), dim: a.dim / 2 } : null }
    else if (t.op === '(') { v = sum(); if (peek() === ')') k++; else if (k < tok.length) return null }
    else return null
    if (v && peek() === '%') { k++; v = { n: v.n / 100, dim: v.dim } }
    return v
  }
  if (!tok.length) return null
  const v = sum(); return v && k === tok.length && Number.isFinite(v.n) && Number.isInteger(v.dim) && v.dim >= 0 && v.dim <= 3 ? v : null
}
const plain = (n: number) => String(Math.round(n * 1e4) / 1e4)
/** The answer as text that can go straight back into a sum. */
export function answer(v: Value, unit: Unit): string {
  if (v.dim === 0) return plain(v.n)
  if (v.dim === 1) return unit === 'ft' ? `${plain(v.n / 30.48)} ft` : `${plain(v.n / SIZE[unit])} ${unit}`
  if (v.dim === 2) return unit === 'ft' ? `${plain(v.n / 929.0304)} ft²` : `${plain(v.n / 10000)} m²`
  return `${plain(v.n / 1e6)} m³`
}
