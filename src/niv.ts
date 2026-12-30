import type { Patient } from './model'
import { rise } from './physiology'
export type NIV = { mode: 'CPAP' | 'S/T'; epap: number; ipap: number; fio: number; rate: number }
export const presets: Record<string, NIV> = {
  標準: { mode: 'S/T', ipap: 10, epap: 5, fio: 35, rate: 12 },
  酸素化重視: { mode: 'CPAP', ipap: 8, epap: 8, fio: 50, rate: 0 },
  換気補助重視: { mode: 'S/T', ipap: 14, epap: 5, fio: 30, rate: 14 },
}
export const describeNiv = (n: NIV) =>
  'NPPV ' +
  n.mode +
  ' ' +
  (n.mode === 'CPAP' ? n.epap : n.ipap + '/' + n.epap) +
  ' cmH₂O ・ FiO₂ ' +
  n.fio +
  '%' +
  (n.mode === 'CPAP' ? '' : ' ・ バックアップ ' + n.rate + '回/分')
export function nivDraft(f: Record<string, string>) {
  const mode = f.nivMode === 'CPAP' ? 'CPAP' : 'S/T'
  const epap = +(f.nivE || 5)
  return {
    mode,
    epap,
    ipap: mode === 'CPAP' ? epap : Math.max(epap + 2, +(f.nivI || 10)),
    rate: mode === 'CPAP' ? 0 : +(f.nivR || 12),
    fio: +(f.nivO || 35),
  } as NIV
}
export const asFields = (n: NIV) => ({
  nivMode: n.mode,
  nivI: String(n.ipap),
  nivE: String(n.epap),
  nivR: String(n.rate || 12),
  nivO: String(n.fio),
})
// Use the response already achieved at the changeover as the new starting point.
type Response = { gain: number; unload: number; ventilation: number; drop: number }
export type Support = { at: number; started: number; settings: NIV; from: Response }
const zero = { gain: 0, unload: 0, ventilation: 0, drop: 0 }
export function beginNiv(p: Patient, at: number, settings = presets.標準) {
  p.niv = { at, started: p.niv?.started ?? at, from: nivResponse(p, at) ?? residualSupport(p, at), settings }
  delete p.weaning
  p.oxygen = describeNiv(settings)
}
export function nivResponse(p: Patient, now: number): Response | undefined {
  if (!p.niv) return
  const { at, settings: n, from } = p.niv
  const elapsed = (now - at) / 60
  const ps = n.ipap - n.epap
  const frail = p.c.vitals.sbp < 100 || /右室梗塞|肺塞栓|気胸/.test(p.c.dx)
  const tolerance = /緊張性気胸|気道閉塞/.test(p.c.dx) ? 0 : p.c.vitals.gcs < 11 ? 0.25 : 1
  const backup = p.c.vitals.rr < n.rate ? Math.min(0.2, (n.rate - p.c.vitals.rr) * 0.04) : 0
  const target = Math.min(1.18, ps / 9 + backup) * tolerance
  const blend = (a: number, b: number, t: number) => a + (b - a) * rise(elapsed, 0, t)
  const recruitment = /肺水腫|心不全|溢水|体液過剰/.test(p.c.dx) ? 1 : 0.55
  return {
    ventilation: blend(from.ventilation, target, 40),
    gain: blend(from.gain, Math.min(15, (n.fio - 21) * 0.23 + n.epap * recruitment * 0.88) * tolerance, 5),
    unload: blend(from.unload, Math.min(8, target * 5 + n.epap * recruitment * 0.48 * tolerance), 25),
    drop: blend(from.drop, Math.max(0, n.epap + ps * 0.22 - 4) * (frail ? 2.6 : 1.1), 8),
  }
}

// Mechanical support ends quickly; the accumulated change in venous CO₂
// washes out over a longer interval, including during a move to plain oxygen.
export type Weaning = { at: number; from: Response }
export function endNiv(p: Patient, at: number) {
  const from = nivResponse(p, at)
  if (from) p.weaning = { at, from }
  delete p.niv
}
export function residualSupport(p: Patient, now: number): Response {
  if (!p.weaning) return zero
  const { from, at } = p.weaning
  const elapsed = Math.max(0, (now - at) / 60)
  return {
    ventilation: from.ventilation * Math.exp(-elapsed / 16),
    gain: from.gain * (1 - rise(elapsed, 0, 4)),
    unload: from.unload * (1 - rise(elapsed, 0, 6)),
    drop: from.drop * (1 - rise(elapsed, 0, 3)),
  }
}
