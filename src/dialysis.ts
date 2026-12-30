import type { CaseData, Patient } from './model'

// Delivered-volume ledger and relative time courses for fictional cases.
// These coefficients are not a clearance estimate or a treatment calculation.
export type RenalSession = { mode: string; hours: number; goal: number; rate: number; flowFactor?: number }
export type RenalRecord = { order: RenalSession; start: number; end: number }

export function isDialyzing(p: Patient, now: number) {
  return p.dialysisAt != null || (p.dialysisStart != null && (p.dialysisEnd ?? Infinity) > now)
}

// Close a run before re-ordering. Discarding a preparation creates no delivered therapy.
export function archiveDialysis(p: Patient, at: number) {
  if (p.dialysisStart != null && p.renalSession) {
    p.renalHistory ??= []
    p.renalHistory.push({
      order: p.renalSession,
      start: p.dialysisStart,
      end: Math.min(at, p.dialysisEnd ?? at),
    })
  }
  delete p.dialysisAt
  delete p.dialysisEnd
  delete p.dialysisStart
  delete p.renalSession
}

export function renalOrder(c: CaseData, detail: string, recordedNet = 0): RenalSession {
  const mode = detail.match(/方式 (CHDF|CHF|CHD|SLED|ECUM|HDF|HD)\b/)?.[1] ?? 'HD'
  const hours = Number(detail.match(/時間 (\d+)時間/)?.[1]) || 4
  const goal =
    detail.includes('目標除水量 DWまで') && c.kg && c.dryWeight
      ? Math.max(0, Math.round((c.kg - c.dryWeight) * 1000 + recordedNet))
      : Number(detail.match(/目標除水量 (\d+) mL/)?.[1]) || 0
  const rate = Number(detail.match(/除水速度 (\d+) mL\/h/)?.[1]) || goal / hours
  // Continuous dialysate and filtration are mL/h; intermittent dialysate is mL/min.
  // Dialysate controls diffusion. Ultrafiltrate includes substitution, not a second
  // independent clearance. Pre-dilution decreases solute concentration at the filter.
  const continuous = mode.startsWith('C')
  const blood = Number(detail.match(/血流量 (\d+) mL/)?.[1]) || (continuous ? 100 : 200)
  const bath = Number(detail.match(/透析液流量 (\d+) mL/)?.[1]) || (continuous ? 1000 : 500)
  const replacement = continuous
    ? Number(detail.match(/補液量 (\d+) mL/)?.[1])
    : (Number(detail.match(/補液量 (\d+) L/)?.[1]) * 1000) / hours
  const filtration = Number(detail.match(/濾過流量 (\d+) mL/)?.[1])
  const dilution = detail.includes('前希釈')
    ? (blood * 60) / (blood * 60 + (replacement || filtration || 0))
    : 1
  const qb = blood / (continuous ? 100 : 200)
  let flowFactor = Math.min(1.22, Math.sqrt(Math.min(qb, bath / (continuous ? 1000 : 500))))
  if (mode === 'CHF' || mode === 'CHDF') {
    const ultrafiltrate = Math.min(
      filtration || replacement || 1000,
      (replacement || filtration || 1000) + rate,
    )
    const effluent = (mode === 'CHF' ? ultrafiltrate : (bath + ultrafiltrate) / 2) * dilution
    flowFactor = Math.min(2, effluent / 1000) * Math.min(1.1, Math.sqrt(qb))
  } else if (mode === 'HDF') {
    flowFactor *= 1 + Math.min(0.24, ((replacement || 0) * dilution) / 24000)
  }
  return { mode, hours, goal, rate, flowFactor }
}

export function renalCourse(p: Patient, now: number) {
  const clock = Math.min(now, p.closedAt ?? now)
  let minutes = 0,
    removed = 0,
    soluteTime = 0,
    redistributed = 0,
    rateVolume = 0,
    potassiumRemoval = 0
  function add({ order, start, end }: RenalRecord) {
    const duration = Math.max(0, (Math.min(clock, end) - start) / 60)
    const elapsed = Math.max(0, (clock - end) / 60)
    const uf = Math.min(order.goal, Math.round((duration * order.rate) / 60))
    const weight =
      order.mode === 'ECUM' ? 0 : order.mode.startsWith('C') ? 0.22 : order.mode === 'SLED' ? 0.55 : 1
    const exposure = duration * weight * (order.flowFactor ?? 1)
    const rebound = weight === 1 ? Math.min(0.28, elapsed / 300) : 0
    minutes += duration
    removed += uf
    rateVolume += order.rate * uf
    soluteTime += exposure
    redistributed += exposure * rebound
    potassiumRemoval += Math.min(1.85, exposure * 0.015) * (1 - rebound)
    return uf
  }
  for (const run of p.renalHistory ?? []) add(run)
  const sessionRemoved =
    p.renalSession && p.dialysisStart != null
      ? add({ order: p.renalSession, start: p.dialysisStart, end: p.dialysisEnd ?? clock })
      : 0
  return {
    minutes,
    removed,
    sessionRemoved,
    weightedRate: removed ? rateVolume / removed : 0,
    soluteTime,
    potassiumRemoval,
    rebound: soluteTime ? redistributed / soluteTime : 0,
  }
}
