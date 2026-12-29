import type { Patient, Task } from './model'
import { renalCourse } from './dialysis'
import { delivered, exposure, fluidResponse, rise } from './physiology'

type Totals = { at: number; iv: number; uf: number; urine: number }
export type Balance = { start: Totals; hours: Totals[] }

// Only scripted contexts have quantitative urine observations. In particular,
// lack of a reading must not generate a fictional normal output or anuria.
function outputProfile(p: Patient) {
  const c = p.c
  if (/無尿/.test(c.history) || /単腎の尿管結石|両側尿管閉塞/.test(c.dx)) return 'anuria'
  if (/尿閉|尿道カテーテル閉塞|腎後性急性腎障害/.test(c.dx)) return 'retention'
  if (/維持透析患者の溢水|透析中断に伴う尿毒症/.test(c.dx)) return 'residual'
  if (/尿崩症/.test(c.dx)) return 'polyuria'
  if (c.effects.includes('利尿薬')) return 'diuresis'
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
  if (type === 'polyuria') amount = 195
  if (type === 'residual') amount = 4
  if (type === 'low') amount = 12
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
