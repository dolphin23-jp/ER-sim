import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, createShift, initial } from '../src/engine'
import type { Sim, Task } from '../src/model'
import { evaluate, potassiumECG, sampleLabs } from '../src/trajectory'
import { delivered } from '../src/physiology'
import { isDialyzing, renalCourse, renalOrder } from '../src/dialysis'
import { describeNiv, presets, type NIV } from '../src/niv'
import { upperObstruction } from '../src/balance'
import { acuteCare } from '../src/acute'

const start = (id: number, caseSeed = 0) =>
  createShift({ ...initial, scenario: '個別', caseIndex: id - 1, presentation: 0, caseSeed, stop: false })
const wait = (s: Sim, minutes: number) => advance(s, s.patients[0].arrival + minutes * 60 - s.now)
function treat(s: Sim, name: string, drugId?: string, detail?: string, niv?: NIV) {
  const before = s.tasks.length
  act(s, { type: 'order', pid: s.patients[0].id, items: [{ kind: 'treat', name, drugId, detail, niv }] })
  assert.equal(s.tasks.length, before + 1, name)
  const t = s.tasks.at(-1)!
  advance(s, t.end! - s.now)
  assert.equal(t.state, '完了', name)
}
function sample(s: Sim) {
  const p = { ...s.patients[0] }
  assert.notEqual(p.status, '死亡')
  const total = delivered(p, s.now)
  const r = evaluate(p, s.now, s.tasks, total)
  const l = sampleLabs(
    p,
    s.now,
    s.tasks,
    ['血糖', 'K', 'pH', 'HCO₃⁻', 'pCO₂', 'AG', 'βヒドロキシ酪酸', 'Cr', 'BUN', '乳酸'],
    total,
  )
  return { v: p.v, r, l }
}
function insulin(s: Sim, managed = true) {
  treat(s, '糖補正', 'insulin', managed ? '持続開始・糖併用を調整' : '持続開始・糖併用なし')
}
function manage(id: number, withGlucose: boolean) {
  const s = start(id)
  treat(s, '輸液', undefined, '輸液製剤 乳酸リンゲル液 ／ 量 1000 mL ／ 速度 500 mL/h')
  insulin(s, withGlucose)
  treat(s, '専門科連携・DKAのK補充管理')
  return s
}
function protect(s: Sim) {
  treat(s, '電解質補正', 'calcium-protection', '実施・心筋保護')
  treat(s, '電解質補正', 'potassium-shift', '実施・GI療法')
}
const hd =
  '方式 HD ／ アクセス 新規カテーテル ／ 時間 2時間 ／ 血流量 100 mL/min ／ 透析液流量 100 mL/min ／ 目標除水量 1000 mL'

test('DKAの再開時は中断中の変化を保持し、その後の実効投与時間で分岐する', () => {
  for (const id of [27, 99, 562]) {
    const s = manage(id, true)
    wait(s, 240)
    treat(s, '糖補正', 'insulin', '持続中止')
    const nadir = sample(s).l.βヒドロキシ酪酸
    wait(s, 420)
    const control = structuredClone(s)
    insulin(s)
    advance(control, s.now - control.now)
    const a = sample(s),
      b = sample(control)
    assert.equal(a.r.metabolic.minutes, b.r.metabolic.minutes)
    assert.deepEqual(a.l, b.l)
    assert.ok(a.l.βヒドロキシ酪酸 > nadir)
    wait(s, 465)
    wait(control, 465)
    assert.ok(sample(s).l.βヒドロキシ酪酸 < sample(control).l.βヒドロキシ酪酸)
  }
})

test('正常血糖DKAの補糖後、中止・糖併用への変更・継続で血糖とケトンが分かれる', () => {
  const s = manage(99, false)
  wait(s, 135)
  assert.ok(sample(s).l.血糖 < 54)
  treat(s, '糖補正', 'glucose', '静注')
  const off = structuredClone(s),
    on = structuredClone(s)
  treat(off, '糖補正', 'insulin', '持続中止')
  insulin(on)
  for (const a of [s, off, on]) wait(a, 240)
  const low = sample(s),
    stop = sample(off),
    glucose = sample(on)
  assert.ok(glucose.l.血糖 > stop.l.血糖 && stop.l.血糖 > low.l.血糖 && low.l.血糖 < 54)
  assert.ok(glucose.l.βヒドロキシ酪酸 < stop.l.βヒドロキシ酪酸 && glucose.v.gcs > low.v.gcs)
})

test('HD後のK再上昇で心電図と危険度を再評価。ECUMは呼吸状態だけを改善する', () => {
  const s = start(17)
  protect(s)
  treat(s, '透析', undefined, hd)
  wait(s, 160)
  const before = sample(s),
    ecg = () => potassiumECG(s.patients[0], s.now, s.tasks) ?? ''
  assert.match(ecg(), /目立たず/)
  wait(s, 360)
  const after = sample(s)
  assert.ok(before.l.K < 5.8 && after.l.K >= 6.5 && after.r.progress > 0 && after.v.hr < before.v.hr)
  assert.match(ecg(), /伝導障害/)
  const q = start(734)
  treat(q, '透析', undefined, '方式 ECUM ／ アクセス 新規カテーテル ／ 時間 2時間 ／ 目標除水量 1000 mL')
  wait(q, 240)
  const outcome = sample(q)
  assert.ok(outcome.v.spo2 > q.patients[0].c.vitals.spo2)
  assert.ok(outcome.r.progress >= 0 && outcome.v.hr < 49)
  assert.equal(outcome.l.K, 6.9)
})

test('透析の準備中止、途中終了、再導入でも既に除水した量と溶質の経過を保つ', () => {
  const s = start(734),
    p = s.patients[0]
  const ecum = '方式 ECUM ／ アクセス 新規カテーテル ／ 時間 2時間 ／ 目標除水量 1000 mL'
  treat(s, '透析', undefined, ecum)
  assert.ok(isDialyzing(p, s.now))
  treat(s, '透析終了')
  assert.ok(!isDialyzing(p, s.now))
  assert.equal(renalCourse(p, s.now).removed, 0)
  treat(s, '透析', undefined, ecum)
  wait(s, 135)
  treat(s, '透析終了')
  const uf = renalCourse(p, s.now).removed
  assert.ok(uf > 400 && uf < 1000)
  treat(s, '透析', undefined, hd)
  assert.equal(renalCourse(p, s.now).removed, uf)
  wait(s, 315)
  const total = renalCourse(p, s.now)
  assert.equal(total.removed, uf + 1000)
  assert.equal(total.sessionRemoved, 1000)
  assert.ok(sample(s).l.K < 6.5)
  assert.ok(!isDialyzing(p, s.now))
  treat(s, '透析', undefined, hd)
  assert.equal(renalCourse(p, s.now).removed, total.removed)
  assert.equal(p.renalHistory?.length, 2)
  assert.ok(renalCourse(p, s.now).soluteTime > 0)
})

test('持続血液濾過で濾過・補液量、希釈方式を変えると溶質と酸塩基に差が出る', () => {
  function run(rate: number, predilution = false) {
    const s = start(17)
    protect(s)
    treat(
      s,
      '透析',
      undefined,
      '方式 CHF ／ アクセス 新規カテーテル ／ 時間 6時間 ／ 血流量 100 mL/min ／ 補液量 ' +
        rate +
        ' mL/h ／ 濾過流量 ' +
        rate +
        ' mL/h ／ 目標除水量 除水なし ／ 補液方式 ' +
        (predilution ? '前希釈' : '後希釈'),
    )
    for (const at of [90, 145]) {
      wait(s, at)
      treat(s, '糖補正', 'glucose', '静注')
    }
    wait(s, 420)
    return sample(s)
  }
  const slow = run(100),
    fast = run(2000),
    pre = run(2000, true)
  assert.ok(slow.l.K > pre.l.K && pre.l.K > fast.l.K)
  assert.ok(slow.l.Cr > fast.l.Cr && slow.l.BUN > fast.l.BUN && fast.l.pH > slow.l.pH)
  assert.equal(fast.r.removed, 0)
  const c = start(17).patients[0].c
  assert.ok(
    renalOrder(c, '方式 HDF ／ 補液量 20 L').flowFactor! >
      renalOrder(c, '方式 HDF ／ 補液量 4 L').flowFactor!,
  )
})

test('上部尿路減圧と導尿を区別し、尿流再開より遅れてCrが低下する。解除不能なら再処置も可能', () => {
  for (const id of [315, 570]) {
    const s = start(id)
    treat(s, '尿量測定')
    const other = structuredClone(s)
    treat(s, '緊急尿路減圧')
    treat(other, '導尿')
    wait(s, 65)
    const p = s.patients[0]
    assert.ok(p.balance!.hours[0].urine > 0)
    assert.equal(sample(s).l.Cr, p.c.labs.Cr)
    wait(s, 360)
    wait(other, 360)
    assert.equal(other.patients[0].balance!.hours.at(-1)!.urine, 0)
    assert.ok(sample(s).l.K < sample(other).l.K && sample(s).l.Cr < sample(other).l.Cr)
  }
  const retry = start(315, 7),
    p = retry.patients[0]
  treat(retry, '緊急尿路減圧')
  assert.ok(!upperObstruction(p, retry.now, retry.tasks).success)
  treat(retry, '緊急尿路減圧')
  assert.ok(upperObstruction(p, retry.now, retry.tasks).success)
})

test('胸腔排液と抗菌薬の反応経路、腎機能と投与間隔の違いを確認', () => {
  const s = start(158),
    control = structuredClone(s)
  treat(s, '抗菌薬', 'pipera', '点滴静注')
  treat(s, '胸腔ドレナージ')
  wait(s, 120)
  wait(control, 120)
  const a = sample(s),
    b = sample(control)
  assert.ok(a.v.spo2 > b.v.spo2 && a.l.乳酸 < b.l.乳酸 && a.r.care.drained > 0 && a.r.antibiotic > 0)
  const c = start(1).patients[0].c
  const dose = (drugId: string, min = 0) =>
    ({ name: '抗菌薬', drugId, end: min * 60, detail: '点滴静注' }) as Task
  const single = acuteCare(c, 12 * 3600, [dose('pipera')])
  const repeat = acuteCare(c, 12 * 3600, [dose('pipera'), dose('pipera', 420)])
  const switched = acuteCare(c, 12 * 3600, [dose('pipera'), dose('ceftriaxone', 420)])
  const missed = acuteCare(c, 12 * 3600, [dose('pipera'), dose('vancomycin', 420)])
  assert.ok(switched.antibiotic > missed.antibiotic)
  assert.equal(missed.antibiotic, single.antibiotic)
  const abscess = start(190).patients[0].c
  const partial = acuteCare(abscess, 3 * 3600, [dose('vancomycin')])
  assert.equal(partial.source, '感染巣ドレナージ')
  assert.ok(partial.antibiotic > 0 && partial.antibiotic < 0.3)
  const persistent = acuteCare(c, 12 * 3600, [dose('ceftriaxone')])
  const aki = acuteCare({ ...c, labs: { ...c.labs, Cr: 4 } }, 12 * 3600, [dose('pipera')])
  assert.ok(
    repeat.antibiotic > single.antibiotic &&
      persistent.antibiotic > single.antibiotic &&
      aki.antibiotic > single.antibiotic,
  )
})

test('NPPV終了、通常酸素への切り替え、再装着でガス変化を引き継ぐ', () => {
  for (const name of ['酸素終了', '酸素投与']) {
    const s = start(150),
      settings = presets.換気補助重視
    const niv = () => treat(s, 'NPPV', undefined, describeNiv(settings), settings)
    niv()
    wait(s, 45)
    const control = structuredClone(s)
    treat(s, name, undefined, name === '酸素投与' ? '鼻カニュラ 2 L/分' : undefined)
    advance(control, s.now - control.now)
    const initial = sample(s).l
    assert.equal(initial['pCO₂'], sample(control).l['pCO₂'])
    wait(s, 55)
    assert.ok(sample(s).l['pCO₂'] > initial['pCO₂'])
    const gap = structuredClone(s)
    niv()
    advance(gap, s.now - gap.now)
    assert.equal(sample(s).l['pCO₂'], sample(gap).l['pCO₂'])
    wait(control, 120)
    assert.ok(sample(control).v.spo2 >= 88)
  }
})

test('昇圧薬は持続し速度変更と終了の効果を追い、利尿薬の再投与後に尿量が再び増える', () => {
  const a = start(82),
    b = start(82),
    c = start(82)
  treat(a, '昇圧薬', 'dopamine', '投与速度 1 μg/kg/分')
  treat(b, '昇圧薬', 'dopamine', '投与速度 5 μg/kg/分')
  treat(c, '昇圧薬', 'norepinephrine', '投与速度 1.0 mL/分')
  for (const s of [a, b, c]) wait(s, 75)
  assert.ok(sample(a).v.sbp < sample(b).v.sbp && sample(b).v.sbp < sample(c).v.sbp)
  treat(c, '昇圧薬', 'norepinephrine', '投与速度 0.5 mL/分')
  wait(c, 90)
  const low = sample(c).r.therapy.pressor
  assert.ok(low > 0 && low < 1)
  treat(c, '昇圧薬終了')
  assert.equal(sample(c).r.therapy.pressor, low)
  wait(c, 105)
  assert.equal(sample(c).r.therapy.pressor, 0)
  const s = start(46)
  treat(s, '尿量測定')
  const give = () => treat(s, '利尿薬', 'furosemide', '静注')
  give()
  wait(s, 180)
  const once = structuredClone(s)
  give()
  wait(s, 360)
  wait(once, 360)
  assert.ok(s.patients[0].balance!.hours.at(-1)!.urine > once.patients[0].balance!.hours.at(-1)!.urine)
  assert.ok(sample(s).l.K < sample(once).l.K)
})

test('DKA・HHSと敗血症で補液、糖代謝、尿路減圧が時間尿量に反映される', () => {
  for (const id of [27, 98, 23]) {
    const s = start(id)
    treat(s, '尿量測定')
    if (id === 23) treat(s, '抗菌薬', 'ceftriaxone')
    treat(s, '輸液', undefined, '輸液製剤 乳酸リンゲル液 ／ 量 1000 mL ／ 速度 500 mL/h')
    const other = structuredClone(s)
    if (id === 23) treat(s, '緊急尿路減圧')
    else insulin(s)
    wait(s, 125)
    wait(other, 125)
    const ledger = s.patients[0].balance!.hours
    const control = other.patients[0].balance!.hours
    assert.equal(ledger.length, 2)
    const secondHour = ledger[1].urine - ledger[0].urine
    const untreated = control[1].urine - control[0].urine
    assert.ok(secondHour > ledger[0].urine)
    if (id === 23) assert.ok(secondHour > untreated)
    if (id === 27) assert.ok(secondHour < untreated)
  }
})
