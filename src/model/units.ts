import type { Unit } from './types'
const trim = (n: number, dp: number) => String(Number(n.toFixed(dp)))

export function fmt(cm: number, u: Unit, withUnit = true): string {
  if (u === 'ft') {
    const total = Math.round((cm / 2.54) * 2) / 2
    const s = total < 0 ? '-' : ''
    const a = Math.abs(total), ft = Math.floor(a / 12), inch = a - ft * 12
    return ft ? `${s}${ft}′ ${inch}″` : `${s}${inch}″`
  }
  const n = u === 'm' ? (cm / 100).toFixed(2) : u === 'mm' ? trim(cm * 10, 0) : trim(cm, 1)
  return withUnit ? `${n} ${u}` : n
}
export const fmtArea = (cm2: number, u: Unit) => u === 'ft' ? `${(cm2 / 929.0304).toFixed(0)} ft²` : `${(cm2 / 10000).toFixed(1)} m²`

/** Reads "320", "3.2m", "3200 mm", `10'6"`, "10 ft 6"… A bare number is in the unit you're working in. Null when it isn't a size. */
export function parse(text: string, u: Unit): number | null {
  const s = text.trim().toLowerCase().replace(/,/g, '.').replace(/[′’]/g, "'").replace(/[″”]/g, '"')
  let m = s.match(/^(\d*\.?\d+)\s*(?:'|ft|feet)\s*(?:(\d*\.?\d+)\s*(?:"|in|inches)?)?$/)
  if (m) return Number(m[1]) * 30.48 + Number(m[2] ?? 0) * 2.54
  m = s.match(/^(\d*\.?\d+)\s*(?:"|in|inches)$/)
  if (m) return Number(m[1]) * 2.54
  m = s.match(/^(\d*\.?\d+)\s*(mm|cm|m)?$/)
  if (!m) return null
  const n = Number(m[1])
  switch (m[2] ?? u) { case 'mm': return n / 10; case 'm': return n * 100; case 'ft': return n * 30.48; default: return n }
}
