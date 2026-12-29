import type { CaseData, Patient } from './model'

// A delivered-volume ledger and relative time courses for fictional cases.
// These coefficients are not a clearance estimate or a treatment calculation.
export type RenalSession = { mode: string; hours: number; goal: number; rate: number; flowFactor?: number }
export function renalOrder(c: CaseData, detail: string): RenalSession {
  const mode = detail.match(/方式 (CHDF|CHF|CHD|SLED|ECUM|HDF|HD)\b/)?.[1] ?? 'HD'
  const hours = Number(detail.match(/時間 (\d+)時間/)?.[1]) || 4
  const goal =
    detail.includes('目標除水量 DWまで') && c.kg && c.dryWeight
      ? Math.max(0, Math.round((c.kg - c.dryWeight) * 1000))
      : Number(detail.match(/目標除水量 (\d+) mL/)?.[1]) || 0
  const rate = Number(detail.match(/除水速度 (\d+) mL\/h/)?.[1]) || goal / hours
  // Relative solute effect only. Net ultrafiltration remains independent.
  const blood = Number(detail.match(/血流量 (\d+) mL/)?.[1])
  const bath = Number(detail.match(/透析液流量 (\d+) mL/)?.[1])
  const continuous = mode.startsWith('C')
  const qb = blood ? blood / (continuous ? 100 : 200) : 1
  const qd = bath ? bath / (continuous ? 1000 : 500) : 1
  const flowFactor = Math.min(1.22, Math.sqrt(Math.min(qb, qd)))
  return { mode, hours, goal, rate, flowFactor }
}

export function renalCourse(p: Patient, now: number) {
  const order = p.renalSession
  const clock = Math.min(now, p.closedAt ?? now)
  const minutes =
    p.dialysisStart == null
      ? 0
      : Math.max(0, (Math.min(clock, p.dialysisEnd ?? clock) - p.dialysisStart) / 60)
  const elapsed = p.dialysisEnd == null ? 0 : Math.max(0, (clock - p.dialysisEnd) / 60)
  const removed = order ? Math.min(order.goal, Math.round((minutes * order.rate) / 60)) : 0
  const clearanceWeight =
    order?.mode === 'ECUM' ? 0 : order?.mode.startsWith('C') ? 0.22 : order?.mode === 'SLED' ? 0.55 : 1
  const soluteTime = minutes * clearanceWeight * (order?.flowFactor ?? 1)
  const rebound = clearanceWeight === 1 ? Math.min(0.28, elapsed / 300) : 0
  return { minutes, removed, soluteTime, rebound }
}
