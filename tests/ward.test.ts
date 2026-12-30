import test from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, initial, createShift, ivVolume } from '../src/engine'
import { caseReport, cases, renalCase, consultMatches } from '../src/cases'
const demo = () => createShift({ ...initial, scenario: '演習', stop: false })
test('救急外来からの輸液は転棟時にリセットされず予定量で止まる', () => {
  const s = demo(),
    p = s.patients[1],
    pid = p.id
  act(s, {
    type: 'order',
    pid,
    items: [{ kind: 'treat', name: '輸液', detail: '輸液製剤 学習用輸液 A ／ 量 100 mL ／ 速度 100 mL/h' }],
  })
  advance(s, 300)
  assert.ok(p.iv)
  const start = p.iv.started
  act(s, {
    type: 'plan',
    pid,
    plan: { at: s.now, to: '一般病棟', fields: { 点滴: 'ER指示を継続', バイタル: '15分ごと' } },
  })
  advance(s, start + 1800 - s.now)
  assert.equal(p.status, '入院中')
  assert.equal(ivVolume(p, s.now), 50)
  assert.ok(p.nextRead)
  advance(s, p.nextRead - s.now)
  assert.equal(p.readings[0].source, '病棟定時測定')
  advance(s, 2200)
  assert.equal(ivVolume(p, s.now), 100)
  assert.equal(p.iv.stopped, start + 3600)
})
test('日付をまたいだ時刻指定・持参薬と閾値の連絡', () => {
  const s = demo(),
    p = s.patients[1],
    pid = p.id
  act(s, {
    type: 'plan',
    pid,
    plan: {
      at: s.now,
      to: '一般病棟',
      fields: {
        持参薬: '照会中',
        回答期限: '15分後',
        コール基準: '脈拍変動',
        閾値: '110回/分以上',
        持続時間: '5分',
      },
      morning: '06:00',
    },
  })
  advance(s, s.tasks.at(-1)!.end! - s.now)
  assert.equal(p.nextCall, s.now + 900)
  // A ward recheck samples the current curve, independent of the last notification.
  p.c.vitals = { ...p.c.vitals, hr: 120 }
  act(s, { type: 'recheck', pid, minutes: 1 })
  advance(s, 60)
  assert.equal(p.callAfter, s.now + 300)
  const due = s.now + 300
  advance(s, 300)
  assert.equal(p.readings[0].at, due)
  assert.equal(p.readings[0].v.hr, 120)
  assert.ok(s.notices.some((n) => n.at === due && n.text.includes('脈拍変動')))
})
test('撮影部位、専門科と腎疾患モードの整合', () => {
  const s = demo(),
    c = s.patients[0].c
  assert.match(caseReport(c, 'CT', '対象 頭部 ／ 撮影条件 単純')!, /未収載/)
  assert.match(caseReport(c, 'CT', '対象 腹部')!, /右腎/)
  assert.equal(consultMatches(c, '泌尿器科'), true)
  assert.equal(consultMatches(c, '眼科'), false)
  assert.ok(cases.length >= 60)
  const shift = createShift({ ...initial, scenario: '腎臓', hours: 24, pace: '多忙', stop: false })
  advance(shift, 24 * 3600)
  assert.ok(shift.patients.length > 10 && shift.patients.every((x) => renalCase(x.c)))
})
test('重症でない患者が経過時間だけで一律に死亡しない', () => {
  const s = demo()
  advance(s, 24 * 3600)
  assert.equal(s.ended, true)
  assert.ok(s.patients.every((p) => p.status !== '死亡'))
})
test('同時依頼の採血は検体の採取時刻を揃え、血液ガスと再検を分ける', () => {
  const s = demo(),
    pid = s.patients[1].id
  act(s, {
    type: 'order',
    pid,
    items: [
      { kind: 'test', name: '生化学' },
      { kind: 'test', name: '血算' },
      { kind: 'test', name: '血液ガス' },
      { kind: 'test', name: '電解質', delay: 900 },
    ],
  })
  advance(s, 1000)
  const [chem, cbc, gas, later] = s.tasks.filter((t) => t.pid === pid)
  assert.ok(chem.sample)
  assert.equal(chem.sample, cbc.sample)
  assert.equal(chem.report, cbc.report)
  assert.equal(cbc.values?.Hb, s.patients[1].c.labs.Hb)
  assert.ok(gas.sample! > cbc.sample!)
  assert.ok(gas.report! < cbc.report!)
  assert.ok(later.sample! >= later.at + 900)
})
test('専門科相談後の悪化は最新の測定値を伴う状態変化として通知される', () => {
  const s = demo(),
    p = s.patients[0],
    pid = p.id
  act(s, { type: 'order', pid, items: [{ kind: 'consult', name: '泌尿器科' }] })
  advance(s, p.nextChange - s.now)
  assert.equal(p.course, 1)
  advance(s, p.nextChange - s.now)
  assert.equal(p.course, 2)
  assert.equal(p.readings[0].at, s.now)
  assert.ok(s.notices.some((n) => n.at === s.now && n.urgent && n.text.includes('状態変化')))
})

test('一時停止中の方針決定後に届く検査と確認済みの操作は当時の判断情報を変えない', () => {
  const s = demo(),
    p = s.patients[0],
    pid = p.id
  const cbc = s.tasks.find((t) => t.name === '血算')!,
    ct = s.tasks.find((t) => t.name === 'CT')!
  act(s, { type: 'plan', pid, plan: { at: s.now, to: '経過観察', fields: {} } })
  act(s, { type: 'read', pid, id: cbc.id })
  act(s, { type: 'diagnose', pid, diagnoses: [{ name: '急性腎盂腎炎', role: '主病', certainty: '疑い' }] })
  act(s, { type: 'order', pid, items: [{ name: '基本診察', kind: 'exam' }] })
  advance(s, 1800)
  const point = p.plans[0].snapshot!
  assert.equal(point.tests.find((t) => t.id === cbc.id)?.status, '未確認')
  assert.equal(point.tests.find((t) => t.id === ct.id)?.status, '未報告')
  assert.equal(ct.state, '完了')
  assert.equal(cbc.read, true)
  assert.equal(point.diagnoses.length, 0)
  assert.equal(point.known['基本診察'], undefined)
  assert.ok(p.known['基本診察'])
})
