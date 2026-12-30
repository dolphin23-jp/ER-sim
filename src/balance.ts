import type { Patient, Task } from './model'
import { renalCourse } from './dialysis'
import { acuteCare } from './acute'
import { activeTreatments, metabolism } from './metabolic'
import { delivered, exposure, fluidResponse, rise } from './physiology'

type Totals = { at: number; iv: number; uf: number; urine: number }
export type Balance = { start: Totals; hours: Totals[] }

// Only scripted contexts have quantitative urine observations. In particular,
// lack of a reading must not generate a fictional normal output or anuria.
export function outputProfile(p: Patient) {
  const c = p.c
  if (/単腎の尿管結石|両側尿管閉塞/.test(c.dx)) return 'upper'
  if (/無尿/.test(c.history)) return 'anuria'
  if (/尿閉|尿道カテーテル閉塞|腎後性急性腎障害/.test(c.dx)) return 'retention'
  if (/維持透析患者の溢水|透析中断に伴う尿毒症/.test(c.dx)) return 'residual'
  if (/尿崩症/.test(c.dx)) return 'polyuria'
  if (/維持透析|維持血液透析/.test(c.history)) return 'residual'
  if (c.effects.includes('利尿薬')) return 'diuresis'
  if (/糖尿病性ケトアシドーシス|正常血糖ケトアシドーシス|高浸透圧高血糖|劇症1型糖尿病/.test(c.dx))
    return 'osmotic'
  if (/メトホルミン関連乳酸/.test(c.dx)) return 'severe'
  if (c.effects.includes('昇圧薬') || /腎盂腎炎/.test(c.dx)) return 'perfusion'
  if (/運動後急性腎障害|腫瘍崩壊症候群|高マグネシウム血症|尿毒症性心膜炎|高カリウム血症|高K血症/.test(c.dx))
    return 'low'
  if (
    /消化管喪失に伴う低Na|高ナトリウム血症性脱水|脱水に伴う腎血流低下|^急性腎障害$|低Cl性代謝性アルカローシス|経管栄養中の自由水不足/.test(
      c.dx,
    )
  )
    return 'volume'
  if (/虚血性急性尿細管障害|急速進行性糸球体腎炎|肝腎症候群|溶血性尿毒症症候群/.test(c.dx)) return 'low'
}
const totals = (p: Patient, at: number, urine: number): Totals => ({
  at,
  urine,
  iv: delivered(p, at),
  uf: renalCourse(p, at).removed,
})
export function startBalance(p: Patient, at: number) {
  if (!outputProfile(p)) return 'この症例では時間尿量は未収載です。'
  if (p.balance) return 'すでに時間尿量を記録しています。'
  p.balance = { start: totals(p, at, 0), hours: [] }
  return '尿量測定を開始。1時間ごとに「経過」へ記録します。'
}
export function balanceDue(p: Patient) {
  if (!p.balance) return 0
  return (p.balance.hours.at(-1) ?? p.balance.start).at + 3600
}
export function readBalance(p: Patient, at: number, tasks: Task[]) {
  const ledger = p.balance
  if (!ledger || balanceDue(p) !== at) return
  const type = outputProfile(p)
  const previous = ledger.hours.at(-1) ?? ledger.start
  let amount = 0
  if (type === 'upper') {
    amount = upperObstruction(p, at, tasks).urine - upperObstruction(p, previous.at, tasks).urine
  }
  if (type === 'polyuria') amount = 195
  if (type === 'residual') amount = 4
  if (type === 'low') amount = 12
  if (type === 'perfusion' || type === 'osmotic' || type === 'severe') {
    // Integrate actual interventions over the preceding hour. A bolus or
    // decompression just completed cannot restore the entire preceding hour.
    for (let i = 0; i < 6; i++) {
      const time = previous.at + (i + 0.5) * 600
      const done = activeTreatments(p, time, tasks)
      const fluid = fluidResponse(p, time)
      const fx = exposure(p, time, tasks)
      const care = acuteCare(p.c, time, done)
      const restored = rise(fluid.isotonic - renalCourse(p, time).removed, 80, 920)
      const support = 0.25 * restored + 0.17 * fx.pressor + 0.21 * care.antibiotic + 0.23 * care.sourceEffect
      const reserve = 1 - 0.65 * rise(p.c.labs.Cr, 1.1, 5)
      const perfusion = Math.min(1, rise(p.c.vitals.sbp, 66, 140) + support)
      if (type === 'severe') {
        amount += (20 * restored * rise((time - p.arrival) / 60, 60, 360)) / 6
      } else if (type === 'osmotic') {
        const glucose = metabolism(p, time, done, fluid, fx).glucose
        // Hyperglycaemia drives diuresis only with adequate renal perfusion.
        const osmotic = rise(glucose, 180, 570)
        amount += ((45 + 125 * osmotic) * reserve * perfusion * (0.32 + 0.68 * restored)) / 6
      } else {
        const obstruction = /閉塞性腎盂/.test(p.c.dx) ? 0.45 + 0.55 * care.sourceEffect : 1
        amount += (66 * reserve * perfusion * obstruction) / 6
      }
    }
  }
  if (type === 'volume') {
    const { isotonic, earlier } = fluidResponse(p, at)
    amount = 14 + 43 * rise(isotonic + earlier, 120, 970)
  }
  if (type === 'retention') {
    const catheter = tasks.find((t) => t.pid === p.id && t.name === '導尿' && t.state === '完了')?.end
    if (catheter != null) {
      // Exclude pre-existing bladder contents. Only count newly produced urine.
      const after = (time: number) => Math.max(0, (time - catheter) / 3600)
      const total = (h: number) =>
        p.c.dx === '腎後性急性腎障害' ? Math.min(h, 6) * 350 + Math.max(0, h - 6) * 65 : h * 57
      amount = total(after(at)) - total(after(previous.at))
    }
  }
  if (type === 'diuresis') {
    const produced = (t: number) => exposure(p, t, tasks).urine * 680
    amount = 25 + Math.max(0, produced(at) - produced(previous.at))
  }
  amount = Math.round(amount)
  const next = totals(p, at, previous.urine + amount)
  ledger.hours.push(next)
  return (
    '直近1時間の尿量 ' +
    amount +
    ' mL ・ 輸液 ' +
    (next.iv - previous.iv) +
    ' mL ・ 除水 ' +
    (next.uf - previous.uf) +
    ' mL'
  )
}

// A decompressed collecting system may drain briskly or remain obstructed.
// In a small seeded subset the first approach fails. A repeat procedure represents
// intervention through an alternative route. Only newly produced urine is counted.
export function upperObstruction(p: Patient, now: number, tasks: Task[]) {
  const unresolved = { treated: false, success: false, minutes: 0, urine: 0 }
  if (outputProfile(p) !== 'upper') return unresolved
  const attempts = tasks
    .filter(
      (t) =>
        t.pid === p.id &&
        t.kind === 'treat' &&
        t.name === '緊急尿路減圧' &&
        t.state === '完了' &&
        t.end != null &&
        t.end <= now,
    )
    .sort((a, b) => a.end! - b.end!)
  if (!attempts.length) return unresolved
  const bilateral = p.c.dx.includes('両側')
  const seed = p.caseSeed ?? 0
  const difficult = bilateral ? seed % 11 === 7 : seed % 17 === 13
  const end = attempts[difficult ? 1 : 0]?.end
  if (end == null) return { ...unresolved, treated: true }
  const minutes = (now - end) / 60
  const hours = Math.max(0, (minutes - 5) / 60)
  const residual = Math.min(1, 0.9 / Math.max(0.8, p.c.past?.Cr ?? 1))
  const earlyRate = (bilateral ? 310 : 220) * residual
  const urine = earlyRate * Math.min(5, hours) + Math.max(0, hours - 5) * 75 * residual
  return { treated: true, success: true, minutes, urine }
}
