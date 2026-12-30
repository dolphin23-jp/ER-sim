import type { Patient, Task } from './model'

/** Dimensionless teaching curves, minutes from actual administration. These
 * are neither drug concentrations nor individual treatment predictions. */
export function rise(age: number, from: number, to: number) {
  return Math.max(0, Math.min(1, (age - from) / (to - from)))
}
export function pulse(age: number, from: number, peak: number, hold: number, off: number) {
  return rise(age, from, peak) * (1 - rise(age, hold, off))
}

type Bag = NonNullable<Patient['iv']>
function quantity(bag: Bag, now: number) {
  return Math.min(
    bag.amount,
    Math.floor((Math.max(0, Math.min(bag.stopped ?? now, now) - bag.started) * bag.rate) / 3600),
  )
}
export function ivVolume(p: Patient, now: number) {
  return p.iv ? quantity(p.iv, now) : 0
}
export function delivered(p: Patient, now: number) {
  // A historical observation must exclude fluid delivered after that instant,
  // including previously archived bags. Keep unknown legacy totals intact.
  let total = (p.ivTotal ?? 0) + ivVolume(p, now)
  for (const bag of p.ivPrevious ?? []) {
    if (bag.stopped != null && now < bag.stopped) total -= quantity(bag, bag.stopped) - quantity(bag, now)
  }
  return Math.max(0, total)
}
// Preserve composition and timing across changes of bag or transfer to a ward.
// Older saves have a total without composition. Count it only as unclassified fluid.
export function fluidResponse(p: Patient, now: number, total = delivered(p, now)) {
  let saline = 0,
    freeWater = 0,
    earlier = 0,
    recentSugar = 0
  const add = (bag: Bag) => {
    const amount = quantity(bag, now)
    const water = /ブドウ糖/.test(bag.product)
    if (water) {
      freeWater += amount
      recentSugar += amount - quantity(bag, now - 3600)
    } else if (/生理食塩|生食/.test(bag.product)) saline += amount
    if (!water) earlier += quantity(bag, now - 3600)
  }
  for (const b of p.ivPrevious ?? []) add(b)
  if (p.iv) add(p.iv)
  return { total, saline, freeWater, recentSugar, earlier, isotonic: Math.max(0, total - freeWater) }
}

// The latest completed pressor change replaces the previous infusion. Carry its
// response forward across each change, regardless of queue order.
function pressorResponse(p: Patient, now: number, tasks: Task[]) {
  const changes = tasks
    .filter(
      (t) =>
        t.pid === p.id &&
        t.kind === 'treat' &&
        t.state === '完了' &&
        t.end != null &&
        t.end <= now &&
        !t.detail?.includes('判断のみ') &&
        (t.name === '昇圧薬' || t.name === '昇圧薬終了'),
    )
    .sort((a, b) => a.end! - b.end!)
  let pressure = 0,
    pulseRate = 0
  for (const [index, t] of changes.entries()) {
    const age = ((changes[index + 1]?.end ?? now) - t.end!) / 60
    const stop = t.name === '昇圧薬終了'
    const dopamine = t.drugId === 'dopamine'
    const speed = Number(t.detail?.match(/([0-9.]+)\s*(?:[μµ]g\/kg|mL)\/分/)?.[1])
    const dose = dopamine ? Math.min(5, speed || 1) : Math.min(1, speed || 0.5)
    const target = stop ? 0 : dopamine ? 0.12 + 0.13 * dose : 0.45 + dose
    const pulseTarget = stop ? 0 : dopamine ? 2.2 * dose : -1.5 * dose
    const fraction = rise(age, 0, stop ? 8 : dopamine ? 9 : 6)
    pressure += (target - pressure) * fraction
    pulseRate += (pulseTarget - pulseRate) * fraction
  }
  return { pressure, pulseRate }
}
// Other repeat doses retain the strongest still-active response in each class.
// Urinary losses accrue separately so a second dose can produce a new response.
export function exposure(p: Patient, now: number, tasks: Task[]) {
  let fever = 0,
    beta = 0,
    bronchodilation = 0,
    steroid = 0,
    diuretic = 0,
    urine = 0,
    sedation = 0
  let potassiumBinder = 0,
    potassiumSupplement = 0
  let converted = false
  let glucoseAge = Infinity,
    glucagonAge = Infinity,
    nitrate = 0,
    calciumBlock = 0,
    rateControl = 0,
    vagolytic = 0,
    migraine = 0
  const resistant = p.c.labs.Cr > 3 || /腎不全|腎機能低下/.test(p.c.history)
  const limited = /維持透析|維持血液透析|無尿/.test(p.c.history)
  const pressors = pressorResponse(p, now, tasks)
  for (const t of tasks) {
    if (
      t.pid !== p.id ||
      t.kind !== 'treat' ||
      t.state !== '完了' ||
      t.end == null ||
      now < t.end ||
      t.detail?.includes('判断のみ記録')
    )
      continue
    const age = (now - t.end) / 60,
      oral = t.detail?.includes('経口'),
      id = t.drugId
    if (id === 'nitroglycerin') nitrate = Math.max(nitrate, pulse(age, 1, 5, 10, 30))
    if (id === 'nicardipine') calciumBlock = Math.max(calciumBlock, pulse(age, 3, 18, 45, 85))
    if (id === 'amlodipine') calciumBlock = Math.max(calciumBlock, 0.5 * rise(age, 95, 365))
    if (id === 'verapamil' && age >= 8 && p.c.dx === '発作性上室頻拍') converted = true
    if (id === 'verapamil') rateControl = Math.max(rateControl, pulse(age, 2, 8, 34, 85))
    if (id === 'atropine') vagolytic = Math.max(vagolytic, pulse(age, 1, 4, 15, 50))
    if (id === 'glucagon') glucagonAge = Math.min(glucagonAge, age)
    if (id === 'rizatriptan') migraine = Math.max(migraine, pulse(age, 25, 100, 180, 360))
    else if (t.name === '解熱鎮痛薬')
      fever = Math.max(fever, oral || !t.detail ? pulse(age, 20, 85, 170, 330) : pulse(age, 10, 55, 150, 300))
    if (t.name === '気管支拡張薬') {
      const effect = pulse(age, 2, 18, 85, 210)
      bronchodilation = Math.max(bronchodilation, effect)
      if (!id || id === 'salbutamol' || id === 'procaterol') beta = Math.max(beta, pulse(age, 2, 12, 28, 125))
    }
    if (t.name === '副腎皮質ステロイド') steroid = Math.max(steroid, pulse(age, 60, 220, 390, 600))
    if (t.name === '利尿薬' && !limited && p.c.effects.includes('利尿薬')) {
      const scale = resistant ? 0.45 : 1
      diuretic = Math.max(
        diuretic,
        scale * (oral ? pulse(age, 40, 110, 210, 360) : pulse(age, 8, 55, 100, 210)),
      )
      // A finite removable volume and diminishing response prevent unbounded
      // cumulative losses when orders are repeatedly submitted.
      urine += scale * (oral ? rise(age, 45, 315) : rise(age, 10, 165))
    }
    if (id === 'diazepam') sedation = Math.max(sedation, pulse(age, 1, 5, 15, 55))
    if (id === 'potassium') potassiumSupplement = Math.max(potassiumSupplement, rise(age, 65, 195))
    if (id === 'zirconium' || id?.startsWith('polystyrene'))
      potassiumBinder = Math.max(
        potassiumBinder,
        id === 'zirconium' ? rise(age, 65, 240) : rise(age, 180, 400),
      )
    if (
      t.name === '糖補正' &&
      (!id || id === 'glucose') &&
      !/インスリン|判断のみ/.test(t.detail ?? '') &&
      age >= 5
    )
      glucoseAge = Math.min(glucoseAge, age)
  }
  return {
    converted,
    glucagonAge,
    nitrate,
    calciumBlock,
    rateControl,
    vagolytic,
    migraine,
    fever,
    bronchodilation,
    beta,
    steroid,
    diuretic,
    urine: urine <= 1 ? urine : 1 + 2 * (1 - Math.exp(-(urine - 1) / 2)),
    pressor: pressors.pressure,
    pressorPulse: pressors.pulseRate,
    sedation,
    potassiumBinder,
    potassiumSupplement,
    glucoseAge,
  }
}

// The reference patient's initial gas is preserved exactly. Evolve pH by
// the change in the bicarbonate/CO2 ratio to avoid unrelated lab drift.
export function gasPH(ph: number, hco3: number, co2: number, nextHco3: number, nextCO2: number) {
  return ph + Math.log10((nextHco3 * co2) / (nextCO2 * hco3))
}
