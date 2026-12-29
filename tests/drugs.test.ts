import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inserts } from '../src/drugSources'
import { regimens, drugName, drugUrl } from '../src/drugs'
import { categoryChoices, medicationDraft, prnChoices, oral } from '../src/chartDrugs'
import { treatments } from '../src/catalog'
import { createShift, initial } from '../src/engine'

function fixture() {
  const sim = createShift({ ...initial, scenario: '演習' })
  const patient = sim.patients[0]
  const tasks = sim.tasks.filter((t) => t.pid === patient.id)
  return { patient, tasks }
}
test('薬剤名・適応の組が一意で、全件が版を特定したPMDA資料と結びつく', () => {
  const sources = readFileSync(new URL('../docs/drug-sources.md', import.meta.url), 'utf8')
  assert.equal(new Set(regimens.map(drugName)).size, regimens.length)
  for (const d of regimens) {
    assert.ok(treatments.includes(d.group), d.group)
    assert.ok(sources.includes(drugUrl(d)))
    assert.match(inserts[d.source].pdf, /^\d{6}_\d{7}[A-Z]\d{4}_\d+_\d+$/)
    assert.ok(d.caution && d.route && d.frequency && d.indication && d.limit)
    assert.ok(
      d.doses.every((v) => /[0-9].*(mg|μg|mL|g)/.test(v)),
      d.label,
    )
  }
  assert.ok(oral.every((d) => d.route.startsWith('経口')))
  assert.ok(prnChoices('発熱時').every((d) => d.group === '解熱鎮痛薬'))
})
test('未確認の過敏歴で保留し、確認後は成人用の初期値と経路を提示。再投与時は再確認', () => {
  const ctx = fixture()
  const list = categoryChoices('解熱鎮痛薬')
  const drug = list.find((d) => d.id === 'acetaminophen' && d.route === '経口')!
  const form = { rx: drugName(drug) }
  const draft = () => medicationDraft(ctx, 'rx', list, form)
  assert.equal(draft().dose, '')
  ctx.patient.known.アレルギー = { at: 1, text: '既知の薬剤アレルギーなし' }
  assert.equal(draft().dose, '500 mg')
  assert.match(draft().detail, /経口/)
  assert.ok(medicationDraft(ctx, 'rx', categoryChoices('利尿薬'), form).invalid)
  ctx.tasks.push({ ...ctx.tasks[0], drugId: drug.id })
  assert.equal(draft().dose, '')
})
test('腎機能変化後の投与量の再確認と、薬剤変更時に旧用量が紛れないこと', () => {
  const ctx = fixture()
  ctx.patient.known.アレルギー = { at: 1, text: '既知の薬剤アレルギーなし' }
  const list = categoryChoices('抗菌薬')
  const form = { rx: drugName(list.find((d) => d.id === 'ceftriaxone')!), 'rx.dose': '1 g', 'rx.review': '' }
  const draft = () => medicationDraft(ctx, 'rx', list, form)
  assert.ok(draft().issues.some((t) => t.includes('腎機能')))
  assert.ok(draft().invalid)
  form['rx.review'] = draft().token
  assert.equal(draft().dose, '1 g')
  form.rx = drugName(list.find((d) => d.id === 'cefazolin')!)
  assert.equal(draft().dose, '')
})
test('緊急対応の判断記録は用量を充填せず、選択者の明示的確認が必要', () => {
  for (const id of ['insulin', 'potassium-shift', 'calcium-protection']) {
    const drug = regimens.find((d) => d.id === id)!
    const ctx = fixture()
    const rx = drugName(drug)
    const first = medicationDraft(ctx, 'rx', [drug], { rx })
    assert.ok(first.invalid)
    assert.equal(drug.doses.length, 0)
    const final = medicationDraft(ctx, 'rx', [drug], {
      rx,
      'rx.review': first.token,
      'rx.dose': '判断のみ記録',
    })
    assert.equal(final.invalid, '')
    assert.match(final.detail, /用量未収載/)
  }
})

test('経口薬は直近に測定したGCSを参照し、未測定の変化や古い記録で判定しない', () => {
  const ctx = fixture()
  const p = ctx.patient
  p.known.アレルギー = { at: 1, text: '既知の薬剤アレルギーなし' }
  const oralDrug = regimens.find((d) => d.id === 'acetaminophen' && d.route === '経口')!
  const ivDrug = regimens.find((d) => d.id === 'acetaminophen' && d.route.startsWith('点滴'))!
  const rx = drugName(oralDrug)
  const visible = p.readings[0]
  p.v = { ...p.v, gcs: 8 }
  p.readings = [
    { ...visible, v: { ...visible.v, gcs: 15 } },
    { ...visible, v: { ...visible.v, gcs: 8 } },
  ]
  const before = medicationDraft(ctx, 'rx', regimens, { rx })
  assert.equal(before.dose, '500 mg')
  const manual = { rx, 'rx.review': before.token, 'rx.dose': '300 mg' }
  assert.equal(medicationDraft(ctx, 'rx', regimens, manual).dose, '300 mg')
  p.readings.unshift({ ...visible, at: visible.at + 5, v: { ...visible.v, gcs: 12 } })
  const after = medicationDraft(ctx, 'rx', regimens, manual)
  assert.ok(after.invalid)
  assert.equal(after.dose, '')
  assert.match(after.issues.join(' '), /GCS 12.*嚥下.*経口/)
  assert.equal(medicationDraft(ctx, 'rx', regimens, { rx: drugName(ivDrug) }).dose, '500 mg')
})
test('過敏歴は問診で確認済みの情報から系統と同成分を区別する', () => {
  const ctx = fixture()
  const p = ctx.patient
  const allergy = 'ペニシリン系内服時に全身の蕁麻疹を生じたことがある。'
  p.c = {
    ...p.c,
    allergy,
    ask: { ...p.c.ask, アレルギー: allergy, 過敏歴の詳細: '以前の処方記録にはアモキシシリン。' },
  }
  const check = (id: string) =>
    medicationDraft(ctx, 'rx', regimens, { rx: drugName(regimens.find((d) => d.id === id)!) })
  assert.doesNotMatch(check('amoxicillin').issues.join(' '), /ペニシリン系|同成分/)
  p.known.アレルギー = { at: 1, text: allergy }
  for (const id of ['amoxicillin', 'pipera', 'sulbactam']) {
    assert.match(check(id).issues.join(' '), /ペニシリン系の過敏歴/)
    assert.equal(check(id).dose, '')
  }
  assert.doesNotMatch(check('cefazolin').issues.join(' '), /ペニシリン系の過敏歴/)
  p.known.過敏歴の詳細 = { at: 2, text: p.c.ask.過敏歴の詳細 }
  assert.match(check('amoxicillin').issues.join(' '), /同成分の過敏歴/)
})
test('持参薬は開示済みの成分だけ照合し、剤形・商品名の異なる重複を保留する', () => {
  const ctx = fixture()
  const p = ctx.patient
  p.known.アレルギー = { at: 1, text: '既知の薬剤アレルギーなし' }
  p.c = { ...p.c, meds: ['アセトアミノフェン含有の市販薬'] }
  const draft = (id: string) =>
    medicationDraft(ctx, 'rx', regimens, { rx: drugName(regimens.find((d) => d.id === id)!) })
  p.known.持参薬 = { at: 2, text: '薬剤名を思い出せない。' }
  assert.equal(draft('acetaminophen').dose, '500 mg')
  for (const text of ['アセトアミノフェン含有の市販薬', 'カロナール錠500']) {
    p.known.持参薬 = { at: 3, text }
    assert.match(draft('acetaminophen').issues.join(' '), /同じ成分が持参薬.*最終服用時刻/)
    assert.equal(draft('acetaminophen').dose, '')
  }
  p.known.持参薬 = { at: 4, text: 'サルブタモール吸入薬' }
  assert.equal(draft('salbutamol').dose, '')
  assert.equal(draft('acetaminophen').dose, '500 mg')
})
