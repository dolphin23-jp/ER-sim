import type { Patient, Sim, Task } from './model'
import { sampleLabs } from './trajectory'
import { delivered } from './physiology'
import { oxygenSettings } from './interactions'
import { upperObstruction } from './balance'

// Simplified normobaric CO clearance. Integrate actual oxygen exposure up to
// collection, never a queued order or treatment completed during reporting.
function carboxyhemoglobin(s: Sim, p: Patient, initial: number) {
  let at = p.arrival,
    fraction = initial - 1,
    fio = 21
  const until = (end: number) => {
    const halfLife = 300 - 220 * Math.max(0, Math.min(1, (fio - 21) / 69))
    fraction *= Math.pow(0.5, (end - at) / (60 * halfLife))
    at = end
  }
  const changes = s.tasks
    .filter(
      (t) =>
        t.pid === p.id &&
        t.state === '完了' &&
        t.end != null &&
        t.end <= s.now &&
        ['酸素投与', '酸素終了', 'NPPV', '気道管理'].includes(t.name),
    )
    .sort((a, b) => a.end! - b.end!)
  for (const t of changes) {
    until(t.end!)
    fio =
      t.name === '酸素終了'
        ? 21
        : t.name === '気道管理'
          ? 90
          : (t.niv?.fio ?? oxygenSettings(t.detail ?? '').fio)
  }
  until(s.now)
  return +(1 + fraction).toFixed(1)
}
export function collectSpecial(s: Sim, p: Patient, t: Task) {
  if (t.name === '血液ガス') {
    const note = '静脈血。AGは同一検体のNa − Cl − HCO₃⁻（Kを含まず、Alb補正前）。'
    const authored = p.c.results.血液ガス ?? ''
    const initial = authored.match(/COHb\s*(\d+(?:\.\d+)?)%/)
    if (initial) {
      const COHb = carboxyhemoglobin(s, p, Number(initial[1]))
      t.values = { COHb }
      t.result = authored.replace(initial[0], 'COHb ' + COHb + '%') + ' ' + note
    } else t.result = [authored, note].filter(Boolean).join(' ')
  }
  if (t.name === '血清浸透圧' && /高浸透圧高血糖/.test(p.c.dx)) {
    const l = sampleLabs(p, s.now, s.tasks, ['Na', '血糖', 'BUN'], delivered(p, s.now))
    const effective = 2 * l.Na + l.血糖 / 18
    const total = effective + l.BUN / 2.8
    t.values = { 血清浸透圧: +total.toFixed(1), 有効浸透圧: +effective.toFixed(1) }
    t.result =
      '採取時の計算値 ・ 総浸透圧 ' +
      total.toFixed(1) +
      '、有効浸透圧 ' +
      effective.toFixed(1) +
      ' mOsm/kg。実測なし。'
  }
  if (
    t.name === '尿検査' &&
    /単腎の尿管結石|両側尿管閉塞/.test(p.c.dx) &&
    upperObstruction(p, s.now, s.tasks).urine > 5
  )
    t.result = '尿路減圧後に採尿可能。定性結果は未収載。'
}
