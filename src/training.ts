import { cases } from './cases'
import { layersFor } from './presentations'
import type { Config } from './model'

type Focus = NonNullable<Config['focusTraining']>
const pool: Record<Focus, Map<number, number>> = {
  通常: new Map(),
  高齢者の複数問題: new Map(),
  非典型の時間依存疾患: new Map(),
  入院後の再悪化: new Map(),
}
for (const [i, c] of cases.entries()) {
  const variants = layersFor(c)
  const complex = variants.findIndex((l) => l.name.startsWith('複合経過'))
  if (complex >= 0) pool.高齢者の複数問題.set(i, complex)
  if ([725, 726, 727, 728, 729, 730, 736, 437, 446, 694].includes(i + 1)) pool.非典型の時間依存疾患.set(i, 0)
  else if (complex >= 0 && /心筋梗塞|脳梗塞|大動脈解離|肺血栓|くも膜下出血/.test(c.dx))
    pool.非典型の時間依存疾患.set(i, complex)
  // Recurrence, waning drug effects and fluid sensitivity are authored
  // trajectories. Admission itself must never be the cause of decline.
  const relapse = variants.findIndex((l) => l.name.includes('再燃'))
  if (relapse >= 0) pool.入院後の再悪化.set(i, relapse)
  else if (
    /遷延性低血糖|インスリノーマ|シベンゾリン|糖尿病性ケトアシドーシス|正常血糖ケト|高カリウム血症|急性心不全|急性腎盂腎炎|COPD急性増悪/.test(
      c.dx,
    )
  )
    pool.入院後の再悪化.set(i, complex >= 0 ? complex : 0)
}
export function trainingPool(config: Config) {
  return pool[config.scenario === '当直' ? (config.focusTraining ?? '通常') : '通常']
}
