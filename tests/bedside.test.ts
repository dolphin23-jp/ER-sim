import test from 'node:test'
import assert from 'node:assert/strict'
import { bedsideChoices, bedsideResult } from '../src/bedside'
import { cases, caseReport, makeCase } from '../src/cases'
import { defaultImageArea } from '../src/casesImaging'
import { act, advance, createShift, initial } from '../src/engine'
import { layersFor } from '../src/presentations'

const patient = (id: number, alternate = false, start = 17) =>
  createShift({
    ...initial,
    start,
    scenario: '個別',
    caseIndex: id - 1,
    caseSeed: 0,
    presentation: alternate ? layersFor(cases[id - 1]).length - 1 : 0,
    stop: false,
  })
const ct = (id: number, area: string, setting = '造影') =>
  caseReport(cases[id - 1], 'CT', '対象 ' + area + ' ／ 撮影条件 ' + setting)!

test('解離の病変は撮影部位と造影の有無を反映し、主訴だけでは範囲を広げない', () => {
  for (const id of [446, 726]) {
    const chest = ct(id, '胸部'),
      abd = ct(id, '腹部'),
      pelvis = ct(id, '骨盤')
    assert.match(chest, /内膜フラップ/)
    assert.doesNotMatch(chest, /腸骨|腎動脈/)
    assert.match(abd, /腹部大動脈/)
    assert.doesNotMatch(abd, /鎖骨|腸骨|胸部/)
    assert.match(pelvis, /腸骨/)
    assert.doesNotMatch(pelvis, /鎖骨|下行大動脈|腎動脈/)
    assert.equal(ct(id, '胸腹部'), chest + abd)
    assert.equal(ct(id, '腹骨盤部'), abd + pelvis)
    assert.equal(ct(id, '胸腹骨盤部'), cases[id - 1].results.CT)
    assert.doesNotMatch(ct(id, '胸腹骨盤部', '単純'), /解離|フラップ|真腔/)
    assert.equal(ct(id, '主訴に対応する部位'), ct(id, defaultImageArea(cases[id - 1].chief)))
    assert.match(ct(id, '主訴に対応する部位'), /未収載/)
  }
  assert.equal(defaultImageArea('発熱・腹痛'), '腹部')
  assert.equal(defaultImageArea('手首の痛み'), '四肢')
  assert.equal(defaultImageArea('首の痛み'), '頸部')
  assert.equal(defaultImageArea('めまい・嘔吐が続く'), '頭部')
  assert.doesNotMatch(ct(570, '腹部'), /7 mm/)
  assert.doesNotMatch(ct(570, '骨盤'), /左腎|右水腎症/)
  assert.match(ct(570, '腹骨盤部'), /7 mm/)
  assert.doesNotMatch(caseReport(cases[74], 'エコー', '対象 骨盤')!, /水腎症/)
})

test('単純CTで確認できる解剖所見は残し、血流や造影剤漏出は表示しない', () => {
  assert.match(ct(640, '骨盤', '単純'), /小腸が嵌入/)
  assert.doesNotMatch(ct(640, '骨盤', '単純'), /造影不良|口側/)
  assert.match(ct(640, '腹骨盤部', '単純'), /口側小腸が拡張/)
  assert.match(ct(660, '腹部', '単純'), /高吸収域/)
  assert.doesNotMatch(ct(660, '腹部', '単純'), /骨盤内|漏出/)
  assert.match(ct(660, '腹部'), /漏出/)
  assert.match(ct(653, '腹部', '単純'), /脂肪織濃度/)
  assert.doesNotMatch(ct(653, '腹部', '単純'), /造影不良/)
  assert.doesNotMatch(ct(21, '腹部'), /前立腺/)
  assert.match(ct(21, '骨盤'), /前立腺/)
  assert.match(ct(725, '設定外'), /未収載/)
})

test('全収載画像を対応する撮影範囲で取得でき、簡易指定は同一範囲の詳細指定と一致', () => {
  const sites = ['頭部', '頸部', '胸部', '腹部', '骨盤', '四肢', '脊椎', '胸腹部', '腹骨盤部', '胸腹骨盤部']
  for (const c of cases) {
    for (const name of ['CT', 'MRI', 'エコー', 'X線']) {
      const report = (site: string) => caseReport(c, name, '対象 ' + site + ' ／ 撮影条件 造影')
      assert.equal(report('主訴に対応する部位'), report(defaultImageArea(c.chief)))
      if (c.results[name].includes('未収載')) continue
      assert.ok(
        sites.some((s) => report(s) === c.results[name]),
        c.number + ' ' + name,
      )
    }
  }
})

test('脊椎MRIで頸椎と腰椎の所見を確認でき、骨盤のみでは腰椎の所見は出ない', () => {
  for (const id of [190, 247, 423, 424, 425, 427, 492]) {
    const s = patient(id)
    act(s, {
      type: 'order',
      pid: s.patients[0].id,
      items: [{ kind: 'test', name: 'MRI', detail: '対象 脊椎 ／ 撮影条件 単純' }],
    })
    advance(s, 3000)
    assert.equal(s.tasks[0].result, cases[id - 1].results.MRI)
  }
  assert.match(caseReport(cases[246], 'MRI', '対象 骨盤')!, /未収載/)
})

test('最終健常と発見の時刻を、日付をまたぐ時も来院時刻に結び付ける', () => {
  for (const [id, hour, expected] of [
    [168, 17, /来院当日 16:05.*来院当日 16:20/],
    [168, 0, /来院前日 23:05/],
    [171, 7, /来院前日 22:00.*来院当日 06:00/],
    [694, 17, /来院当日 15:00/],
    [729, 17, /来院当日 16:00/],
  ] as const) {
    const s = patient(id, false, hour)
    const p = s.patients[0]
    for (let i = 0; i < 2; i++) {
      act(s, { type: 'order', pid: p.id, items: [{ kind: 'ask', name: '最終健常時刻' }] })
      advance(s, 180)
      assert.match(p.known.最終健常時刻.text, expected)
    }
  }
})

test('複合経過で陰性の自発痛と陽性の圧痛、現在の意識と過去の返答を区別', () => {
  const p = patient(1, true).patients[0]
  assert.match(bedsideResult(p, 'ask', '発症・経過'), /側腹部痛も自覚しない/)
  assert.doesNotMatch(bedsideResult(p, 'ask', '症状の詳細・経過・誘因'), /右の側腹部を指し/)
  assert.match(bedsideResult(p, 'exam', '基本診察'), /押すと痛む/)
  for (const id of [168, 702]) {
    const p = patient(id, true).patients[0]
    assert.equal(p.v.gcs, 13)
    assert.match(p.c.exam.基本診察, /呼びかけで開眼/)
    assert.doesNotMatch(p.c.exam.基本診察, /明瞭|清明/)
    assert.doesNotMatch(p.c.ask.随伴症状, /意識変化、排尿障害なし/)
  }
  assert.match(
    bedsideResult(patient(168, true).patients[0], 'ask', '発症・経過'),
    /16:20.*言葉が戻った.*16:45.*反応が鈍く/,
  )
})

test('全経過の初回ボタンは共通。各収載回答と身体所見は共通メニューから必ず到達できる', () => {
  const p = patient(1).patients[0]
  const first = JSON.stringify([bedsideChoices(p, 'ask'), bedsideChoices(p, 'exam')])
  for (const [i, c] of cases.entries()) {
    for (const [j] of layersFor(c).entries()) {
      p.c = makeCase(i, 0, j)
      p.known = {}
      if (p.c.vitals.gcs < 15)
        assert.doesNotMatch(
          p.c.exam.基本診察 + p.c.ask.随伴症状,
          /意識清明|返答明瞭|受け答え明瞭|意識変化なし/,
        )
      assert.doesNotMatch(JSON.stringify(p.c.ask), /\d+時\d+分/)
      assert.equal(JSON.stringify([bedsideChoices(p, 'ask'), bedsideChoices(p, 'exam')]), first)
      for (const name of ['持参薬', 'アレルギー']) p.known[name] = { at: p.arrival, text: p.c.ask[name] }
      for (const kind of ['ask', 'exam'] as const) {
        const { main, more } = bedsideChoices(p, kind)
        const answers = [...main, ...more]
          .map((k) => bedsideResult(p, kind, k))
          .join(' ')
          .replace(/（来院(?:当|前)日 \d\d:\d\d）/g, '')
        for (const [k, value] of Object.entries(p.c[kind]))
          assert.ok(answers.includes(value), i + 1 + ' ' + j + ' ' + k + ' ' + value)
      }
    }
  }
})
