import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShift, initial, act, advance } from '../src/engine'
import { sampleLabs, evaluate } from '../src/trajectory'
import { delivered } from '../src/physiology'
import { cases } from '../src/cases'
import type { Sim } from '../src/model'

const setup = (id: number) =>
  createShift({
    ...initial,
    scenario: '個別',
    caseIndex: id - 1,
    stop: false,
    caseSeed: 0,
    presentation: layersFor(cases[id - 1]).length - 1,
  })
function doNow(s: Sim, name: string, drugId?: string, detail?: string) {
  const p = s.patients[0]
  act(s, { type: 'order', pid: p.id, items: [{ kind: 'treat', name, drugId, detail }] })
  const t = s.tasks.at(-1)!
  assert.equal(t.name, name)
  advance(s, t.end! - s.now)
  assert.equal(t.state, '完了')
}
function at(s: Sim, minutes: number) {
  const p = s.patients[0],
    now = s.now + 60 * minutes
  const temp = { ...p }
  const r = evaluate(temp, now, s.tasks, delivered(temp, now))
  const labs = sampleLabs(temp, now, s.tasks, Object.keys(p.c.labs), delivered(temp, now))
  return { v: temp.v, r, labs }
}
import { layersFor } from '../src/presentations'
import { variantKey } from '../src/geriatric'
import { makeCase } from '../src/cases'
import { renalOrder, renalCourse } from '../src/dialysis'
test('標準経過を保持し複合経過に限り主訴・併存問題を変更', () => {
  assert.equal(cases.filter(variantKey).length, 226)
  for (const c of cases.filter(variantKey)) {
    const i = c.number! - 1
    const variant = makeCase(i, 17, layersFor(c).length - 1)
    assert.ok(variant.age >= 65 && variant.problems?.length && variant.vulnerability)
    assert.notEqual(variant.chief, c.chief, c.dx)
    assert.equal(makeCase(i, 0, 0).vulnerability, undefined)
    assert.equal(variant.dx, c.dx)
  }
})
test('心予備能の低い感染例で急速な補液後に循環と酸素化が逆方向に変化', () => {
  const fast = setup(1),
    slow = setup(1)
  for (const s of [fast, slow])
    doNow(
      s,
      '輸液',
      undefined,
      '輸液製剤 生理食塩液 ／ 量 500 mL ／ 速度 ' + (s === fast ? 500 : 100) + ' mL/h',
    )
  const a = at(fast, 60),
    b = at(slow, 60)
  assert.ok(a.v.sbp > b.v.sbp && a.v.spo2 < b.v.spo2 && a.v.rr > b.v.rr)
})
test('利尿による酸素化の改善とK・Mg低下', () => {
  const s = setup(46)
  doNow(s, '利尿薬', 'furosemide')
  const a = at(s, 0),
    b = at(s, 160)
  assert.ok(b.v.spo2 > a.v.spo2 && b.labs.K < a.labs.K && b.labs.Mg < a.labs.Mg)
})
test('慢性換気不全では高濃度酸素後にCO₂が蓄積し切替直後は残留', () => {
  const s = setup(150)
  doNow(s, '酸素投与', undefined, 'デバイス 高流量システム ／ 流量 50 L/分 ／ FiO₂ 60%')
  const a = at(s, 0),
    b = at(s, 50)
  assert.ok(b.v.spo2 > a.v.spo2 && b.labs.pH < a.labs.pH && b.v.gcs < a.v.gcs)
  advance(s, 30 * 60)
  doNow(s, '酸素投与', undefined, '鼻カニュラ 2 L/分')
  assert.ok(at(s, 0).r.competing.co2 > at(s, 40).r.competing.co2)
})
test('鎮痛後に遅れて腎機能が変化する', () => {
  const s = setup(37)
  doNow(s, '解熱鎮痛薬', 'loxoprofen', '経口')
  assert.ok(at(s, 60).r.therapy.fever > 0)
  assert.ok(at(s, 420).labs.Cr > at(s, 60).labs.Cr)
})
test('溶質除去と前負荷低下を区別する', () => {
  const s = setup(18),
    p = s.patients[0]
  p.dialysisStart = s.now
  p.dialysisEnd = s.now + 14400
  p.renalSession = renalOrder(p.c, '方式 HD ／ 血流量 200 mL/min ／ 目標除水量 2000 mL ／ 時間 4時間')
  const fast = renalCourse(p, s.now + 3600)
  p.renalSession = renalOrder(p.c, '方式 HD ／ 血流量 100 mL/min ／ 目標除水量 2000 mL ／ 時間 4時間')
  const slow = renalCourse(p, s.now + 3600)
  assert.equal(slow.removed, fast.removed)
  assert.ok(slow.soluteTime < fast.soluteTime)
  assert.ok(at(s, 120).r.competing.preload > 0)
})
test('低血糖の補正後も片麻痺は残存', () => {
  const s = setup(56)
  doNow(s, '糖補正', 'glucose')
  const a = at(s, 0),
    b = at(s, 15)
  assert.ok(a.labs.血糖 < 60 && b.labs.血糖 > 70 && b.v.gcs > a.v.gcs)
  assert.match(s.patients[0].c.exam.基本診察, /右腕/)
})
test('摂取不足時の糖液によるK変化と慢性貧血での希釈', () => {
  const s = setup(114)
  doNow(s, '輸液', undefined, '輸液製剤 5%ブドウ糖液 ／ 量 250 mL ／ 速度 250 mL/h')
  assert.ok(at(s, 60).labs.K < at(s, 0).labs.K)
  const anemia = setup(45)
  doNow(anemia, '輸液', undefined, '輸液製剤 生理食塩液 ／ 量 500 mL ／ 速度 500 mL/h')
  assert.ok(at(anemia, 60).labs.Hb < at(anemia, 0).labs.Hb)
})
