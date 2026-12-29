import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShift, act, advance, initial, replayConfig } from '../src/engine'
import { cases, makeCase } from '../src/cases'
import { layersFor } from '../src/presentations'
import { sampleLabs } from '../src/trajectory'
import { consults, tests } from '../src/catalog'
import type { Sim } from '../src/model'
function run(dx: string, presentation = 0) {
  const caseIndex = cases.findIndex((c) => c.dx === dx)
  assert.notEqual(caseIndex, -1, dx)
  return createShift({ ...initial, scenario: '個別', caseIndex, presentation, stop: false })
}
function treat(s: Sim, name: string, drugId?: string, detail?: string) {
  const p = s.patients[0]
  act(s, { type: 'order', pid: p.id, items: [{ kind: 'treat', name, detail, drugId }] })
  const t = s.tasks.at(-1)!
  assert.equal(t.name, name)
  advance(s, t.end! - s.now)
  assert.equal(t.state, '完了')
  return t
}
const labs = (s: Sim) =>
  sampleLabs(s.patients[0], s.now, s.tasks, ['K', '血糖', 'Hb', '乳酸', 'BUN', 'Cr'], 0)
test('全症例の各経過を一括・分割で進めても病態・採血・通知は同じになる', () => {
  assert.ok(cases.length >= 300)
  assert.equal(new Set(cases.map((c) => c.dx)).size, cases.length)
  let combinations = 0
  for (const [caseIndex, base] of cases.entries()) {
    for (const department of base.consult ?? []) assert.ok(consults.includes(department), department)
    for (const key of Object.keys(base.results)) assert.ok(tests.includes(key), base.dx + key)
    for (const [presentation, layer] of layersFor(base).entries()) {
      const s = createShift({ ...initial, scenario: '個別', caseIndex, presentation, hours: 4, stop: false })
      const p = s.patients[0]
      assert.equal(p.c.presentation, layer.name)
      act(s, {
        type: 'order',
        pid: p.id,
        items: [
          { kind: 'test', name: '生化学' },
          { kind: 'exam', name: '基本診察' },
          { kind: 'test', name: '血液ガス', delay: 4000 },
        ],
      })
      const other = structuredClone(s)
      advance(s, 14400)
      while (!other.ended) advance(other, 479)
      assert.equal(s.patients.length, 1)
      assert.deepEqual(s, other, p.c.dx)
      for (const { v } of p.readings) {
        assert.ok(
          v.sbp > v.dbp && v.hr > 0 && v.rr > 0 && v.spo2 <= 100 && v.spo2 > 0 && v.gcs >= 3 && v.gcs <= 15,
          p.c.dx,
        )
      }
      for (const seed of [1, 247, 672123, 7451721, 51775045]) {
        const c = makeCase(caseIndex, seed, presentation)
        assert.ok(c.vitals.sbp > c.vitals.dbp && c.age >= 18)
        for (const [key, n] of Object.entries(c.labs))
          assert.ok(Number.isFinite(n) && n >= 0, c.dx + ' ' + key)
      }
      combinations++
    }
  }
  assert.ok(combinations > 600)
})
test('低血糖では投与と効果に時間差があり、SU薬内服例は再発が起こる', () => {
  const s = run('低血糖症'),
    p = s.patients[0]
  const start = p.v.gcs
  treat(s, '糖補正', 'glucose')
  assert.equal(labs(s).血糖, 36)
  advance(s, 299)
  assert.equal(p.v.gcs, start)
  advance(s, 1)
  assert.ok(p.v.gcs > start)
  assert.ok(labs(s).血糖 > 70)
  advance(s, 55 * 60)
  assert.ok(labs(s).血糖 < 60)
  assert.ok(s.notices.some((n) => n.urgent && n.text.includes('冷汗')))
})
test('簡易血糖はベッドサイドで測定し、生化学の採取値は投与後も書き換わらない', () => {
  const s = run('低血糖症'),
    p = s.patients[0]
  act(s, { type: 'order', pid: p.id, items: [{ kind: 'test', name: '生化学' }] })
  advance(s, 90)
  treat(s, '糖補正', 'glucose')
  advance(s, 350)
  act(s, { type: 'order', pid: p.id, items: [{ kind: 'test', name: '簡易血糖' }] })
  const [first, , point] = s.tasks
  advance(s, 70)
  assert.equal(first.state, '結果待ち')
  assert.equal(point.state, '完了')
  assert.ok(point.values!.血糖 > 70)
  advance(s, 1200)
  assert.equal(first.values!.血糖, 36)
})
test('高Kの心筋保護判断や経口薬で直ちにKが低下しない。透析は開始後に変化する', () => {
  const s = run('高カリウム血症'),
    p = s.patients[0],
    before = labs(s).K
  treat(s, '電解質補正', 'calcium-protection', '用量未収載・判断のみ記録')
  treat(s, '電解質補正', 'zirconium')
  advance(s, 180)
  assert.equal(labs(s).K, before)
  treat(s, '透析', undefined, '方式 HD ／ アクセス 新規カテーテル ／ 時間 4時間')
  assert.ok(p.dialysisAt)
  advance(s, p.dialysisAt - s.now)
  assert.equal(s.now, p.dialysisStart)
  const atStart = labs(s)
  advance(s, 3600)
  assert.ok(labs(s).K < atStart.K && labs(s).BUN < atStart.BUN)
})
test('ECUMでは同じ時間のHDと異なり溶質を除去しない', () => {
  const s = run('維持透析患者の溢水')
  treat(s, '透析', undefined, '方式 ECUM ／ アクセス AVF ／ 時間 2時間')
  const baseline = labs(s).BUN
  advance(s, 90 * 60)
  assert.equal(labs(s).BUN, baseline)
})
test('解熱鎮痛薬で低酸素は改善せず、酸素投与で感染症の進行は止まらない', () => {
  const s = run('市中肺炎'),
    p = s.patients[0],
    baseline = p.v.spo2
  treat(s, '解熱鎮痛薬', 'acetaminophen')
  advance(s, 1860)
  assert.equal(p.v.spo2, baseline)
  treat(s, '酸素投与', undefined, 'マスク')
  advance(s, 120)
  assert.ok(p.v.spo2 > baseline)
  advance(s, p.nextChange - s.now)
  assert.equal(p.course, 1)
})
test('抗ヒスタミン薬だけを使用してもアナフィラキシーのショックは改善しない', () => {
  const a = run('蜂刺傷によるアナフィラキシー'),
    b = structuredClone(a)
  treat(a, '抗アレルギー薬', 'epinephrine')
  treat(b, '抗アレルギー薬', 'fexofenadine')
  advance(a, a.patients[0].arrival + 550 - a.now)
  advance(b, b.patients[0].arrival + 550 - b.now)
  assert.ok(a.patients[0].v.sbp > b.patients[0].v.sbp)
  assert.ok(b.patients[0].course > 0)
})
test('輸液量が循環血液量低下の血圧と溢水の呼吸に別の影響を与える', () => {
  for (const dx of ['維持透析患者の溢水', '急性腎障害']) {
    const s = run(dx),
      other = structuredClone(s)
    treat(s, '輸液', undefined, '輸液製剤 生理食塩液 ／ 量 500 mL ／ 速度 500 mL/h')
    advance(s, 2400)
    advance(other, s.now - other.now)
    const a = s.patients[0].v,
      b = other.patients[0].v
    if (dx === '維持透析患者の溢水') assert.ok(a.spo2 < b.spo2)
    else assert.ok(a.sbp > b.sbp)
  }
})
test('薬局への照会後は薬歴を確認でき、聞き直しても情報が失われない', () => {
  const dx = '急性腎盂腎炎',
    i = layersFor(cases[0]).findIndex((l) => l.name.startsWith('薬の情報'))
  assert.ok(i > 0)
  const s = run(dx, i),
    p = s.patients[0]
  for (const name of ['持参薬', '薬局への照会', '持参薬']) {
    act(s, { type: 'order', pid: p.id, items: [{ kind: 'ask', name }] })
    advance(s, 220)
    if (!p.known.薬局への照会) assert.doesNotMatch(p.known.持参薬.text, /アムロジピン/)
    else assert.match(p.known.持参薬.text, /アムロジピン/)
  }
})

test('再燃経過のみ、初期反応の後にアナフィラキシー症状の再出現を通知する', () => {
  const dx = '蜂刺傷によるアナフィラキシー'
  const base = cases.find((c) => c.dx === dx)!
  const layer = layersFor(base).findIndex((l) => l.name.includes('再燃'))
  assert.ok(layer > 0)
  for (const index of [0, layer]) {
    const s = run(dx, index)
    const p = s.patients[0]
    treat(s, '抗アレルギー薬', 'epinephrine')
    advance(s, 100 * 60)
    const sbp = p.v.sbp
    assert.ok(sbp > p.c.vitals.sbp)
    advance(s, 20 * 60)
    assert.equal(p.v.sbp < sbp, index === layer)
    assert.equal(
      s.notices.some((n) => n.urgent && n.text.includes('膨疹と呼吸苦')),
      index === layer,
    )
  }
})
test('透析条件確定後の重複依頼を防ぎ、目標量と時間の両方で除水を制限する', () => {
  for (const goal of ['DWまで', '250 mL', '除水なし']) {
    const s = run('維持透析患者の溢水')
    const p = s.patients[0]
    treat(s, 'NPPV')
    treat(
      s,
      '透析',
      undefined,
      '方式 ECUM ／ アクセス AVF ／ 時間 2時間 ／ 目標除水量 ' + goal + ' ／ 除水速度 500 mL/h',
    )
    act(s, { type: 'order', pid: p.id, items: [{ kind: 'treat', name: '透析', detail: '方式 HD' }] })
    assert.equal(s.tasks.filter((t) => t.name === '透析').length, 1)
    assert.ok(p.dialysisAt)
    advance(s, p.dialysisAt - s.now + 2 * 3600)
    const achieved = goal === 'DWまで' ? 1000 : goal === '250 mL' ? 250 : 0
    assert.ok(s.notices.some((n) => n.text.endsWith('総除水量 ' + achieved + ' mL')))
    assert.equal(p.renalSession?.goal, goal === 'DWまで' ? 4200 : achieved)
  }
})
test('同時刻の溶質変化は間欠と持続で異なり、間欠透析終了後にはKの再上昇がある', () => {
  function dialyze(mode: string) {
    const s = run('高カリウム血症')
    treat(
      s,
      '透析',
      undefined,
      '方式 ' + mode + ' ／ アクセス 新規カテーテル ／ 時間 2時間 ／ 目標除水量 除水なし',
    )
    const p = s.patients[0]
    advance(s, p.dialysisAt! - s.now + 7200)
    const end = labs(s)
    advance(s, 90 * 60)
    return [end.K, labs(s).K, end.BUN]
  }
  const [k, late, bun] = dialyze('HD')
  const [ck, , cbun] = dialyze('CHDF')
  assert.ok(ck > k && cbun > bun && late > k)
})
test('通常当直から再演習に移すと個人差と背景が再現され、診療記録は持ち越さない', () => {
  for (let i = 1; i <= 100; i++) {
    const original = createShift({ ...initial, seed: i * 1895393 })
    const p = original.patients[0]
    act(original, { type: 'order', pid: p.id, items: [{ name: '生化学', kind: 'test' }] })
    const retry = createShift({ ...initial, ...replayConfig(p) })
    assert.deepEqual(retry.patients[0].c, p.c)
    assert.equal(retry.tasks.length, 0)
  }
})
test('補正後に次の投与が完了しても、作用発現待ちの間に前回の血糖値が不連続に戻らない', () => {
  const s = run('低血糖症')
  treat(s, '糖補正', 'glucose')
  advance(s, 25 * 60)
  const previous = labs(s).血糖
  treat(s, '糖補正', 'glucose')
  assert.equal(labs(s).血糖, previous)
})
test('閉塞解除後は尿量の報告が入り、経時的にKと腎機能が変わる', () => {
  const s = run('腎後性急性腎障害'),
    control = structuredClone(s)
  treat(s, '導尿')
  advance(s, 10 * 60)
  assert.equal(labs(s).Cr, labs(control).Cr)
  advance(s, 3 * 3600)
  advance(control, s.now - control.now)
  assert.ok(labs(s).Cr < labs(control).Cr && labs(s).K < labs(control).K)
  assert.ok(s.notices.some((n) => n.text.includes('尿量が多く')))
  assert.ok(s.notices.some((n) => n.urgent && n.text.includes('立ちくらみ')))
})
test('気管支拡張薬の作用は喘息と肺炎で異なり、酸素の終了後は再度の低酸素に注意する', () => {
  const asthma = run('気管支喘息発作'),
    pneumonia = run('市中肺炎')
  for (const s of [asthma, pneumonia]) {
    const p = s.patients[0],
      before = p.v.spo2
    treat(s, '気管支拡張薬', 'salbutamol')
    advance(s, 6 * 60)
    assert.equal(p.v.spo2 > before, s === asthma)
  }
  const p = pneumonia.patients[0]
  treat(pneumonia, '酸素投与', undefined, 'マスク')
  advance(pneumonia, 180)
  const after = p.v.spo2
  treat(pneumonia, '酸素終了')
  advance(pneumonia, 180)
  assert.equal(p.oxygen, '室内気')
  assert.ok(p.v.spo2 < after)
})
