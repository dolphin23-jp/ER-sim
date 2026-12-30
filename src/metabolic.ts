import type { Patient, Task } from './model'
import { pulse, rise, fluidResponse, type exposure } from './physiology'

// Relative responses in fictional patients. A clock starts on completion,
// never when the clinician opens an order or records a decision.
export const protocols: Record<string, string[]> = {
  'calcium-protection': ['実施・心筋保護'],
  'potassium-shift': ['実施・GI療法'],
  insulin: ['持続開始・糖併用を調整', '持続開始・糖併用なし', '持続中止'],
}
export function activeTreatments(p: Patient, now: number, tasks: Task[]) {
  return tasks
    .filter(
      (t) =>
        t.pid === p.id &&
        t.kind === 'treat' &&
        t.state === '完了' &&
        t.end != null &&
        t.end <= now &&
        !t.detail?.includes('判断のみ'),
    )
    .sort((a, b) => a.end! - b.end! || a.id.localeCompare(b.id))
}
export function metabolism(
  p: Patient,
  now: number,
  done: Task[],
  fluid: ReturnType<typeof fluidResponse>,
  fx: ReturnType<typeof exposure>,
) {
  const b = p.c.labs
  const age = (t: Task) => (now - t.end!) / 60
  const high = b.K >= 5.5 && !/偽性高/.test(p.c.dx)
  let calcium = 0,
    shift = 0,
    delta = 0,
    gi = false
  const renal = b.Cr >= 2 || /維持透析/.test(p.c.history)
  const susceptibility = renal
    ? 0.65 + 0.35 * ((p.caseSeed ?? 0) % 13 === 0 ? 1 : ((p.caseSeed ?? 0) % 13) / 13)
    : 0.85
  const insulin: Task[] = []
  for (const t of done) {
    const a = age(t)
    if (t.drugId === 'calcium-protection' && high) calcium = Math.max(calcium, pulse(a, 0, 3, 28, 52))
    if (t.drugId === 'potassium-shift' && a < 360) {
      gi = true
      shift += 0.92 * pulse(a, 8, 50, 90, 300)
      delta +=
        65 * pulse(a, 0, 8, 12, 55) -
        susceptibility * (renal ? 65 : 38) * pulse(a, 25, 105, 140, renal ? 350 : 240)
    }
    if (t.drugId === 'insulin') insulin.push(t)
  }
  shift = Math.min(1.55, shift)
  const diabetic = /糖尿病性ケト|正常血糖ケト|劇症1型|高浸透圧高血糖/.test(p.c.dx)
  const dka = diabetic && b['HCO₃⁻'] < 18
  const baselineKetone = Number(p.c.results.血中ケトン体?.match(/([0-9.]+) mmol/)?.[1] ?? (dka ? 9 : 0))
  let ketone = baselineKetone,
    fall = 0,
    kLoss = 0,
    running = false,
    managed = false,
    minutes = 0,
    paused = false
  // The same fluid volume has less glucose effect in euglycaemic presentations.
  const hydrationEffect = (ml: number) => (diabetic ? Math.min(95, ml / 12) * rise(b.血糖, 135, 380) : 0)
  const kTeam = done.find((t) => t.name === '専門科連携・DKAのK補充管理')
  // The specialist team titrates the simulated deficit only after K falls.
  const managedK = (at: number, loss: number) =>
    dka && kTeam && !/無尿|維持透析/.test(p.c.history)
      ? Math.min(0.8 * rise((at - kTeam.end!) / 60, 5, 150), Math.max(0, 4.1 - b.K + loss))
      : 0

  // Carry changes during interruptions into the next run. A stop, an automatic
  // K hold and the end of a management window all leave the same kind of gap.
  const interrupt = (off: number) => {
    if (!diabetic || off <= 0 || minutes === 0) return
    const relapse = rise(off, 15, 300)
    if (dka) ketone += Math.max(0, baselineKetone - ketone) * relapse
    // Residual action wanes before glucose rises again. Do not reset the prior nadir.
    fall *= 1 - 0.8 * rise(off, 15, 225)
    kLoss *= 1 - 0.35 * relapse
  }
  // Integrate across actual switches, not the number of UI refreshes.
  // The managed preset includes glucose support once needed. The other
  // preset exposes falling glucose. Neither automatically orders fluid resuscitation.
  for (const [i, t] of insulin.entries()) {
    paused = false
    const interval = ((insulin[i + 1]?.end ?? now) - t.end!) / 60
    if (t.detail?.includes('持続中止')) {
      interrupt(interval)
      continue
    }
    const duration = Math.min(720, interval)
    let deliveredMinutes = 0
    const support = t.detail?.includes('糖併用を調整') ?? false
    if (i === insulin.length - 1 && duration < 720) {
      running = true
      managed = support
    }
    for (let m = 0; m < duration; m += 5) {
      const dt = Math.min(5, duration - m)
      const at = t.end! + m * 60
      const supplement = done.reduce(
        (peak, x) =>
          x.drugId === 'potassium' ? Math.max(peak, 0.48 * rise((at - x.end!) / 60, 65, 195)) : peak,
        0,
      )
      const temporary = done.reduce(
        (v, x) => (x.drugId === 'potassium-shift' ? v + 0.92 * pulse((at - x.end!) / 60, 8, 50, 90, 300) : v),
        0,
      )
      if (b.K - kLoss + supplement + managedK(at, kLoss) - Math.min(1.55, temporary) < 3.5) {
        paused = true
        break
      }
      deliveredMinutes += dt
      minutes += dt
      kLoss = Math.min(1.65, kLoss + dt * (diabetic ? 0.0045 : 0.008))
      const { isotonic } = fluidResponse(p, at)
      const rate = dka ? 0.93 : 0.74
      const allowed = Math.max(0, b.血糖 - (support && diabetic ? 184 : 42) - hydrationEffect(isotonic))
      // Switching to managed glucose support may restore a prior deficit, not
      // merely prevent any further fall. Keep the change bounded per interval.
      const gap = allowed - fall
      fall += gap >= 0 ? Math.min(rate * dt, gap) : support && diabetic ? Math.max(-1.05 * dt, gap) : 0
      if (diabetic)
        ketone = Math.max(
          0.35,
          ketone - (dt / 60) * (isotonic >= 300 ? 0.95 : 0.56) * (support || b.血糖 - fall > 72 ? 1 : 0.25),
        )
    }
    interrupt(interval - deliveredMinutes)
  }
  const replacement = fx.potassiumSupplement * 0.48 + managedK(now, kLoss)
  const insulinOn = running && !paused
  const sugarFromBag = Math.min(52, fluid.recentSugar / 7)
  const hydration = hydrationEffect(fluid.isotonic)
  let glucose = b.血糖 - hydration - fall
  if ((gi || insulin.length) && fx.glucoseAge >= 5 && fx.glucoseAge < 90)
    delta += 78 * pulse(fx.glucoseAge, 0, 5, 15, 90)
  glucose = Math.round(Math.max(24, glucose + delta + sugarFromBag))
  const recovery = dka ? Math.max(0, (baselineKetone - ketone) / Math.max(1, baselineKetone - 0.35)) : 0
  return {
    gi,
    high,
    calcium,
    shift,
    insulinK: kLoss,
    diabetic,
    dka,
    ketone,
    baselineKetone,
    glucose,
    insulinOn,
    paused,
    recovery,
    minutes,
    managed,
    active: gi || insulin.length > 0,
    replacement,
  }
}
