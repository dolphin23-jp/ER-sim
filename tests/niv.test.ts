import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, createShift, initial } from '../src/engine'
import { evaluate, sampleLabs } from '../src/trajectory'
import { describeNiv, nivDraft, presets, type NIV } from '../src/niv'
import type { Sim, Request } from '../src/model'
import { cases, caseReport } from '../src/cases'
const run = (id: number) => createShift({ ...initial, scenario: '個別', caseIndex: id - 1, stop: false })
function order(s: Sim, item: Request) {
  act(s, { type: 'order', pid: s.patients[0].id, items: [item] })
  const t = s.tasks.at(-1)!
  advance(s, t.end! - s.now)
  return t
}
function start(s: Sim, niv: NIV) {
  order(s, { kind: 'treat', name: 'NPPV', niv, detail: describeNiv(niv) })
}
function view(s: Sim, min = 0) {
  const p = { ...s.patients[0] },
    at = s.now + min * 60
  evaluate(p, at, s.tasks, 0)
  const labs = sampleLabs(p, at, s.tasks, ['pH', 'pCO₂', 'Hb', '血糖', 'K', 'WBC'], 0)
  return {
    ...p.v,
    note: p.reassessment ?? '',
    pH: labs.pH,
    'pCO₂': labs['pCO₂'],
    Hb: labs.Hb,
    血糖: labs.血糖,
    WBC: labs.WBC,
  }
}
test('呼吸補助のプリセットと圧の整合', () => {
  assert.deepEqual(nivDraft({}), presets.標準)
  assert.equal(nivDraft({ nivE: '12', nivI: '10' }).ipap, 14)
  assert.equal(nivDraft({ nivMode: 'CPAP', nivR: '18' }).rate, 0)
})
test('同じCOPDで酸素化と換気補助を区別し、再設定時は途中の効果を保持する', () => {
  const a = run(150),
    b = run(150)
  start(a, presets.酸素化重視)
  start(b, presets.換気補助重視)
  assert.ok(view(a, 10).spo2 > view(b, 10).spo2)
  assert.ok(view(b, 35).pH > view(a, 35).pH)
  assert.ok(view(a, 35)['pCO₂'] > 70, '高FiO₂のCPAPでは換気補助なしにCO₂が蓄積しうる')
  advance(b, 1800)
  const old = structuredClone(b)
  start(b, presets.酸素化重視)
  advance(old, b.now - old.now)
  assert.equal(view(b)['pCO₂'], view(old)['pCO₂'])
  assert.ok(view(b, 40)['pCO₂'] > view(b)['pCO₂'])
  assert.equal(b.patients[0].niv?.started, old.patients[0].niv?.started)
  order(b, { kind: 'treat', name: '酸素終了' })
  assert.equal(b.patients[0].niv, undefined)
  assert.equal(b.patients[0].oxygen, '室内気')
})
test('圧と循環動態、低換気例のバックアップ回数が反映される', () => {
  const a = run(151),
    b = run(151)
  start(a, { ...presets.標準, rate: 8 })
  start(b, { ...presets.標準, rate: 16 })
  assert.ok(view(a, 32)['pCO₂'] > view(b, 32)['pCO₂'])
  const c = run(733),
    d = run(733)
  start(c, { ...presets.酸素化重視, epap: 12, ipap: 12 })
  start(d, { ...presets.酸素化重視, epap: 5, ipap: 5 })
  assert.ok(view(c, 9).sbp < view(d, 9).sbp)
  assert.ok(view(c, 80).Hb < view(c, 5).Hb)
})
test('非典型例で初報と造影所見を分離する', () => {
  const c = cases[724]
  assert.doesNotMatch(c.story + c.chief, /解離|大動脈|胸痛|背部痛/)
  assert.match(c.exam.両上肢血圧, /94/)
  assert.doesNotMatch(caseReport(c, 'CT', '対象 胸部 ／ 撮影条件 単純')!, /フラップ/)
  assert.match(caseReport(c, 'CT', '対象 胸部 ／ 撮影条件 造影')!, /フラップ/)
  for (const c of cases.slice(724, 736)) assert.ok(c.age >= 70 && c.problems!.length >= 2)
})
test('脳梗塞・感染症では糖補正だけでは異常が残る', () => {
  for (const id of [729, 730]) {
    const s = run(id),
      before = view(s)
    order(s, { kind: 'treat', name: '糖補正', drugId: 'glucose' })
    const after = view(s, 10)
    assert.ok(after.血糖 > 70 && after.gcs > before.gcs && after.gcs < 15)
    assert.match(after.note, id === 729 ? /右上肢/ : /四肢冷感/)
  }
})
test('肺炎と心不全では抗菌薬と利尿薬が異なる所見に作用', () => {
  const a = run(731),
    b = run(731)
  order(a, { kind: 'treat', name: '抗菌薬', drugId: 'ceftriaxone' })
  order(b, { kind: 'treat', name: '利尿薬', drugId: 'furosemide' })
  assert.ok(view(a, 300).WBC < view(b, 300).WBC)
  assert.ok(view(b, 70).spo2 > view(a, 70).spo2)
})
