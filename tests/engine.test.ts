import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, advance, available, createShift, initial, pauseDoctor, pending } from '../src/engine'
import { cases, makeCase } from '../src/cases'
import { consults, panels, treatments } from '../src/catalog'
import { isClosed, time, type Plan, type Request, type Sim } from '../src/model'

const A = 'ER-001',
  B = 'ER-002'
const demo = (stop = false) => createShift({ ...initial, scenario: '演習', stop })
const send = (s: Sim, pid: string, ...items: Request[]) => act(s, { type: 'order', pid, items })
function plan(s: Sim, pid: string, to: Plan['to'], fields: Plan['fields'] = {}, morning?: string) {
  return act(s, { type: 'plan', pid, plan: { to, fields, morning, at: s.now } })
}
function task(s: Sim, id: string, name: string) {
  const row = s.tasks.find((t) => t.pid === id && t.name === name)
  assert.ok(row, id + ' ' + name)
  return row
}
function checkAllocation(s: Sim) {
  const active = s.tasks.filter((t) => ['移動中', '実施中'].includes(t.state))
  const staffIds = active.flatMap((t) => t.staff ?? [])
  assert.equal(new Set(staffIds).size, staffIds.length, '同じ職員を重複して割り当てない')
  for (const worker of s.staff) {
    const assignment = active.find((t) => t.staff?.includes(worker.id))
    assert.equal(worker.task, assignment?.id, worker.id)
  }
  const beds = s.patients.filter((p) => available(p) && !['wait', 'ward'].includes(p.bed)).map((p) => p.bed)
  assert.equal(new Set(beds).size, beds.length, '検査外出中のベッドを含めて重複しない')
}

test('演習は2人で開始し、救急接触時、来院時と採取・報告時刻を区別する', () => {
  const s = demo()
  const [a, b] = s.patients
  assert.deepEqual([time(s.now), time(s.end), s.patients.length], ['22:36', '09:00', 2])
  assert.deepEqual([a.id, a.place, a.c.age, a.c.sex], [A, 'er2', 76, '女'])
  assert.deepEqual([b.id, b.place, b.c.age, b.c.sex], [B, 'exam1', 34, '男'])
  assert.deepEqual(
    a.readings.map((r) => [time(r.at), r.v.sbp]),
    [
      ['22:32', 114],
      ['22:09', 112],
      ['22:02', 110],
    ],
  )
  const t = task(s, A, '生化学')
  assert.deepEqual(
    [time(t.sample!), time(t.report!), t.values?.Cr, a.c.past?.Cr],
    ['22:12', '22:34', 1.84, 1.15],
  )
  assert.equal(!!t.read, false)
  act(s, { type: 'read', pid: B, id: t.id })
  assert.equal(!!t.read, false)
  act(s, { type: 'read', pid: A, id: t.id })
  assert.equal(t.read, true)
})

test('患者別の指示下書き、併存診断、R/Oと受診履歴を分離する', () => {
  const s = demo()
  const [a, b] = s.patients
  act(s, { type: 'draft', pid: A, patch: { food: '絶食', water: '可' } })
  act(s, { type: 'draft', pid: B, patch: { transport: '家族' } })
  act(s, {
    type: 'diagnose',
    pid: A,
    diagnoses: [
      { name: '腹痛', role: '主病', certainty: '疑い' },
      { name: '尿管結石', role: '鑑別', certainty: 'R/O' },
      { name: '高血圧症', role: '併存', certainty: '確定' },
    ],
  })
  act(s, { type: 'triage', pid: B, level: 4 })
  plan(s, B, '帰宅', { 帰宅手段: '家族の迎え' })
  assert.deepEqual(a.draft, { food: '絶食', water: '可' })
  assert.deepEqual(b.draft, { transport: '家族' })
  assert.equal(a.diagnoses.length, 3)
  assert.equal(b.diagnoses.length, 0)
  assert.equal(b.triage, 4)
  assert.ok(isClosed(b))
  assert.equal(send(s, B, { kind: 'exam', name: '基本診察' }), '担当を終了した患者です')
  assert.ok(!s.tasks.some((t) => t.pid === B))
})

test('MRI対応中は至急CTでも待機し、他患者の診察は進められる', () => {
  const s = demo()
  const ct = task(s, A, 'CT')
  act(s, { type: 'urgent', pid: A, id: ct.id })
  assert.ok(ct.urgent)
  assert.match(ct.reason ?? '', /技師/)
  send(s, B, { kind: 'exam', name: '基本診察' })
  const b = s.patients[1]
  assert.equal(Object.hasOwn(b.known, '基本診察'), false)
  advance(s, 239)
  assert.equal(ct.state, '待機')
  assert.equal(b.known['基本診察']?.text, b.c.exam['基本診察'])
  advance(s, 1)
  assert.equal(ct.state, '移動中')
  assert.ok(ct.staff?.includes('RT'))
  send(s, B, { kind: 'test', name: 'X線', urgent: true })
  const xr = task(s, B, 'X線')
  assert.equal(xr.state, '待機')
  advance(s, ct.until! - s.now)
  assert.deepEqual([s.patients[0].place, s.patients[0].bed], ['ct', 'er2'])
  checkAllocation(s)
  advance(s, ct.end! - s.now)
  assert.equal(s.patients[0].place, 'er2')
  assert.equal(ct.state, '結果待ち')
  assert.ok(xr.staff?.includes('RT'))
  checkAllocation(s)
  advance(s, ct.report! - s.now)
  assert.equal(ct.result, s.patients[0].c.results.CT)
  checkAllocation(s)
})

test('行き先の変更で未完の診察を保留し、残り時間に応じて再開する', () => {
  const s = demo()
  send(s, B, { kind: 'exam', name: '基本診察' })
  const exam = task(s, B, '基本診察')
  advance(s, exam.until! - s.now + 30)
  const remaining = exam.end! - s.now
  send(s, A, { kind: 'move', name: '移動・処置室2', destination: 'er2' })
  assert.equal(exam.state, '保留')
  assert.equal(exam.remaining, remaining)
  assert.deepEqual(s.patients[1].known, {})
  advance(s, 30)
  assert.equal(s.staff.find((w) => w.id === 'doc')?.place, 'er2')
  act(s, { type: 'resume', pid: B, id: exam.id })
  advance(s, exam.until! - s.now + remaining - 1)
  assert.deepEqual(s.patients[1].known, {})
  advance(s, 1)
  assert.equal(exam.state, '完了')
  assert.ok(s.patients[1].known['基本診察'])
  assert.equal(s.patients[0].known['基本診察'], undefined)
  checkAllocation(s)
})

test('外科当直と転送相談、医師が離れられない作業を区別する', () => {
  const s = demo()
  send(s, A, { kind: 'consult', name: '外科当直' }, { kind: 'consult', name: '三次救急へ転送相談' })
  const first = task(s, A, '外科当直'),
    second = task(s, A, '三次救急へ転送相談')
  assert.deepEqual(first.staff?.slice().sort(), ['doc', '外科'])
  assert.equal(pauseDoctor(s), false)
  assert.equal(second.state, '待機')
  advance(s, first.end! - s.now)
  assert.match(first.result ?? '', /外科/)
  assert.equal(s.staff.find((w) => w.id === '外科')?.task, undefined)
  advance(s, second.end! - s.now)
  assert.match(second.result ?? '', /転送/)
  assert.equal(s.staff.find((w) => w.id === 'doc')?.task, undefined)
  checkAllocation(s)
})

test('検体を採取時点で固定し、結果の公開より前に確認済みにできない', () => {
  const s = demo()
  const b = s.patients[1]
  send(s, B, { kind: 'test', name: '電解質' })
  const lab = task(s, B, '電解質')
  advance(s, lab.end! - s.now)
  assert.ok(lab.sample! < lab.report!)
  const original = b.c.labs.K
  b.c.labs.K = original + 0.1
  advance(s, lab.report! - s.now - 1)
  act(s, { type: 'read', pid: B, id: lab.id })
  assert.equal(!!lab.read, false)
  assert.equal(lab.state, '結果待ち')
  advance(s, 1)
  assert.equal(lab.values?.K, original)
  assert.equal(lab.state, '完了')
})

test('重複依頼を抑え、時刻指定の検査を取消できる', () => {
  const s = demo()
  const item: Request = { kind: 'test', name: '血算', delay: 600 }
  send(s, B, item, item)
  send(s, B, item)
  assert.equal(s.tasks.filter((t) => t.pid === B && pending(t)).length, 1)
  const lab = task(s, B, '血算')
  assert.equal(lab.state, '予約')
  assert.equal(lab.staff, undefined)
  act(s, { type: 'cancel', pid: A, id: lab.id })
  assert.equal(lab.state, '予約')
  act(s, { type: 'cancel', pid: B, id: lab.id })
  advance(s, 601)
  assert.equal(lab.state, '取消')
  assert.equal(lab.sample, undefined)
  checkAllocation(s)
})

test('モニターを開始した患者の測定時刻は更新し、他患者の古い値は書き換えない', () => {
  const s = demo()
  const [a, b] = s.patients
  const old = structuredClone(a.readings)
  send(s, B, { kind: 'treat', name: 'モニター' })
  advance(s, 600)
  assert.ok(b.monitor)
  assert.equal(b.readings[0].source, 'モニター')
  assert.ok(b.readings[0].at > b.readings[1].at)
  assert.deepEqual(a.readings, old)
})

test('透析導入では医師と臨床工学技士を割り当て、条件を残して依頼を完了する', () => {
  const s = createShift({ ...initial, scenario: '腎臓', seed: 741, stop: false })
  const pid = s.patients[0].id
  const detail = '方式 HD ・ 既存AVF ・ 条件指示の入力試験'
  send(s, pid, { kind: 'treat', name: '透析', detail })
  const dialysis = task(s, pid, '透析')
  assert.deepEqual(dialysis.staff?.slice().sort(), ['CE', 'doc'])
  advance(s, dialysis.end! - s.now)
  assert.equal(dialysis.state, '完了')
  assert.equal(dialysis.detail, detail)
  assert.ok(s.notices.some((n) => n.pid === pid && /血液浄化/.test(n.text)))
  checkAllocation(s)
})

test('一般病棟では担当を継続し、照会通知・指示版・日をまたぐ翌朝検査を保持する', () => {
  const s = demo()
  const b = s.patients[1],
    fields = { 持参薬: '照会中', 翌朝検査: '採血と尿検査' }
  plan(s, B, '一般病棟', fields, '06:00')
  assert.equal(b.status, '入院待ち')
  assert.equal(b.morning, 30 * 3600)
  fields.持参薬 = '変更後'
  assert.equal(b.plans[0].fields.持参薬, '照会中')
  advance(s, task(s, B, '一般病棟へ移送').end! - s.now)
  assert.equal(b.status, '入院中')
  assert.equal(b.place, 'ward')
  assert.ok(available(b))
  advance(s, b.nextCall! - s.now)
  assert.ok(b.wardAlert)
  assert.ok(s.notices.some((n) => n.pid === B && /持参薬/.test(n.text)))
  act(s, { type: 'respond', pid: B })
  assert.equal(b.wardAlert, false)
  plan(s, B, '一般病棟', { ...fields, 持参薬: '継続' }, '06:00')
  assert.equal(b.plans.length, 2)
  advance(s, b.morning! - s.now)
  const samples = s.tasks.filter((t) => t.pid === B && t.kind === 'test')
  assert.ok(samples.some((t) => t.name === '尿検査'))
  assert.ok(samples.some((t) => t.name === '血算'))
  assert.ok(samples.every((t) => t.at === 30 * 3600))
  checkAllocation(s)
})

for (const target of ['ICU', 'HCU'] as const) {
  test(target + 'は入室と受諾がそろうまで担当し、遅れた検査結果は移管先に回す', () => {
    const s = demo()
    const b = s.patients[1]
    send(s, B, { kind: 'test', name: '血算' })
    const lab = task(s, B, '血算')
    advance(s, lab.end! - s.now)
    plan(s, B, target)
    act(s, { type: 'handover', pid: B })
    assert.ok(!isClosed(b))
    advance(s, task(s, B, target + 'へ移送').end! - s.now)
    assert.equal(b.status, '引継待ち')
    assert.ok(available(b))
    act(s, { type: 'handover', pid: B })
    assert.equal(b.status, '移管済')
    assert.ok(isClosed(b))
    advance(s, lab.report! - s.now)
    assert.equal(lab.state, '完了')
    assert.equal(b.log.filter((e) => /ユニット担当へ/.test(e.text)).length, 1)
    assert.ok(!s.notices.some((n) => n.pid === B && /血算/.test(n.text)))
  })
}

test('再評価通知とイベント送りは指定境界で止まり、再開時に通知を複製しない', () => {
  const s = demo(true),
    start = s.now
  act(s, { type: 'recheck', pid: B, minutes: 3 })
  advance(s, 2400)
  assert.equal(s.now, start + 180)
  assert.equal(s.speed, 0)
  assert.match(s.stopReason, /再評価/)
  s.speed = 1
  send(s, B, { kind: 'ask', name: '生活・支援' })
  advance(s, 2400, true)
  assert.equal(s.speed, 0)
  assert.ok(s.patients[1].known['生活・支援'])
  assert.equal(s.notices.filter((n) => n.pid === B && /再評価/.test(n.text)).length, 1)
})

test('同じ操作列なら一括進行・分割進行・途中保存からの復元で結果が一致する', () => {
  const s = demo()
  send(s, A, { kind: 'exam', name: 'CVA叩打痛' })
  send(s, B, { kind: 'test', name: '血算' }, { kind: 'test', name: '血液ガス', delay: 60 })
  advance(s, 30)
  const copy = structuredClone(s)
  const target = copy.now + 1800
  advance(s, 1800)
  while (copy.now < target) advance(copy, Math.min(7, target - copy.now))
  assert.deepEqual(copy, s)
})

test('一晩の来院・病態変化・終業が乱数の種から再現でき、閉じた当直は進めない', () => {
  const config = {
    ...initial,
    scenario: '当直' as const,
    hours: 16,
    pace: '多忙' as const,
    stop: false,
    seed: 317,
  }
  const s = createShift(config),
    copy = createShift(config)
  advance(s, 24 * 3600)
  while (!copy.ended) {
    advance(copy, 120)
    checkAllocation(copy)
  }
  assert.deepEqual(copy, s)
  assert.equal(s.now, s.end)
  assert.equal(time(s.end), '09:00')
  assert.equal(s.speed, 0)
  assert.ok(s.patients.length > 2)
  assert.ok(s.notices.some((n) => /搬送予告/.test(n.text)))
  assert.equal(new Set(s.patients.map((p) => p.id)).size, s.patients.length)
  const end = structuredClone(s)
  advance(s, 600)
  assert.deepEqual(s, end)
})

test('症例の個体差は同じ種で再現でき、必要な所見と単位別パネルが揃っている', () => {
  const actions = new Set([...treatments, ...consults, '専門科相談'])
  assert.ok(cases.length >= 2)
  cases.forEach((c, index) => {
    const example = makeCase(index, 1001)
    assert.deepEqual(example, makeCase(index, 1001))
    assert.equal(c.dx, example.dx)
    assert.ok(example.age >= 18)
    assert.ok(example.exam.基本診察)
    assert.ok(example.ask['生活・支援'])
    assert.ok(example.vitals.sbp > example.vitals.dbp)
    assert.ok(example.vitals.spo2 > 0 && example.vitals.spo2 <= 100)
    for (const effect of example.effects) assert.ok(actions.has(effect), c.dx + ' ／ ' + effect)
    for (const name of Object.values(panels).flat())
      assert.ok(Number.isFinite(example.labs[name]), c.dx + ' ／ ' + name)
  })
})

test('搬送予告は接触時バイタルと到着予定を持ち、到着後にだけ検査を依頼できる', () => {
  const s = createShift({ ...initial, pace: '多忙', seed: 317, stop: false })
  while (!s.ended && !s.patients.some((p) => p.status === '搬送中')) advance(s, 60)
  const p = s.patients.find((p) => p.status === '搬送中')
  assert.ok(p)
  assert.match(p.readings[0].source, /救急隊/)
  assert.ok(p.arrival > s.now)
  const order: Request = { kind: 'test', name: '心電図' }
  send(s, p.id, order)
  assert.ok(!s.tasks.some((t) => t.pid === p.id))
  advance(s, p.arrival - s.now)
  assert.ok(available(p))
  assert.equal(p.readings[0].at, p.arrival)
  send(s, p.id, order)
  assert.equal(task(s, p.id, '心電図').at, p.arrival)
})

test('満床時に診療を終えると待合から空いたベッドへ案内する', () => {
  const s = createShift({ ...initial, pace: '多忙', seed: 317, stop: false })
  while (!s.ended && !s.patients.some((p) => available(p) && p.bed === 'wait')) advance(s, 60)
  const waiting = s.patients.find((p) => available(p) && p.bed === 'wait')
  const leaving = s.patients.find((p) => available(p) && p.bed === 'exam1')
  assert.ok(waiting && leaving)
  plan(s, leaving.id, '帰宅')
  assert.equal(waiting.bed, 'exam1')
  assert.equal(waiting.place, waiting.bed)
  checkAllocation(s)
})

test('予約した対処は依頼時に効かず、実施後の測定まで以前の値を保持する', () => {
  const s = demo()
  const p = s.patients[0],
    first = p.readings[0],
    baseline = p.v.temp
  send(s, p.id, { kind: 'treat', name: '解熱鎮痛薬', delay: 30 })
  advance(s, 30)
  const treatment = task(s, p.id, '解熱鎮痛薬')
  advance(s, treatment.end! - s.now - 1)
  assert.equal(p.v.temp, baseline)
  advance(s, 1800)
  assert.equal(p.v.temp, baseline)
  advance(s, 1)
  assert.ok(p.v.temp < baseline)
  assert.equal(first.v.temp, baseline)
})

test('同じ症例の介入前後を比較し、観測記録の時間を逆行させない', () => {
  const s = demo(),
    other = structuredClone(s),
    until = s.patients[0].nextChange
  send(s, A, { kind: 'treat', name: '抗菌薬', drugId: 'ceftriaxone' })
  advance(s, until - s.now)
  advance(other, until - other.now)
  assert.equal(s.now, other.now)
  assert.ok(s.patients[0].course < other.patients[0].course)
  for (const p of [...s.patients, ...other.patients]) {
    assert.ok(p.readings.every((r, i) => r.at <= until && (!i || r.at <= p.readings[i - 1].at)))
  }
})
