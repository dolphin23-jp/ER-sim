import test from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, createShift, initial } from '../src/engine'
import type { Sim, Plan, Request } from '../src/model'
import { trainingPool } from '../src/training'
import { observeCriterion, openItems, wardMessage } from '../src/ward'
const single = (n: number) =>
  createShift({ ...initial, scenario: '個別', caseSeed: 0, presentation: 0, caseIndex: n - 1, stop: false })
function order(s: Sim, r: Request, i = 0) {
  act(s, { type: 'order', pid: s.patients[i].id, items: [r] })
  return s.tasks.at(-1)!
}
function disposition(s: Sim, to: Plan['to'], fields: Plan['fields'] = {}) {
  return act(s, { type: 'plan', pid: s.patients[0].id, plan: { at: s.now, to, fields } })
}
test('120 血液ガスで採取時のCOHbと共通注記を併記し、酸素投与後の再検は独立', () => {
  const s = single(120)
  const t = order(s, { kind: 'test', name: '血液ガス' })
  advance(s, 100)
  order(s, { kind: 'treat', name: '酸素投与', detail: 'デバイス リザーバーマスク ／ 流量 12 L/分' })
  advance(s, 2800)
  assert.equal(t.values?.COHb, 24)
  assert.match(t.result!, /COHb 24%.*静脈血/)
  const later = order(s, { kind: 'test', name: '血液ガス' })
  advance(s, 400)
  assert.ok(later.values!.COHb > 1 && later.values!.COHb < 21)
  assert.equal(t.values?.COHb, 24)
  assert.ok(!order(single(2), { kind: 'test', name: '血液ガス' }).values?.COHb)
})
test('098 HHS 血清浸透圧の計算値が採取時点のNa、血糖、BUNと連動する', () => {
  const s = single(98)
  const first = order(s, { kind: 'test', name: '血清浸透圧' })
  advance(s, 1500)
  assert.equal(first.values?.血清浸透圧, 380.7)
  assert.equal(first.values?.有効浸透圧, 355)
  order(s, { kind: 'treat', name: '輸液', detail: '輸液製剤 乳酸リンゲル液 ／ 量 1000 mL ／ 速度 500 mL/h' })
  advance(s, 300)
  order(s, { kind: 'treat', name: '糖補正', drugId: 'insulin', detail: '持続開始・糖併用を調整' })
  advance(s, 4 * 3600)
  const last = order(s, { kind: 'test', name: '血清浸透圧' })
  advance(s, 1600)
  assert.notEqual(last.values?.血清浸透圧, first.values?.血清浸透圧)
  assert.match(last.result!, /計算値/)
})
test('病棟 尿量の初回コールと応答後再通知。未収載の時間尿は警告のみ', () => {
  const fields = {
    コール基準: '尿量の変化',
    閾値: '20 mL/h未満',
    持続時間: '直ちに',
    尿量: '時間尿',
    連絡先: '当直医',
  }
  for (const id of [75, 315, 312, 19]) {
    const s = single(id),
      p = s.patients[0]
    disposition(s, '一般病棟', fields)
    advance(s, 600)
    assert.ok(p.balance)
    const at = p.balance.start.at
    assert.equal(at, s.now)
    const calls = () => s.notices.filter((n) => n.text.includes('病棟コール ・ 尿量'))
    advance(s, 3599)
    assert.equal(calls().length, 0)
    advance(s, 1)
    assert.equal(calls().length, 1)
    act(s, { type: 'respond', pid: p.id })
    advance(s, 3600)
    assert.equal(calls().length, 2)
    assert.equal(calls()[0].at, at + 7200)
  }
  assert.match(wardMessage(single(2).patients[0], fields), /未収載/)
  assert.match(wardMessage(single(75).patients[0], { ...fields, 尿量: '不要' }), /時間尿/)
})
test('病棟 血糖は報告後のみコール。発熱は実測に紐づく', () => {
  const s = single(98),
    p = s.patients[0]
  disposition(s, '一般病棟', { コール基準: '血糖変動', 閾値: '350 mg/dL以上' })
  advance(s, 610)
  const t = order(s, { kind: 'test', name: '生化学' })
  advance(s, 300)
  assert.ok(!s.notices.some((n) => n.text.includes('病棟コール')))
  advance(s, t.report! - s.now)
  assert.ok(s.notices.some((n) => n.at === t.report && n.text.includes('血糖変動')))
  assert.ok(observeCriterion(s, p, { コール基準: '発熱', 閾値: '39 ℃以上' })?.hit === false)
})
test('MRI実施中の至急救命処置は中止・退室後に実施、撮影結果は報告しない', () => {
  const s = single(163)
  const mri = order(s, { kind: 'test', name: 'MRI' })
  advance(s, 90)
  const t = order(s, { kind: 'treat', name: '緊急胸腔減圧', urgent: true })
  assert.equal(mri.evacuating, true)
  advance(s, 74)
  assert.equal(t.state, '待機')
  advance(s, 1)
  assert.equal(mri.state, '取消')
  assert.equal(t.start, s.now)
  assert.equal(mri.result, undefined)
  assert.equal(s.patients[0].place, s.patients[0].bed)
  advance(s, 300)
  assert.equal(t.state, '完了')
  assert.ok(s.staff.every((x) => !x.task))
})
test('外科系の専門処置中にも別患者の至急気道管理ができる', () => {
  const s = createShift({ ...initial, scenario: '演習', stop: false })
  const surgery = order(s, { kind: 'treat', name: '緊急外科的感染源制御' }, 1)
  advance(s, 45)
  const airway = order(s, { kind: 'treat', name: '気道管理', urgent: true })
  assert.ok(surgery.staff?.includes('外科'))
  assert.ok(airway.staff?.includes('doc'))
  assert.equal(airway.start, s.now)
})
test('相談先の回答なしに手術や転送の受諾を自己申告できない。移送の付き添いを反映', () => {
  const s = single(2),
    p = s.patients[0]
  const plan = { 受入状況: '受諾済み', 付き添い: '医師・看護師' }
  disposition(s, '転送', plan)
  disposition(s, '手術', plan)
  assert.equal(p.plans.length, 0)
  const consult = order(s, { kind: 'consult', name: '三次救急へ転送相談' })
  disposition(s, '転送', plan)
  assert.equal(p.plans.length, 0)
  advance(s, consult.end! - s.now)
  disposition(s, '転送', plan)
  const t = s.tasks.at(-1)!
  assert.ok(t.staff?.includes('doc'))
  advance(s, 600)
  assert.equal(p.status, '転送')
})
test('ICU病床の回答と移管は別で、検査の未完事項を申し送る', () => {
  const s = single(2),
    p = s.patients[0]
  order(s, { kind: 'test', name: '培養' })
  advance(s, 240)
  disposition(s, 'ICU')
  const plan = p.plans.at(-1)!
  assert.equal(plan.fields.受入状況, '回答待ち')
  advance(s, 90)
  assert.equal(plan.fields.受入状況, '受諾済み')
  advance(s, 510)
  assert.equal(p.status, '引継待ち')
  assert.ok(openItems(p, s.tasks, s.now).join().includes('培養'))
  act(s, { type: 'handover', pid: p.id })
  assert.ok(p.handoffItems?.join().includes('培養'))
  assert.equal(p.status, '移管済')
})
test('重症状態が持続すると再評価があり、臓器機能に時間制約のある症例はバイタル不変でも再評価', () => {
  const a = single(437)
  advance(a, 4 * 3600)
  assert.ok(a.patients[0].v.sbp < 60)
  for (const id of [87, 413]) {
    const s = single(id)
    advance(s, 1800)
    assert.ok(s.notices.some((n) => n.urgent && n.text.includes('来院から30分')))
    assert.equal(s.patients[0].status, '救急外来')
  }
})
test('重点演習は通常当直と個別の再現性を壊さず、対象と通常例を混ぜる', () => {
  for (const focusTraining of ['高齢者の複数問題', '非典型の時間依存疾患', '入院後の再悪化'] as const) {
    const config = { ...initial, focusTraining, stop: false }
    const pool = trainingPool(config)
    assert.ok(pool.size >= 3)
    let targeted = 0
    for (let i = 1; i <= 80; i++) {
      const p = createShift({ ...config, seed: Math.imul(i, 2654435761) >>> 0 }).patients[0]
      if (pool.has(p.index) && (focusTraining !== '高齢者の複数問題' || p.c.vulnerability)) targeted++
    }
    assert.ok(targeted >= 15 && targeted < 75)
    assert.equal(trainingPool({ ...config, scenario: '個別' }).size, 0)
  }
  assert.equal(trainingPool(initial).size, 0)
})
test('病棟 再測定後の基準は入室時と5分後に測定し、正常化した場合はコールしない', () => {
  for (const recovers of [true, false]) {
    const s = single(2),
      p = s.patients[0]
    p.c.vitals = { ...p.c.vitals, hr: 130 }
    disposition(s, '一般病棟', { コール基準: '脈拍変動', 閾値: '110回/分以上', 持続時間: '再測定後' })
    advance(s, 600)
    const called = () => s.notices.some((n) => n.text.includes('病棟コール ・ 脈拍変動'))
    assert.equal(p.readings[0].at, s.now)
    assert.equal(called(), false)
    if (recovers) p.c.vitals.hr = 85
    advance(s, 300)
    assert.equal(p.readings[0].at, s.now)
    assert.equal(called(), !recovers)
  }
})
test('眼・陰嚢の症状の追跡と関連科の回答を区別する', () => {
  for (const [id, department, reported] of [
    [87, '泌尿器科', /陰嚢に腫れ/],
    [413, '眼科', /指の本数/],
  ] as const) {
    const s = single(id)
    order(s, { kind: 'consult', name: '皮膚科' })
    advance(s, 1800)
    assert.ok(s.notices.some((n) => n.text.includes('来院から30分') && n.text.includes('専門科相談')))
    order(s, { kind: 'consult', name: department })
    advance(s, 5400)
    assert.ok(s.notices.some((n) => reported.test(n.text) && n.text.includes('専門科対応')))
    const exam = order(s, { kind: 'exam', name: '基本診察' })
    advance(s, exam.end! - s.now)
    assert.match(exam.result!, reported)
  }
})
test('報告済みの血糖1回分だけで異常の持続を判定しない', () => {
  const s = single(98)
  disposition(s, '一般病棟', { コール基準: '血糖変動', 閾値: '350 mg/dL以上', 持続時間: '5分' })
  advance(s, 600)
  order(s, { kind: 'test', name: '簡易血糖' })
  advance(s, 600)
  const calls = () => s.notices.filter((n) => n.text.includes('病棟コール ・ 血糖変動'))
  assert.equal(calls().length, 0)
  assert.ok(s.notices.some((n) => n.text.includes('持続判定には新しい測定値')))
  order(s, { kind: 'test', name: '簡易血糖' })
  advance(s, 240)
  assert.equal(calls().length, 1)
})
