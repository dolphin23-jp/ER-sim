import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inserts } from '../src/drugSources'
import { regimens, drugUrl, extraIngredients, drugName } from '../src/drugs'
import { categoryChoices, oral, prnChoices, doseLabel, medicationDraft } from '../src/chartDrugs'
import { createShift, initial } from '../src/engine'
import type { Task } from '../src/model'

function regimen(id: string) {
  const found = regimens.find((r) => r.id === id)
  assert.ok(found, id)
  return found
}

test('追加製剤は適応・剤形別に参照版と照合し、持参薬を照合する一般名を持つ', () => {
  const table = readFileSync(new URL('../docs/drug-sources.md', import.meta.url), 'utf8').split('\n')
  assert.ok(Object.keys(extraIngredients).length >= 31)
  for (const [id, ingredient] of Object.entries(extraIngredients)) {
    const drug = regimen(id)
    const source = inserts[drug.source]
    const line = table.find((line) => line.includes(drugUrl(drug)))
    assert.ok(line?.includes(source.revision), id)
    assert.match(line!, /`[0-9a-f]{64}`/)
    assert.match(drug.label, ingredient)
    assert.ok(drug.doses.length > 0, id)
    assert.ok(
      drug.doses.every((dose) => !dose.includes('/日')),
      id,
    )
    assert.ok(categoryChoices(drug.group).includes(drug), id)
  }
  assert.match('ノルバスク錠5mg', extraIngredients.amlodipine)
  assert.match('メプチンエアー', extraIngredients.procaterol)
  assert.match('バルトレックス錠500', extraIngredients.valacyclovir)
  assert.doesNotMatch('ビタミンB12', extraIngredients.thiamine)
  assert.doesNotMatch('グルカゴン様ペプチド', extraIngredients.glucagon)
})

test('循環器薬の開始速度、投与経路、投与所要時間を区別する', () => {
  const drip = regimen('nicardipine')
  assert.equal(drip.route, '持続点滴静注')
  assert.equal(doseLabel(drip), '投与速度')
  assert.equal(doseLabel(regimen('acyclovir')), '体重1 kgあたりの1回量')
  assert.equal(doseLabel(regimen('levetiracetam')), '1回量')
  assert.deepEqual(drip.doses, ['0.5 μg/kg/分'])
  assert.match(drip.caution, /希釈/)
  const tab = regimen('nitroglycerin')
  assert.match(tab.route, /舌下/)
  assert.match(tab.caution, /PDE5/)
  assert.match(regimen('verapamil').route, /5分以上/)
  assert.ok(oral.includes(regimen('amlodipine')))
  for (const d of [tab, drip, regimen('atropine'), regimen('verapamil')]) assert.ok(!oral.includes(d))
})

test('点鼻、吸入、坐剤は経口薬から除外し、発熱時の選択肢に片頭痛薬を混ぜない', () => {
  assert.deepEqual(regimen('glucagon').doses, ['3 mg'])
  assert.match(regimen('glucagon').frequency, /追加投与は行わない/)
  assert.match(regimen('procaterol').doses[0], /20 μg（2吸入）/)
  assert.match(regimen('ipratropium').doses[0], /20 μg（1噴射）/)
  for (const id of ['glucagon', 'procaterol', 'ipratropium', 'diclofenac'])
    assert.ok(!oral.includes(regimen(id)))
  assert.ok(!prnChoices('発熱時').includes(regimen('rizatriptan')))
  assert.ok(prnChoices('発熱時').includes(regimen('ibuprofen')))
})

test('腎機能・透析への注意を表示し、体重あたりの量、投与間隔と速度を区別する', () => {
  const acv = regimen('acyclovir')
  assert.deepEqual(acv.doses, ['5 mg/kg'])
  assert.match(acv.frequency, /8時間/)
  assert.match(acv.route, /1時間以上/)
  assert.match(regimen('vancomycin').route, /60分以上/)
  assert.match(regimen('vancomycin').caution, /血中濃度/)
  assert.match(regimen('magnesiumoxide').caution, /高Mg血症/)
  assert.match(regimen('levetiracetam').route, /mg\/kg\/分/)
  for (const id of ['acyclovir', 'valacyclovir', 'rizatriptan', 'tranexamicacid', 'levetiracetam']) {
    assert.match(regimen(id).caution, /透析/)
  }
})

function draftFor(id: string) {
  const patient = createShift({ ...initial, scenario: '演習' }).patients[0]
  const tasks: Task[] = []
  const drug = regimen(id)
  patient.known.アレルギー = { at: 1, text: '薬剤アレルギーなし' }
  const read = (review?: string) =>
    medicationDraft({ patient, tasks }, 'rx', [drug], {
      rx: drugName(drug),
      'rx.dose': drug.doses[0],
      'rx.review': review ?? '',
    })
  const task: Task = {
    id: 'test',
    pid: patient.id,
    kind: 'treat',
    state: '待機',
    at: 5,
    name: drug.group,
    drugId: id,
  }
  return { patient, tasks, task, read }
}

test('グルカゴンは同患者への指示中・投与後に手動選択でも重複できず、取消後に再選択できる', () => {
  const { tasks, task, read } = draftFor('glucagon')
  const initial = read()
  assert.match(initial.issues.join(' '), /血糖未確認/)
  assert.equal(read(initial.token).dose, '3 mg')
  tasks.push(task)
  for (const state of ['予約', '待機', '実施中', '完了'] as const) {
    task.state = state
    const attempt = read(read().token)
    assert.equal(attempt.dose, '')
    assert.match(attempt.invalid, /追加投与できません.*静注ブドウ糖/)
  }
  task.state = '取消'
  assert.equal(read(read().token).dose, '3 mg')
})

test('問診で開示された過敏歴だけで、抗菌薬・抗ウイルス薬・NSAIDsの薬剤群を照合', () => {
  for (const [id, reported, alert] of [
    ['ampicillin', 'サワシリン', 'ペニシリン系'],
    ['cephalexin', 'セファゾリン', 'セフェム系'],
    ['acyclovir', 'バルトレックス', 'アシクロビル・バラシクロビル'],
    ['valacyclovir', 'ゾビラックス', 'アシクロビル・バラシクロビル'],
    ['ibuprofen', 'ボルタレン', 'NSAIDs'],
    ['diclofenac', 'ロキソニン', 'NSAIDs'],
    ['minocycline', 'ドキシサイクリン', 'テトラサイクリン系'],
  ]) {
    const { patient, read } = draftFor(id)
    patient.c = { ...patient.c, allergy: reported }
    assert.ok(!read().issues.join(' ').includes(alert))
    patient.known.過敏歴の詳細 = { at: 2, text: reported + 'で発疹あり' }
    assert.ok(
      read()
        .issues.join(' ')
        .includes(alert + 'の過敏歴'),
      id,
    )
    assert.equal(read().dose, '')
  }
})

test('持参薬・直近バイタルの変化が投与前の再確認を促す', () => {
  const { patient, read } = draftFor('nitroglycerin')
  patient.c = { ...patient.c, meds: ['シアリス錠'] }
  const before = read()
  assert.doesNotMatch(before.issues.join(' '), /PDE5/)
  assert.equal(read(before.token).invalid, '')
  patient.known.持参薬 = { at: 2, text: 'シアリス錠' }
  const after = read(before.token)
  assert.match(after.issues.join(' '), /PDE5.*併用禁忌/)
  assert.equal(after.dose, '')
  const r = patient.readings[0]
  patient.readings.unshift({ ...r, at: r.at + 60, v: { ...r.v, sbp: 76, dbp: 40, gcs: 11 } })
  const latest = read(after.token)
  assert.match(latest.issues.join(' '), /76\/40 mmHg/)
  assert.match(latest.issues.join(' '), /GCS 11.*舌下投与/)
  assert.equal(latest.dose, '')
})

test('報告済みのMg・Kのみを便秘薬の確認に使う', () => {
  for (const [id, name, value] of [
    ['magnesiumoxide', 'Mg', 5.4],
    ['sennoside', 'K', 2.7],
  ] as const) {
    const { tasks, task, read } = draftFor(id)
    const lab: Task = {
      ...task,
      kind: 'test',
      drugId: undefined,
      state: '結果待ち',
      values: { [name]: value },
    }
    tasks.push(lab)
    const pending = read()
    assert.ok(pending.issues.includes(name + '未確認'))
    assert.equal(read(pending.token).invalid, '')
    lab.state = '完了'
    const current = read(pending.token)
    assert.ok(current.issues.join(' ').includes('直近' + name + ' ' + value))
    assert.equal(current.dose, '')
  }
})
