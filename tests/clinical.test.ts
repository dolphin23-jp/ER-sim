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
    presentation: 0,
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
  const labs = sampleLabs(
    temp,
    now,
    s.tasks,
    [...Object.keys(p.c.labs), 'βヒドロキシ酪酸'],
    delivered(temp, now),
  )
  return { v: temp.v, r, labs }
}
import { layersFor } from '../src/presentations'
import { makeCase } from '../src/cases'
import { acuteCare, urgentCare } from '../src/acute'
import { regimens } from '../src/drugs'
import type { Task } from '../src/model'
test('全経過の個体差6通りで初期AGとガスを再監査', () => {
  for (const [i, base] of cases.entries())
    for (const j of layersFor(base).keys())
      for (const seed of [0, 1, 247, 672123, 7451721, 51775045]) {
        const b = makeCase(i, seed, j).labs
        assert.ok(b.AG >= 0 && Math.abs(b.AG - (b.Na - b.Cl - b['HCO₃⁻'])) < 0.01, base.dx)
        assert.ok(Math.abs(b.pH - 6.1 - Math.log10(b['HCO₃⁻'] / 0.03 / b['pCO₂'])) < 0.05)
      }
})
test('感染症リスト全76例で反応経路がある。レジオネラにCTRX単剤は効かず後からの無効薬で有効薬は消えない', () => {
  const meds = regimens
    .filter((r) => r.group === '抗菌薬')
    .map((d) => ({ name: '抗菌薬', drugId: d.id, detail: d.route, end: 0 }) as Task)
  const offers = Object.keys(urgentCare).map((name) => ({ name, end: 0 }) as Task)
  const group = cases.filter((c) => c.effects.includes('抗菌薬'))
  // Check an independently enumerated set: filtering only on "effects" had
  // previously let empyema and spinal epidural abscess go untested.
  const expected = [
    1, 13, 23, 29, 30, 31, 44, 52, 81, 82, 86, 88, 90, 142, 152, 155, 156, 157, 158, 178, 190, 198, 200, 203,
    204, 205, 213, 217, 230, 239, 245, 246, 247, 248, 253, 255, 256, 257, 258, 264, 265, 353, 358, 450, 459,
    460, 474, 478, 502, 503, 507, 525, 526, 527, 540, 544, 546, 567, 568, 569, 590, 593, 653, 654, 665, 666,
    667, 671, 672, 675, 679, 715, 730, 731, 732, 736,
  ]
  assert.deepEqual(
    group.map((c) => c.number),
    expected,
  )
  for (const c of group) assert.ok(acuteCare(c, 10800, [...meds, ...offers]).antibiotic > 0, c.dx)
  const leg = cases[155]
  const ctrx = meds.find((t) => t.drugId === 'ceftriaxone')!
  const lv = offers.find((t) => t.name.includes('レボフロキサシン'))!
  assert.equal(acuteCare(leg, 10800, [ctrx]).antibiotic, 0)
  assert.ok(acuteCare(leg, 10800, [lv, ctrx]).antibiotic > 0)
})
test('髄膜炎と閉塞性感染症。抗菌薬の開始と感染源制御を別に評価', () => {
  const s = setup(178)
  doNow(s, '専門科連携・髄膜炎初期抗菌薬')
  assert.ok(at(s, 180).r.antibiotic > 0.5)
  for (const id of [23, 31, 736]) {
    const a = setup(id)
    doNow(a, '抗菌薬', 'ceftriaxone')
    const control = structuredClone(a)
    const end = a.now + 50 * 60
    doNow(a, id === 31 ? '胆道ドレナージ' : '緊急尿路減圧')
    advance(control, end - control.now)
    advance(a, end - a.now)
    const before = at(control, 0),
      after = at(a, 0)
    assert.ok(
      before.r.antibiotic > 0 &&
        after.r.antibiotic > before.r.antibiotic &&
        after.labs.乳酸 < before.labs.乳酸,
    )
  }
})
test('Kは心筋保護で低下せずGIで低下・再上昇。低血糖と患者別の実施履歴', () => {
  const a = setup(17)
  doNow(a, '電解質補正', 'calcium-protection', '実施・心筋保護')
  assert.equal(at(a, 10).labs.K, 7.1)
  assert.ok(at(a, 10).v.hr > at(a, 60).v.hr)
  doNow(a, '電解質補正', 'potassium-shift', '判断のみ記録')
  assert.equal(at(a, 60).labs.K, 7.1)
  doNow(a, '電解質補正', 'potassium-shift', '実施・GI療法')
  assert.equal(at(a, 5).labs.K, 7.1)
  assert.ok(at(a, 60).labs.K < 6.5 && at(a, 270).labs.K > at(a, 60).labs.K)
  assert.ok(at(a, 120).labs.血糖 < 54)
})
test('補液と持続インスリンで血糖・ケトン・AG・Kが異なる速度で変化。中止直後にリセットしない', () => {
  const a = setup(27)
  doNow(a, '輸液', undefined, '輸液製剤 乳酸リンゲル液 ／ 量 1000 mL ／ 速度 500 mL/h')
  doNow(a, '糖補正', 'insulin', '持続開始・糖併用を調整')
  const early = at(a, 30).labs,
    late = at(a, 280).labs
  assert.ok(
    late.血糖 < 210 &&
      late.βヒドロキシ酪酸 > 2 &&
      late.AG < early.AG &&
      late.K < early.K &&
      late.pH > early.pH,
  )
  assert.ok(at(a, 420).r.metabolic.paused)
  advance(a, 60 * 60)
  const old = structuredClone(a)
  doNow(a, '糖補正', 'insulin', '持続中止')
  advance(old, a.now - old.now)
  assert.equal(at(a, 0).labs.血糖, at(old, 0).labs.血糖)
  assert.ok(at(a, 90).labs.βヒドロキシ酪酸 > at(old, 90).labs.βヒドロキシ酪酸)
})
test('正常血糖ケトアシドーシスの糖併用、開始前低K時の保留', () => {
  const a = setup(99),
    b = setup(99),
    c = setup(99)
  c.patients[0].c.labs.K = 3.2
  for (const s of [a, b, c])
    doNow(s, '糖補正', 'insulin', s === a ? '持続開始・糖併用なし' : '持続開始・糖併用を調整')
  assert.ok(at(a, 150).labs.血糖 < 70 && at(b, 150).labs.血糖 > 100)
  assert.equal(at(c, 60).r.metabolic.minutes, 0)
})
test('減圧後に再緊張、胸腔ドレーンで改善を維持。内視鏡後も失ったHbは戻らない', () => {
  const s = setup(163)
  doNow(s, '緊急胸腔減圧')
  assert.ok(at(s, 6).v.sbp > at(s, 45).v.sbp)
  doNow(s, '胸腔ドレナージ')
  advance(s, 3600)
  assert.ok(s.patients[0].v.sbp > 90 && s.patients[0].status !== '死亡')
  const bleed = setup(733)
  doNow(bleed, '緊急内視鏡止血')
  assert.ok(at(bleed, 10).labs.Hb < bleed.patients[0].c.labs.Hb)
  assert.equal(at(bleed, 10).labs.Hb, at(bleed, 100).labs.Hb)
})
test('高濃度酸素で標準経過でもCO₂が蓄積する', () => {
  const s = setup(150)
  doNow(s, '酸素投与', undefined, 'リザーバーマスク 12 L/分')
  assert.ok(at(s, 35).labs['pCO₂'] > 70)
})
test('DKAの補充管理ではK低下を抑え、再検したケトンと同一採取時のAGが追える', () => {
  const s = setup(27)
  doNow(s, '輸液', undefined, '輸液製剤 乳酸リンゲル液 ／ 量 1000 mL ／ 速度 500 mL/h')
  doNow(s, '糖補正', 'insulin', '持続開始・糖併用を調整')
  const control = structuredClone(s)
  doNow(s, '専門科連携・DKAのK補充管理')
  const after = at(s, 420)
  assert.ok(after.labs.K > at(control, 425).labs.K && !after.r.metabolic.paused)
  const p = s.patients[0]
  act(s, {
    type: 'order',
    pid: p.id,
    items: [
      { kind: 'test', name: '血中ケトン体' },
      { kind: 'test', name: '血液ガス' },
      { kind: 'test', name: '血中ケトン体', delay: 3600 },
    ],
  })
  advance(s, 6000)
  const samples = s.tasks.filter((t) => t.name === '血中ケトン体')
  assert.ok(samples[0].values!.βヒドロキシ酪酸 > samples[1].values!.βヒドロキシ酪酸)
  const gas = s.tasks.find((t) => t.name === '血液ガス')!.values!
  assert.ok(Math.abs(gas.AG - gas.Na + gas.Cl + gas['HCO₃⁻']) < 0.02)
})
test('重症化時の再評価猶予と介入後の回復', () => {
  const s = setup(163),
    p = s.patients[0]
  advance(s, 19 * 60)
  assert.ok(p.collapseAt && p.status !== '死亡')
  doNow(s, '緊急胸腔減圧')
  advance(s, 6 * 60)
  assert.equal(p.collapseAt, undefined)
  assert.notEqual(p.status, '死亡')
})
