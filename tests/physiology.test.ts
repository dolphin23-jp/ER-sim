import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShift, initial, act, advance } from '../src/engine'
import { sampleLabs, evaluate } from '../src/trajectory'
import { delivered, fluidResponse } from '../src/physiology'
import { regimens } from '../src/drugs'
import { cases } from '../src/cases'
import { topics } from '../src/topics'
import type { Sim, Task } from '../src/model'

const setup = (id: number) =>
  createShift({ ...initial, scenario: '個別', caseIndex: id - 1, stop: false, caseSeed: 0, presentation: 0 })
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
function give(s: Sim, id: string, route?: string) {
  const med = regimens.find((d) => d.id === id && (!route || d.route.includes(route)))!
  doNow(s, med.group, id, med.label + ' ／ ' + med.route)
}
function bag(s: Sim, product: string) {
  doNow(s, '輸液', undefined, '輸液製剤 ' + product + ' ／ 量 500 mL ／ 速度 500 mL/h')
}

test('v0.4 追加分は全てテーマから辿れ、未治療・同時刻では初期値を保持', () => {
  assert.ok(cases.length >= 724)
  assert.ok(topics.length >= 61)
  const covered = new Set(topics.flatMap((t) => t.ids))
  for (let id = 557; id <= cases.length; id++) {
    assert.ok(covered.has(id))
    const s = setup(id)
    const { v, labs } = at(s, 0)
    assert.deepEqual(v, s.patients[0].c.vitals, String(id))
    assert.deepEqual(labs, s.patients[0].c.labs, String(id))
  }
})
test('同じ患者の静注と内服で解熱の立ち上がりが異なり、効果が薄れると戻る', () => {
  const iv = setup(52),
    oral = setup(52)
  give(iv, 'acetaminophen', '静注')
  give(oral, 'acetaminophen', '経口')
  const a = at(iv, 25),
    b = at(oral, 25)
  assert.ok(a.v.temp < b.v.temp && a.v.hr < b.v.hr)
  assert.equal(a.v.spo2, b.v.spo2)
  assert.ok(at(iv, 65).v.temp < a.v.temp)
  assert.equal(at(iv, 340).v.temp, iv.patients[0].c.vitals.temp)
})
test('換気不全で酸素単独のSpO₂変化とNPPV後の血液ガス変化を区別する', () => {
  const oxygen = setup(150),
    vent = setup(150)
  doNow(oxygen, '酸素投与', undefined, '鼻カニュラ 2 L/分')
  doNow(vent, 'NPPV')
  const a = at(oxygen, 35),
    early = at(vent, 5),
    later = at(vent, 35)
  assert.ok(a.v.spo2 > oxygen.patients[0].c.vitals.spo2)
  assert.equal(a.labs['pCO₂'], 70)
  assert.ok(
    later.labs['pCO₂'] < early.labs['pCO₂'] && later.labs.pH > early.labs.pH && later.v.rr < early.v.rr,
  )
  assert.ok(
    Math.abs(later.labs.pH - 6.1 - Math.log10(later.labs['HCO₃⁻'] / (later.labs['pCO₂'] * 0.03))) < 0.02,
  )
})
test('吸入後の脈拍、Kと呼吸数は同じ速度では変わらず、抗コリン薬との違いがある', () => {
  const beta = setup(51),
    other = setup(51)
  give(beta, 'procaterol')
  give(other, 'ipratropium')
  const early = at(beta, 14),
    later = at(beta, 130)
  assert.ok(early.v.hr > at(other, 14).v.hr && early.labs.K < later.labs.K)
  assert.ok(early.v.rr < at(beta, 0).v.rr && later.v.rr < at(beta, 0).v.rr)
})
test('治療時刻と投与済み製剤に応じてNa・Clと腎機能の再検が変わる', () => {
  const saline = setup(325),
    water = setup(325),
    ringer = setup(325)
  bag(saline, '生理食塩液（0.9%）')
  bag(water, '5%ブドウ糖液')
  bag(ringer, '乳酸リンゲル液')
  const before = at(saline, 0),
    a = at(saline, 60),
    b = at(water, 60)
  assert.ok(a.v.sbp > b.v.sbp && a.labs.Na > before.labs.Na && b.labs.Na < before.labs.Na)
  assert.ok(a.labs.Cl > at(ringer, 60).labs.Cl && a.labs['HCO₃⁻'] < at(ringer, 60).labs['HCO₃⁻'])
  assert.equal(a.labs.Cr, before.labs.Cr)
  assert.ok(at(saline, 210).labs.Cr < a.labs.Cr)
  advance(saline, 1800)
  bag(saline, '5%ブドウ糖液')
  const p = saline.patients[0],
    bags = fluidResponse(p, saline.now + 1200)
  assert.ok(bags.saline > 250 && bags.saline < 300 && bags.freeWater > 160)
  assert.equal(bags.saline + bags.freeWater, bags.total)
})
test('利尿薬は徐々に呼吸状態・Kに影響し、無尿の維持透析例には同じ反応を与えない', () => {
  const heart = setup(46),
    anuria = setup(596)
  for (const s of [heart, anuria]) give(s, 'furosemide', '静注')
  assert.ok(at(heart, 70).v.spo2 > at(heart, 12).v.spo2)
  assert.ok(at(heart, 160).labs.K < at(heart, 12).labs.K)
  assert.equal(at(anuria, 70).v.spo2, at(anuria, 0).v.spo2)
  assert.equal(at(anuria, 160).labs.K, at(anuria, 0).labs.K)
})
test('溢水・高K合併例で同量の除水なら呼吸反応は同じだがHDとECUMでKと酸塩基が異なる', () => {
  const run = (mode: string) => {
    const s = setup(596),
      p = s.patients[0]
    doNow(
      s,
      '透析',
      undefined,
      '方式 ' + mode + ' ／ アクセス AVF ／ 時間 3時間 ／ 目標除水量 1800 mL ／ 除水速度 600 mL/h',
    )
    assert.ok(p.dialysisAt)
    advance(s, p.dialysisAt - s.now)
    return at(s, 110)
  }
  const hd = run('HD'),
    ef = run('ECUM')
  assert.equal(hd.v.rr, ef.v.rr)
  assert.ok(hd.labs.K < ef.labs.K && hd.labs.pH > ef.labs.pH && hd.labs.Cr < ef.labs.Cr)
  assert.equal(ef.labs.K, 6.8)
})
test('頻拍停止後の再検心電図のみ洞調律を示し、治療前の記録は変えない', () => {
  const s = setup(126),
    p = s.patients[0]
  const ecg = () => {
    act(s, { type: 'order', pid: p.id, items: [{ name: '心電図', kind: 'test' }] })
    advance(s, 240)
  }
  ecg()
  const first = s.tasks[0]
  give(s, 'verapamil')
  assert.ok(at(s, 0).v.hr > 150)
  advance(s, 600)
  ecg()
  assert.match(first.result!, /頻拍/)
  assert.match(s.tasks.at(-1)!.result!, /洞調律/)
  assert.ok(at(s, 90).v.hr < 100)
  const accessory = setup(445)
  give(accessory, 'verapamil')
  assert.ok(at(accessory, 8).v.sbp < at(accessory, 0).v.sbp)
  assert.ok(at(accessory, 8).v.hr > 160)
})
test('薬剤性低血糖の再燃、経鼻薬の反応制限と重複依頼を分離', () => {
  const s = setup(557)
  give(s, 'glucose')
  assert.ok(at(s, 15).labs.血糖 > at(s, 45).labs.血糖 && at(s, 60).labs.血糖 < 60)
  const g = setup(101),
    poor = setup(117)
  for (const v of [g, poor]) give(v, 'glucagon')
  assert.ok(at(g, 5).labs.血糖 < 60 && at(g, 20).labs.血糖 > 75)
  assert.equal(at(poor, 20).labs.血糖, poor.patients[0].c.labs.血糖)
  act(g, {
    type: 'order',
    pid: g.patients[0].id,
    items: [{ kind: 'treat', name: '糖補正', drugId: 'glucagon', detail: '再投与' }],
  })
  assert.equal(g.tasks.length, 1)
})
test('解熱と感染症の治療、閉塞性病変の経過は別に扱う', () => {
  const s = setup(1),
    blocked = setup(23)
  for (const v of [s, blocked]) {
    bag(v, '乳酸リンゲル液')
    give(v, 'ceftriaxone')
  }
  const early = at(s, 50),
    late = at(s, 310)
  assert.ok(late.v.temp < early.v.temp && late.labs.乳酸 < early.labs.乳酸)
  const partial = at(blocked, 310).r.antibiotic
  assert.ok(partial > 0 && partial < late.r.antibiotic)
  doNow(blocked, '緊急尿路減圧')
  assert.ok(at(blocked, 270).r.antibiotic > partial)
})
test('高血糖下の内因性インスリン所見に低血糖時の注意を表示しない', () => {
  const s = setup(564)
  act(s, { type: 'order', pid: s.patients[0].id, items: [{ kind: 'test', name: '内因性インスリン' }] })
  advance(s, 3 * 3600)
  assert.match(s.tasks[0].result!, /Cペプチド/)
})
test('全製剤で他患者、未投与、判断記録の影響が混ざらず、反応は有限な範囲に収まる', () => {
  const s = setup(52),
    p = s.patients[0]
  for (const drug of regimens) {
    const t: Task = {
      pid: p.id,
      at: s.now,
      end: s.now,
      id: 't',
      state: '完了',
      kind: 'treat',
      name: drug.group,
      drugId: drug.id,
      detail: drug.route,
    }
    s.tasks = []
    const control = at(s, 40)
    s.tasks = [
      { ...t, state: '取消' },
      { ...t, end: s.now + 3600 },
      { ...t, pid: 'unknown' },
    ]
    assert.deepEqual(at(s, 40).v, control.v)
    assert.deepEqual(at(s, 40).labs, control.labs)
    s.tasks = [t]
    for (const n of [0, 3, 10, 45, 120, 400]) {
      const { v, labs } = at(s, n)
      assert.ok(
        [...Object.values(v), ...Object.values(labs)].every((a) => Number.isFinite(a) && a > 0),
        drug.label,
      )
    }
  }
})
test('尿量測定開始後の完了時間だけを記録し、薬剤と輸液交換時刻を反映する', () => {
  const s = setup(46)
  doNow(s, '尿量測定')
  const p = s.patients[0],
    start = s.now
  assert.ok(p.balance)
  assert.equal(p.balance.hours.length, 0)
  give(s, 'furosemide', '静注')
  bag(s, '乳酸リンゲル液')
  advance(s, start + 3599 - s.now)
  assert.equal(p.balance.hours.length, 0)
  advance(s, 1)
  assert.equal(p.balance.hours.length, 1)
  assert.ok(p.balance.hours[0].urine > 200)
  assert.equal(p.balance.hours[0].iv, delivered(p, s.now))
  const other = structuredClone(s)
  advance(s, 7200)
  for (let i = 0; i < 240; i++) advance(other, 30)
  assert.deepEqual(s, other)
  assert.equal(p.balance.hours.length, 3)
  assert.equal(p.balance.hours[2].iv, 500)
})
test('尿閉解除後の再エコーと時間尿量に初回貯留尿は含めない', () => {
  const s = setup(75),
    p = s.patients[0]
  doNow(s, '導尿')
  doNow(s, '尿量測定')
  advance(s, 3600)
  assert.equal(p.balance?.hours[0].urine, 350)
  act(s, { type: 'order', pid: p.id, items: [{ kind: 'test', name: 'エコー', detail: '対象 腹部' }] })
  advance(s, 1200)
  assert.match(s.tasks.at(-1)!.result!, /導尿後/)
  assert.match(p.c.results.エコー, /貯留/)
})
test('未収載と無尿を区別し、無尿時も時間尿量と除水を別々に記録する', () => {
  const s = setup(596),
    p = s.patients[0]
  doNow(s, 'NPPV')
  doNow(
    s,
    '透析',
    undefined,
    '方式 ECUM ／ アクセス AVF ／ 時間 2時間 ／ 目標除水量 1800 mL ／ 除水速度 600 mL/h',
  )
  doNow(s, '尿量測定')
  advance(s, 3600)
  assert.equal(p.balance!.hours[0].urine, 0)
  assert.ok(p.balance!.hours[0].uf > 0 && p.balance!.hours[0].uf < 600)
  const missing = setup(8)
  doNow(missing, '尿量測定')
  assert.equal(missing.patients[0].balance, undefined)
  assert.match(missing.tasks.at(-1)!.result!, /未収載/)
})
test('ブドウ糖液の終了後も簡易血糖と再燃の観察は同じ時間軸で変わる', () => {
  const s = setup(559)
  give(s, 'glucose')
  bag(s, '5%ブドウ糖液')
  advance(s, 3600)
  assert.ok(at(s, 0).labs.血糖 > 70)
  assert.equal(at(s, 0).r.rebound, false)
  assert.equal(at(s, 60).r.rebound, true)
  advance(s, 3600)
  assert.ok(s.notices.some((n) => n.text.includes('冷汗が再び')))
})
test('ケトアシドーシスで輸液により血糖が低下しても酸塩基は自動で正常化しない', () => {
  const s = setup(562)
  bag(s, '乳酸リンゲル液')
  const first = at(s, 0).labs
  advance(s, 25 * 60)
  const next = at(s, 0).labs
  assert.ok(next.血糖 < first.血糖 && next.pH < first.pH)
})
