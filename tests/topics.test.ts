import test from 'node:test'
import assert from 'node:assert/strict'
import { cases, caseReport } from '../src/cases'
import { topics } from '../src/topics'
import { targetedTests, panels } from '../src/catalog'
import { extraReports } from '../src/extraReports'
import { act, advance, createShift, initial } from '../src/engine'
import { evaluate, sampleLabs } from '../src/trajectory'
import { layersFor } from '../src/presentations'
const single = (number: number) =>
  createShift({ ...initial, scenario: '個別', caseIndex: number - 1, stop: false })
test('全症例が鑑別テーマに割り当てられ、比較対象の番号は重複しない', () => {
  assert.ok(cases.length >= 556)
  assert.ok(cases.flatMap(layersFor).length >= 1185)
  assert.equal(new Set(topics.map((t) => t.name)).size, topics.length)
  const all = new Set<number>()
  for (const topic of topics) {
    assert.ok(topic.ids.length >= 2 && topic.question.length > 12)
    assert.equal(new Set(topic.ids).size, topic.ids.length)
    for (const number of topic.ids) {
      assert.ok(cases[number - 1], topic.name + number)
      all.add(number)
    }
  }
  assert.equal(all.size, cases.length)
})
test('新着症例の検査値は依頼でき、画像所見は指定部位に限り表示する', () => {
  const fields = new Set(Object.values(panels).flat())
  for (const c of cases.slice(310)) {
    for (const field of Object.keys(c.labs)) assert.ok(fields.has(field), c.dx + ' ' + field)
    for (const [name, sites] of Object.entries(c.region ?? {})) {
      assert.ok(sites.length)
      for (const area of ['頭部', '頸部', '胸部', '腹部', '骨盤', '脊椎', '四肢']) {
        const value = caseReport(c, name, '対象 ' + area + ' ／ 撮影条件 造影')
        assert.equal(value?.includes('未収載'), !sites.includes(area), c.dx + name + area + ' ' + value)
      }
    }
  }
  assert.match(caseReport(cases[491], 'MRI', '対象 脊椎')!, /馬尾/)
})
test('追加検査の参照先が揃い、穿刺に医師と看護師を割り当てる', () => {
  for (const [dx, report] of Object.entries(extraReports)) {
    const c = cases.find((c) => c.dx === dx)!
    for (const [name, value] of Object.entries(report)) {
      assert.ok(name in targetedTests)
      assert.equal(c.results[name], value)
    }
  }
  const s = single(cases.findIndex((c) => c.dx === '細菌性髄膜炎') + 1)
  const p = s.patients[0]
  act(s, {
    type: 'order',
    pid: p.id,
    items: [
      { kind: 'test', name: '髄液検査' },
      { kind: 'exam', name: '基本診察' },
    ],
  })
  const [test, exam] = s.tasks
  assert.equal(test.staff?.length, 2)
  assert.ok(test.staff?.includes('doc'))
  assert.equal(exam.state, '待機')
  advance(s, test.end! - s.now)
  assert.equal(test.state, '結果待ち')
  assert.equal(test.result, undefined)
  advance(s, test.report! - s.now)
  assert.match(test.result ?? '', /好中球/)
})
test('内因性インスリンの所見は治療の前後と検体の取得時刻で変わる', () => {
  const s = single(350)
  const p = s.patients[0]
  act(s, {
    type: 'order',
    pid: p.id,
    items: [
      { kind: 'test', name: '内因性インスリン' },
      { kind: 'treat', name: '糖補正', drugId: 'glucose' },
    ],
  })
  advance(s, 10 * 60)
  act(s, { type: 'order', pid: p.id, items: [{ kind: 'test', name: '内因性インスリン', detail: '再検' }] })
  advance(s, 130 * 60)
  const [early, , late] = s.tasks
  assert.equal(early.state, '完了')
  assert.equal(late.state, '完了')
  assert.match(early.result!, /抑制されていない/)
  assert.match(late.result!, /判断できません/)
})
test('低Na血症では血糖・血清浸透圧・尿電解質の組み合わせが違う', () => {
  const ids = [323, 324, 325, 326, 327, 328, 329]
  const pairs = ids.map((n) => {
    const c = cases[n - 1]
    assert.ok(c.labs.Na < 135)
    return [c.results.血清浸透圧, c.results.尿電解質].join(' ')
  })
  assert.equal(new Set(pairs).size, ids.length)
  assert.ok(cases[325].labs.血糖 > 400)
  assert.match(cases[326].results.血清浸透圧, /直接法/)
})

test('透析で高K血症が改善する反応を低K血症や偽性高K血症には適用しない', () => {
  for (const id of [17, 92, 97, 331, 332, 333, 334, 335, 336]) {
    const s = single(id)
    const p = s.patients[0]
    const now = s.now + 60 * 60
    const untreated = evaluate(p, now, [], 0)
    p.dialysisStart = s.now
    p.renalSession = { mode: 'HD', hours: 4, goal: 0, rate: 0 }
    const treated = evaluate(p, now, [], 0)
    const k = sampleLabs(p, now, [], ['K'], 0).K
    assert.equal(treated.pattern, 'potassium', p.c.dx)
    if (id === 17 || id === 336) {
      assert.ok(k < p.c.labs.K)
      assert.equal(treated.progress, -1)
    } else {
      assert.equal(k, p.c.labs.K, p.c.dx)
      assert.equal(treated.progress, untreated.progress, p.c.dx)
    }
  }
})
