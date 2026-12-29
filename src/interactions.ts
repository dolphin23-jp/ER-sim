import type { Patient, Task, Vitals } from './model'
import { rise, type exposure, type fluidResponse } from './physiology'

export function oxygenSettings(detail: string) {
  const flow = Number(detail.match(/(\d+) L/)?.[1] ?? 0)
  const high = detail.includes('高流量')
  const fio =
    Number(detail.match(/FiO₂ (\d+)%/)?.[1]) ||
    (/リザーバー/.test(detail) ? 75 : high ? 50 : /マスク/.test(detail) ? 42 : Math.min(42, 21 + flow * 4))
  return { flow, high, fio }
}
// Integrate completed intervals. Re-ordering or stopping oxygen cannot erase
// prior CO2 retention. Decay continues during a switch to ventilatory support.
function retention(p: Patient, now: number, tasks: Task[]) {
  const changes = tasks
    .filter(
      (t) =>
        t.pid === p.id &&
        t.kind === 'treat' &&
        t.state === '完了' &&
        t.end != null &&
        t.end <= now &&
        ['酸素投与', '酸素終了', 'NPPV', '気道管理'].includes(t.name),
    )
    .sort((a, b) => a.end! - b.end!)
  let load = 0
  for (const [i, t] of changes.entries()) {
    const duration = ((changes[i + 1]?.end ?? now) - t.end!) / 60
    const target =
      t.name === '酸素投与' ? Math.min(16, Math.max(0, oxygenSettings(t.detail ?? '').fio - 35) * 0.42) : 0
    load += (target - load) * (1 - Math.exp(-duration / 32))
  }
  return load
}
export function interactions(
  p: Patient,
  now: number,
  tasks: Task[],
  fluids: ReturnType<typeof fluidResponse>,
  fx: ReturnType<typeof exposure>,
  removed: number,
) {
  const key = p.c.vulnerability
  const air = oxygenSettings(p.oxygen)
  const excess = fluids.isotonic - removed - fx.urine * 680
  const load = key === 'reserve' ? Math.min(1, Math.max(0, excess - 0.55 * fluids.earlier - 210) / 510) : 0
  const co2 = key === 'lung' ? retention(p, now, tasks) : 0
  const renal =
    key === 'kidney'
      ? tasks.reduce(
          (peak, t) =>
            t.pid === p.id &&
            t.kind === 'treat' &&
            t.state === '完了' &&
            t.end != null &&
            ['loxoprofen', 'diclofenac'].includes(t.drugId ?? '')
              ? Math.max(peak, rise((now - t.end) / 60, 120, 540))
              : peak,
          0,
        )
      : 0
  const depletion = key === 'potassium' ? fx.urine : 0
  const shift = key === 'loss' ? Math.min(1, fluids.recentSugar / 250) : 0
  const preload =
    key === 'filtration'
      ? rise(removed - fluids.isotonic, 200, 1200) * Math.min(1, (p.renalSession?.rate ?? 0) / 600)
      : 0
  return { air, load, co2, renal, depletion, shift, preload }
}
export function competingSigns(v: Vitals, t: string[], a: ReturnType<typeof interactions>) {
  v.rr += a.load * 7
  v.spo2 -= a.load * 9
  if (a.load > 0.25) t.push('補液中に両側肺底の湿性ラ音が増え、横になると苦しがります')
  v.gcs -= Math.floor(a.co2 / 6)
  if (a.co2 >= 6) t.push('酸素化とは別に傾眠が目立ち、呼びかけへの反応が遅くなっています')
  if (a.depletion > 0.6) t.push('利尿が進み、動悸と脈の不整が出ています')
  if (a.shift > 0.5) t.push('点滴中に脚の脱力が増しています')
  if (a.renal > 0.35) t.push('時間が経っても飲水が進みません。腎機能を再評価してください')
  v.sbp -= a.preload * 32
  v.hr += a.preload * 12
  if (a.preload > 0.25) t.push('除水中に冷汗と眼前暗黒感が出ています')
}
