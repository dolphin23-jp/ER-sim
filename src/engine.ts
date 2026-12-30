import { observeCriterion, openItems, wardMessage, reception } from './ward'
import { urgentCare } from './acute'
import { trainingPool } from './training'
import { localCourse, timeConcern } from './longitudinal'
import { balanceDue, readBalance, startBalance } from './balance'
import { delivered, ivVolume, exposure } from './physiology'
export { ivVolume } from './physiology'
import { panels, samplingProcedures, targetedTests } from './catalog'
import { cases, makeCase, caseReport, consultMatches, renalCase } from './cases'
import { layersFor } from './presentations'
import { bedsideResult } from './bedside'
import { collectSpecial } from './specimen'
import { isDialyzing, renalCourse } from './dialysis'
import { potassiumECG, afterTreatment, evaluate, sampleLabs, schedule } from './trajectory'
import { isClosed, places, time } from './model'
import type { Action, Config, Patient, Plan, Place, Request, Sim, Staff, Task, Vitals } from './model'

export const initial: Config = {
  season: 4,
  day: 6,
  start: 17,
  hours: 16,
  pace: '標準',
  specialty: '一般内科',
  scenario: '当直',
  seed: 1,
  stop: true,
}
const positions: [Staff['role'], string, Place][] = [
  ['医師', 'doc', 'ns'],
  ['看護師', 'Ns1', 'er1'],
  ['看護師', 'Ns2', 'er3'],
  ['看護師', 'Ns3', 'exam2'],
  ['看護師', 'Ns4', 'ns'],
  ['助手', '助手', 'wait'],
  ['放射線技師', 'RT', 'xr'],
  ['検査技師', 'MT', 'lab'],
  ['外科医', '外科', 'resus'],
  ['臨床工学技士', 'CE', 'ward'],
]
export const available = (p: Patient) => !isClosed(p) && p.status !== '搬送中'
export const pending = (t: Task) => t.state !== '完了' && t.state !== '取消'
const busy = (t: Task) => t.state === '移動中' || t.state === '実施中'
const portable = (t: Task) => t.kind === 'consult' || t.kind === 'move'
const specialtyLabs = ['甲状腺機能', 'コルチゾール', '尿電解質', '血中ケトン体', '血清浸透圧', '腹膜透析排液']
const img: Record<string, Place> = { CT: 'ct', MRI: 'mri', X線: 'xr' }
const byId = (s: Sim, id: string) => s.patients.find((p) => p.id === id)
function random(s: Sim) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  return s.seed / 4294967296
}
function record(s: Sim, p: Patient, text: string) {
  p.log.unshift({ at: s.now, text })
}
function notify(s: Sim, p: Patient, text: string, urgent = false, stop = urgent) {
  record(s, p, text)
  s.notices.unshift({ pid: p.id, text, urgent, read: false, at: s.now, id: ++s.seq })
  if (stop && s.config.stop) {
    s.speed = 0
    s.stopReason = p.id + '　' + text
  }
}
function measure(s: Sim, p: Patient, source: string) {
  // Sample the curve at the actual measurement, without advancing a disease
  // stage or replacing the last state used by scheduled change notifications.
  let v = p.v
  if (s.now > p.arrival && !isClosed(p)) {
    const observation = { ...p }
    evaluate(observation, s.now, s.tasks, delivered(p, s.now))
    v = observation.v
  }
  p.readings.unshift({ at: s.now, source, v: { ...v }, oxygen: p.oxygen })
  if (p.readings.length > 300) p.readings.length = 300
}
function pick(s: Sim) {
  const h = (s.now / 3600) % 24,
    day = (s.config.day + Math.floor(s.now / 86400)) % 7
  const training = trainingPool(s.config)
  const focused = training.size > 0 && random(s) < 0.35
  const weights = cases.map((c, i) => {
    if (focused && !training.has(i)) return 0
    const kidney = renalCase(c),
      fresh = s.used.slice(-Math.min(12, Math.floor(cases.length / 2))).includes(i)
    return (
      Math.max(0.01, c.weight) *
      (c.season === s.config.season ? 2.2 : 1) *
      (c.route === '徒歩' && [0, 6].includes(day) ? 1.35 : 1) *
      ((h < 6 || h > 21) && /転倒|骨折|外傷|アルコール/.test(c.dx) ? 1.6 : 1) *
      (h < 6 && c.route === '徒歩' ? 0.55 : 1) *
      (c.severity >= 4 ? 1.4 : 1) *
      (s.config.scenario === '腎臓'
        ? kidney
          ? 1
          : 0
        : s.config.specialty === '腎臓内科' && kidney
          ? 2
          : 1) *
      (fresh ? 0.04 : 1)
    )
  })
  let draw = random(s) * weights.reduce((a, b) => a + b, 0)
  const idx = weights.findIndex((w) => (draw -= w) < 0)
  const index = idx < 0 ? 0 : idx
  return { index, layer: focused ? training.get(index) : undefined }
}
function nextVisit(s: Sim) {
  const hour = (s.now / 3600) % 24,
    weekend = [0, 6].includes((s.config.day + Math.floor(s.now / 86400)) % 7)
  const avg =
    { ゆったり: 85, 標準: 43, 多忙: 19 }[s.config.pace] *
    (hour >= 0 && hour < 6 ? 1.65 : 1) *
    (weekend ? 0.86 : 1)
  s.nextArrival = s.now + Math.round(60 * avg * (0.3 + random(s) * 1.4))
}
function room(s: Sim, p: Patient): Place {
  const occupied = new Set(
    s.patients
      .filter(available)
      .filter((other) => other !== p)
      .map((q) => q.bed),
  )
  const rank = p.triage ?? p.c.severity
  const candidates: Place[] =
    rank <= 2
      ? ['resus', 'er1', 'er2', 'er3', 'er4', 'exam1', 'exam2']
      : rank === 3
        ? ['er2', 'er3', 'er1', 'er4', 'exam2', 'exam1']
        : ['exam1', 'exam2', 'er4', 'er3', 'er2', 'er1']
  return candidates.find((loc) => !occupied.has(loc)) ?? 'wait'
}
function arrive(s: Sim, p: Patient, announce = true) {
  p.status = '救急外来'
  p.place = p.bed = room(s, p)
  p.monitor = p.place === 'resus'
  if (p.monitor) p.nextMonitor = s.now + 120
  measure(s, p, '来院時')
  if (announce) notify(s, p, p.c.route + 'で到着 ・ ' + p.c.chief, p.c.severity <= 2, true)
  else record(s, p, p.c.route + 'で到着')
  if (!s.focus || !s.patients.some((x) => x.id === s.focus && available(x))) s.focus = p.id
}
function introduce(s: Sim, pick: number | { index: number; layer?: number }, instant = false, demo = false) {
  const index = typeof pick === 'number' ? pick : pick.index
  const single = s.config.scenario === '個別'
  const caseSeed = demo ? 0 : single ? (s.config.caseSeed ?? 0) : Math.floor(random(s) * 2 ** 31)
  const c = makeCase(
    index,
    caseSeed,
    single ? s.config.presentation : typeof pick === 'number' ? undefined : pick.layer,
  )
  const arrival = s.now + (instant || c.route !== '救急搬送' ? 0 : Math.round(300 + random(s) * 480))
  const p: Patient = {
    id: 'ER-' + String(s.patients.length + 1).padStart(3, '0'),
    index,
    caseSeed,
    c,
    arrival,
    place: 'entrance',
    bed: 'entrance',
    status: '搬送中',
    v: { ...c.vitals },
    readings: [],
    oxygen: '室内気',
    monitor: false,
    course: 0,
    nextChange: arrival + (c.decline ?? 90) * 60,
    known: {},
    draft: {},
    diagnoses: [],
    log: [],
    plans: [],
    calls: 0,
  }
  if (timeConcern(p)) p.nextSafety = arrival + 1800
  s.used.push(index)
  s.patients.push(p)
  if (arrival === s.now) arrive(s, p, !instant)
  else {
    measure(s, p, '救急隊接触時')
    notify(s, p, '搬送予告 ・ ' + c.chief + '　' + time(arrival) + ' 到着予定', c.severity <= 2, true)
  }
  return p
}
// Reproduce the original patient, without carrying their chart or treatment back.
export function replayConfig(p: Patient): Partial<Config> {
  const presentation = layersFor(cases[p.index]).findIndex((l) => l.name === p.c.presentation)
  return {
    scenario: '個別',
    caseIndex: p.index,
    caseSeed: p.caseSeed,
    presentation: Math.max(0, presentation),
  }
}
export function createShift(config: Config): Sim {
  const start = config.scenario === '演習' ? 81360 : config.start * 3600
  const s: Sim = {
    version: 1,
    config: { ...config },
    now: start,
    end: start + config.hours * 3600,
    speed: 1,
    ended: false,
    seed: config.seed >>> 0,
    seq: 0,
    staff: positions.map(([role, id, place]) => ({
      role,
      id,
      place,
      from: place,
      depart: start,
      arrive: start,
    })),
    tasks: [],
    patients: [],
    notices: [],
    nextArrival: 0,
    used: [],
    focus: '',
    stopReason: '',
    blockedUntil: 0,
  }
  if (config.scenario === '演習') {
    s.config.season = 4
    s.config.day = 6
    s.config.start = 22
    s.end = 33 * 3600
    s.now = 22 * 3600 + 540
    const a = introduce(s, 0, true, true)
    a.bed = a.place = 'er2'
    a.readings[0].v.sbp = 112
    a.readings[0].v.dbp = 68
    a.readings.push({
      at: s.now - 420,
      v: { ...a.v, sbp: 110, dbp: 68 },
      source: '救急隊接触時',
      oxygen: '室内気',
    })
    a.log.push({ at: s.now - 240, text: '救急隊から搬送予告' })
    s.now += 180
    record(s, a, '採血を実施')
    for (const name of ['血算', '生化学', '炎症反応', '電解質']) {
      const t = queue(s, a, { kind: 'test', name })
      t.start = t.sample = s.now
      t.end = t.report = start - 120
      t.state = '完了'
      t.values = snapshot(s, a, name)
    }
    s.now = start - 900
    const b = introduce(s, 1, true, true)
    b.place = b.bed = 'exam1'
    s.now += 120
    measure(s, b, '受付')
    s.now = start - 480
    queue(s, a, { kind: 'test', name: 'CT', detail: '腹部' })
    record(s, a, '腹部CTを依頼')
    s.now = start - 240
    measure(s, a, '看護師')
    s.now = start - 120
    notify(s, a, '採血結果を受信 ・ 22:12採取')
    s.now = start
    s.blockedUntil = start + 240
    const tech = s.staff.find((w) => w.id === 'RT')!
    tech.place = tech.from = 'mri'
    s.nextArrival = s.end + 1
  } else if (config.scenario === '個別') {
    introduce(s, config.caseIndex ?? 0, true)
    s.nextArrival = s.end + 1
  } else {
    introduce(s, pick(s), true)
    nextVisit(s)
  }
  dispatch(s)
  return s
}
function queue(s: Sim, p: Patient, r: Request): Task {
  const t: Task = { ...r, id: 'T' + ++s.seq, pid: p.id, at: s.now, state: r.delay ? '予約' : '待機' }
  s.tasks.push(t)
  return t
}
function release(s: Sim, t: Task) {
  for (const w of s.staff)
    if (w.task === t.id) {
      if (w.arrive > s.now && w.arrive - s.now > (w.arrive - w.depart) / 2) w.place = w.from
      w.arrive = w.depart = s.now
      w.from = w.place
      delete w.task
    }
  const p = byId(s, t.pid)
  if (p && img[t.name] && p.place === img[t.name]) p.place = p.bed
}
function close(s: Sim, p: Patient, status: Patient['status']) {
  if (['移管済', '転送', '手術'].includes(status)) {
    p.handoffItems = openItems(p, s.tasks, s.now)
    const dest = p.plans.at(-1)?.fields.受入先 || p.plans.at(-1)?.to || status
    record(s, p, dest + 'へ申し送り完了 ・ ' + (p.handoffItems.join(' ／ ') || '未完事項なし'))
  }
  p.status = status
  p.closedAt = s.now
  p.wardAlert = false
  for (const t of s.tasks)
    if (t.pid === p.id && pending(t) && t.state !== '結果待ち') {
      release(s, t)
      t.state = '取消'
      t.reason = '担当終了'
    }
  p.followup =
    status === '帰宅'
      ? p.course > 0 || p.c.severity <= 2
        ? '再受診の可能性を振り返る'
        : '外来での経過確認'
      : status === '移管済'
        ? 'ユニット担当が継続管理'
        : status === '転送'
          ? '転送先の専門診療に引き継ぎ'
          : status === '死亡'
            ? '院内で死亡確認'
            : '外科系当直へ引き継ぎ'
  notify(s, p, status + ' ・ ' + p.followup, status === '死亡')
}
const partnerProcedures = new Set([
  '緊急外科的感染源制御',
  '胆道ドレナージ',
  '感染巣ドレナージ',
  '緊急内視鏡止血',
  '緊急尿路減圧',
])
const immediate = (t: Task) =>
  t.urgent &&
  t.kind === 'treat' &&
  (['酸素投与', '気道管理', 'NPPV', '緊急胸腔減圧', '胸腔ドレナージ', '昇圧薬'].includes(t.name) ||
    ['glucose', 'calcium-protection', 'potassium-shift', 'epinephrine'].includes(t.drugId ?? ''))
function leaveScanner(s: Sim, t: Task) {
  if (!img[t.name] || !busy(t) || t.evacuating) return false
  const p = byId(s, t.pid)!
  if (t.state === '移動中') {
    release(s, t)
    t.state = '取消'
    t.reason = '撮影前に引き返し'
    record(s, p, t.name + 'への移動を中止')
  } else {
    t.evacuating = true
    t.end = s.now + 75
    t.reason = '撮影中止・安全に退室中'
    record(s, p, t.name + 'を中止 ・ 退室後に処置（75秒）')
  }
  return true
}
function requirements(t: Task): Staff['role'][] {
  if (t.kind === 'ask' || t.kind === 'exam' || t.kind === 'move') return ['医師']
  if (t.kind === 'transfer') {
    if (t.detail === '医師・看護師') return ['医師', '看護師', '助手']
    if (t.detail === '助手' || t.detail === '家族') return ['助手']
    return ['看護師', '助手']
  }
  if (partnerProcedures.has(t.name) || t.assistance) return ['外科医', '看護師']
  if (t.kind === 'consult') return t.name === '外科当直' ? ['医師', '外科医'] : ['医師']
  if (img[t.name]) return ['看護師', '助手', '放射線技師']
  if (t.name === '透析' || t.name === '透析終了') return ['医師', '臨床工学技士']
  if (t.kind === 'test' && samplingProcedures.includes(t.name)) return ['医師', '看護師']
  if (t.kind === 'test' && t.name === '眼圧測定') return ['医師']
  if (t.kind === 'test' && targetedTests[t.name] != null) return ['看護師', '検査技師']
  if (urgentCare[t.name]) return t.name.startsWith('専門科連携') ? ['看護師'] : ['医師', '看護師']
  if (t.name === 'NPPV') return ['医師', '看護師']
  if (['エコー', '気道管理', '創処置', '固定', '止血'].includes(t.name)) return ['医師', '看護師']
  if (t.name === '簡易血糖') return ['看護師']
  if (specialtyLabs.includes(t.name) || panels[t.name] || ['尿検査', '培養', '迅速検査'].includes(t.name))
    return ['看護師', '検査技師']
  return ['看護師']
}
function duration(t: Task) {
  if (t.kind === 'move') return 1
  if (t.name === '薬局への照会') return 150
  if (t.kind === 'ask') return 40
  if (t.kind === 'exam') return t.name === '基本診察' ? 180 : 55
  if (t.kind === 'consult') return 150
  if (t.kind === 'transfer') return 420
  if (t.drugId === 'epinephrine' || t.drugId === 'glucose' || t.drugId === 'glucagon') return 45
  if (urgentCare[t.name]) return urgentCare[t.name] * 60
  if (t.drugId === 'calcium-protection') return 90
  if (t.drugId === 'verapamil') return 300
  if (t.kind === 'test' && samplingProcedures.includes(t.name)) return t.name === '髄液検査' ? 1200 : 900
  if (t.kind === 'test' && t.name === '眼圧測定') return 300
  if (t.name === '透析') return 180
  if (t.name === '透析終了' || t.name === '昇圧薬終了') return 60
  if (t.name === '簡易血糖') return 35
  return (
    (
      {
        CT: 480,
        MRI: 1200,
        X線: 240,
        エコー: 270,
        心電図: 180,
        末梢路確保: 270,
        バイタル再測定: 60,
        気道管理: 300,
        創処置: 600,
        固定: 420,
      } as Record<string, number>
    )[t.name] ?? (panels[t.name] ? 60 : 150)
  )
}
function waitForResult(t: Task) {
  if (t.kind !== 'test' || t.name === '簡易血糖') return 0
  if (targetedTests[t.name] != null) return targetedTests[t.name] * 60
  if (t.name === '培養') return 86400
  if (specialtyLabs.includes(t.name)) return ['コルチゾール', '甲状腺機能'].includes(t.name) ? 3600 : 1200
  if (panels[t.name]) return t.name === '血液ガス' ? 150 : 1200
  if (img[t.name]) return 180
  if (t.name === '迅速検査' || t.name === '尿検査') return 600
  return 0
}
function priority(a: Task, b: Task) {
  return Number(immediate(b)) - Number(immediate(a)) || Number(!!b.urgent) - Number(!!a.urgent) || a.at - b.at
}
function dispatch(s: Sim) {
  const waiting = s.tasks.filter((t) => t.state === '待機').sort(priority)
  for (const t of waiting.filter(immediate)) {
    const scanner = s.tasks.find((x) => x.pid === t.pid && img[x.name] && busy(x))
    if (scanner) leaveScanner(s, scanner)
    if (requirements(t).includes('医師')) pauseDoctor(s)
  }
  const active = s.tasks.filter(busy)
  for (const t of waiting) {
    if (t.state !== '待機') continue // another panel may already have started this draw
    const p = byId(s, t.pid)!
    const local = active.filter((x) => x.pid === p.id)
    if (
      !portable(t) &&
      local.some(
        (x) => !portable(x) && (img[x.name] || img[t.name] || x.kind === 'transfer' || t.kind === 'transfer'),
      )
    ) {
      t.reason = '患者の移動・処置待ち'
      continue
    }
    const target = t.destination ?? img[t.name] ?? p.place
    if (img[t.name] && active.some((x) => x.name === t.name)) {
      t.reason = places[target] + 'の空き待ち'
      continue
    }
    if (img[t.name] && s.now < s.blockedUntil) {
      t.reason = '放射線技師がMRI対応中'
      continue
    }
    const need = requirements(t),
      team: Staff[] = []
    for (const role of need) {
      const worker = s.staff.find((w) => w.role === role && !w.task)
      if (!worker) {
        t.reason = role + '待ち'
        break
      }
      team.push(worker)
    }
    if (team.length !== need.length) continue
    t.reason = undefined
    t.staff = team.map((w) => w.id)
    t.start = s.now
    if (t.kind === 'transfer') record(s, p, t.name + 'を開始 ・ ' + (t.detail || '看護師') + '同伴')
    if (partnerProcedures.has(t.name)) record(s, p, t.name + 'を外科当直・担当チームに引き継ぎ')
    t.state = '移動中'
    let transit = 0
    for (const w of team) {
      const dest = w.role === '検査技師' ? 'lab' : t.kind === 'consult' ? w.place : target
      const walk = w.place === dest ? 0 : dest === 'ward' || w.place === 'ward' ? 90 : 22
      w.task = t.id
      w.depart = s.now
      w.from = w.place
      w.place = dest
      w.arrive = s.now + walk
      transit = Math.max(walk, transit)
    }
    if (t.assistance) transit += 90
    if (img[t.name]) transit = Math.max(75, transit)
    t.until = s.now + transit
    t.end = t.until + (t.remaining ?? duration(t))
    delete t.remaining
    if (!transit) begin(s, p, t)
    active.push(t)
  }
}
function begin(s: Sim, p: Patient, t: Task) {
  t.state = '実施中'
  if (img[t.name]) p.place = img[t.name]
  if (t.kind === 'test') {
    t.sample = s.now
    if (t.name === 'イオン化Ca' && /過換気による/.test(p.c.dx)) {
      const ph = snapshot(s, p, '血液ガス').pH
      t.result = (1.02 + Math.max(0, 7.56 - ph) * 0.65).toFixed(2) + ' mmol/L。'
    }
    if (
      t.name === 'エコー' &&
      /尿閉|腎後性急性腎障害/.test(p.c.dx) &&
      !caseReport(p.c, t.name, t.detail)?.includes('未収載') &&
      s.tasks.some((a) => a.pid === p.id && a.name === '導尿' && a.state === '完了' && a.end! + 300 <= s.now)
    ) {
      t.result =
        '膀胱内の尿は少量。導尿後のため閉塞前の残尿量は判定できない。' +
        (p.c.dx === '腎後性急性腎障害' && !t.detail?.includes('対象 骨盤') ? '腎盂拡張は残存。' : '')
    }
    if (t.name === '内因性インスリン' && p.c.results[t.name] && p.c.labs.血糖 < 70) {
      const glucose = sampleLabs(p, s.now, s.tasks, ['血糖'], delivered(p, s.now)).血糖
      if (glucose >= 70)
        t.result =
          '今回の検体採取時は低血糖を認めず。低血糖発作中のインスリン分泌はこの検体では判断できません。'
    }
    if (t.name === '心電図' && exposure(p, s.now, s.tasks).converted)
      t.result = '洞調律。規則的な狭いQRSの頻拍は消失。'
    collectSpecial(s, p, t)
    if (t.name === '血中ケトン体') {
      const x = sampleLabs(p, s.now, s.tasks, ['βヒドロキシ酪酸'], delivered(p, s.now))['βヒドロキシ酪酸']
      if (x != null && !(p.c.number === 564 && x >= 8)) t.values = { βヒドロキシ酪酸: x }
      if (x != null)
        t.result =
          p.c.number === 564 && x >= 8
            ? '測定上限を超える。'
            : 'βヒドロキシ酪酸 ' + x.toFixed(1) + ' mmol/L。'
    }
    if (t.name === '心電図') t.result ??= potassiumECG(p, s.now, s.tasks)
    if (panels[t.name]) {
      t.values = { ...snapshot(s, p, t.name), ...t.values }
      // Routine panels ordered together share a single draw. Blood gas is a separate procedure.
      if (t.batch !== undefined && !['血液ガス', '簡易血糖'].includes(t.name)) {
        for (const other of s.tasks) {
          if (
            other.pid !== p.id ||
            other.batch !== t.batch ||
            other.state !== '待機' ||
            ['血液ガス', '簡易血糖'].includes(other.name) ||
            !panels[other.name] ||
            other.delay !== t.delay
          )
            continue
          other.state = '実施中'
          other.start = t.start
          other.sample = t.sample
          other.end = t.end
          other.values = snapshot(s, p, other.name)
          delete other.reason
        }
      }
    }
  }
}
function snapshot(s: Sim, p: Patient, name: string) {
  return sampleLabs(p, s.now, s.tasks, panels[name] ?? [], delivered(p, s.now))
}
function report(s: Sim, p: Patient, t: Task) {
  t.state = '完了'
  t.report = s.now
  t.result ??=
    caseReport(p.c, t.name, t.detail) ??
    (targetedTests[t.name] != null ? 'この症例では所見未収載。陰性とは判定できません。' : undefined) ??
    (t.values && Object.keys(t.values).length ? '検査結果を受信' : 'この症例では所見データなし')
  if (isClosed(p)) {
    record(s, p, t.name + ' 結果を' + (p.status === '移管済' ? 'ユニット担当へ転送' : '引き継ぎ先へ通知'))
    return
  }
  const critical =
    (t.values?.COHb ?? 0) >= 10 ||
    (t.values?.K ?? 4) < 3.0 ||
    (t.values?.pH ?? 7.4) < 7.15 ||
    (t.values?.K ?? 0) >= 6.2 ||
    (t.values?.血糖 ?? 120) < 55
  notify(s, p, t.name + ' 結果を受信' + (critical ? ' ・ 要確認' : ''), critical)
}
function finishTask(s: Sim, p: Patient, t: Task) {
  release(s, t)
  if (t.evacuating) {
    t.state = '取消'
    t.reason = '撮影中止'
    delete t.evacuating
    notify(s, p, t.name + 'から退室 ・ 所見なし（撮影中止）、必要時に再依頼してください')
    return
  }
  t.state = '完了'
  if (t.kind === 'test') {
    const lag = waitForResult(t)
    if (lag) {
      t.state = '結果待ち'
      t.report = s.now + lag
      record(s, p, t.name + ' 実施済み ・ 報告待ち')
    } else report(s, p, t)
    return
  }
  if (t.kind === 'ask' || t.kind === 'exam') {
    t.result = bedsideResult(p, t.kind, t.name)
    if (t.name === '持参薬' && p.known['薬局への照会']) t.result = p.known['薬局への照会'].text
    if (t.name === '基本診察' && p.reassessment)
      t.result = '初診時所見　' + t.result + '　現在の変化　' + p.reassessment + '。'
    const update = localCourse(p, s.now)
    if (update && ['基本診察', '発症・経過', '随伴症状'].includes(t.name))
      t.result += '　再評価時の訴え　' + update
    p.known[t.name] = { at: s.now, text: t.result }
    if (t.name === '薬局への照会') p.known.持参薬 = { ...p.known[t.name] }
    if (t.kind === 'exam' && t.name === '基本診察') measure(s, p, '医師診察時')
    record(s, p, t.name + ' ・ ' + t.result)
    return
  }
  if (t.kind === 'consult') {
    t.result =
      t.name === '三次救急へ転送相談'
        ? '転送の調整が可能です。搬送前の経過と未報告の検査を共有してください。'
        : t.name === '外科当直'
          ? '外科当直へ申し送り済み。院内での診察協力が可能です。'
          : p.c.severity <= 2
            ? '緊急診察を依頼済み。到着まではERで対応を継続してください。'
            : '電話相談済み。経過を共有し、再評価後の方針を相談できます。'
    if (consultMatches(p.c, t.name))
      t.result += ' 対応部署で受け入れを調整します。電話だけでは治療は開始されません。'
    t.result += ' 受け入れ相談への回答あり。転帰と移送条件を方針で指定してください。'
    notify(s, p, t.name + ' ・ ' + t.result)
    return
  }
  if (t.kind === 'transfer') {
    const plan = p.plans.at(-1)!
    if (plan.to === '転送' || plan.to === '手術') {
      close(s, p, plan.to)
      return
    }
    p.place = p.bed = 'ward'
    p.status = plan.to === '一般病棟' ? '入院中' : '引継待ち'
    wardOrders(s, p)
    notify(
      s,
      p,
      plan.to + 'へ入室' + (p.status === '引継待ち' ? ' ・ 引き継ぎの受諾待ち' : ' ・ 夜間管理を継続'),
    )
    return
  }
  if (t.kind === 'move') {
    record(s, p, '医師が' + places[t.destination!] + 'に到着')
    return
  }
  if (t.name === '輸液') {
    const amount = Number(t.detail?.match(/量 (\d+) mL/)?.[1]),
      rate = Number(t.detail?.match(/速度 (\d+) mL/)?.[1])
    if (amount && rate)
      startInfusion(s, p, t.detail?.match(/輸液製剤 ([^／]+)/)?.[1]?.trim() || '輸液', amount, rate)
  }
  if (t.name === '尿量測定') {
    t.result = startBalance(p, s.now)
    notify(s, p, t.result)
    return
  }
  if (t.name === 'モニター') {
    p.monitor = true
    p.nextMonitor = s.now + 60
  }
  if (t.detail?.includes('判断のみ記録')) {
    t.result =
      '判断のみ記録。担当科に実施を依頼し、経過を再評価してください。本演習ではこの薬効を計算しません。'
    notify(s, p, t.name + ' ・ ' + t.result)
    return
  }
  afterTreatment(p, t, s.now)
  if (t.name === '透析終了')
    notify(s, p, '血液浄化の中止を確認 ・ 除水・溶質の再評価と必要時の再指示をお願いします')
  if (t.name === '昇圧薬' || t.name === '昇圧薬終了')
    notify(
      s,
      p,
      t.name === '昇圧薬'
        ? '昇圧薬の持続指示を更新 ・ 血圧と脈拍を再評価してください'
        : '昇圧薬の終了指示を実施 ・ 循環を再評価してください',
    )
  if (urgentCare[t.name])
    notify(s, p, t.name + ' ・ 担当チームの処置完了。反応と残る問題を再評価してください')
  if (t.drugId === 'potassium-shift' || t.drugId === 'insulin')
    notify(s, p, '血糖とKを経時的に確認してください。再検は別途指示が必要です。')
  if (t.name === 'バイタル再測定' || t.name === 'モニター') measure(s, p, t.name)
  if (t.name === '透析') {
    record(s, p, '血液浄化の条件指示 ・ ' + (t.detail || '詳細なし'))
    notify(
      s,
      p,
      p.dialysisAt
        ? '血液浄化の条件指示を担当部署が受領 ・ 準備中'
        : '血液浄化の条件指示を担当部署が受領 ・ 実施可否とアクセスを再確認してください',
    )
    return
  }
  record(s, p, t.name + ' 実施' + (t.detail ? ' ・ ' + t.detail : ''))
}

// Only observations, not future trajectory states, enter the patient chart.
function course(s: Sim, p: Patient) {
  const step = p.nextChange <= s.now
  const old = p.v,
    stage = p.course,
    previous = p.reassessment
  p.responses = (p.responses ?? []).filter((n) => n > s.now)
  if (p.dialysisAt && p.dialysisAt <= s.now) {
    p.dialysisStart = s.now
    delete p.dialysisAt
    const hours = p.renalSession?.hours ?? 4
    p.dialysisEnd = s.now + hours * 3600
    schedule(p, s.now, [hours * 60])
    notify(s, p, '担当部署から血液浄化開始の連絡 ・ 条件指示後の再評価を確認')
  }
  if (p.dialysisEnd === s.now)
    notify(s, p, '担当部署から血液浄化終了の連絡 ・ 総除水量 ' + renalCourse(p, s.now).sessionRemoved + ' mL')
  const r = evaluate(p, s.now, s.tasks, delivered(p, s.now), step)
  const v = p.v
  if (p.unresolvedSince != null && s.now - p.unresolvedSince < 9000) schedule(p, s.now, [15])
  if (
    p.unresolvedSince != null &&
    s.now - p.unresolvedSince >= 1800 &&
    (!p.lastSafety || s.now - p.lastSafety >= 3600)
  ) {
    p.lastSafety = s.now
    measure(s, p, '重症状態の再評価')
    notify(s, p, '重症状態が遷延しています。気道・呼吸・循環、応援と転送を再検討してください。', true)
    if (p.status === '入院中') p.wardAlert = true
  }
  // A single interval crossing a threshold is not a death event.
  const metabolicDanger =
    (r.metabolic.active && r.measuredGlucose < 40) ||
    (r.metabolic.dka && r.metabolic.recovery < 0.1 && v.gcs <= 7)
  const collapse =
    v.sbp < 60 || v.spo2 < 68 || v.hr < 24 || (v.gcs <= 5 && (v.rr < 9 || v.spo2 < 86)) || metabolicDanger
  if (collapse && p.c.severity <= 2 && p.course >= 3) {
    if (p.collapseAt == null) {
      p.collapseAt = s.now
      notify(s, p, '危機的な状態が続くおそれがあります。直ちにABCと可逆的原因を再評価してください。', true)
    }
    if (s.now - p.collapseAt >= 600) {
      measure(s, p, '急変時の再評価')
      close(s, p, '死亡')
      return
    }
    schedule(p, s.now, [2])
  } else delete p.collapseAt
  const worse =
    p.course > stage ||
    v.spo2 < old.spo2 - 2 ||
    v.sbp < old.sbp - 12 ||
    v.gcs < old.gcs ||
    (r.rebound && !previous?.includes('冷汗が再び'))
  const change =
    worse ||
    p.reassessment !== (previous ?? '') ||
    Math.abs(v.sbp - old.sbp) >= 5 ||
    Math.abs(v.spo2 - old.spo2) >= 2 ||
    Math.abs(v.temp - old.temp) > 0.2 ||
    Math.abs(old.hr - v.hr) > 5 ||
    v.gcs !== old.gcs
  if (!change) return
  const visible = p.monitor || p.status === '入院中' || worse || p.reassessment !== (previous ?? '')
  if (!visible) return
  measure(s, p, p.monitor ? 'モニター' : '看護師の再評価')
  const summary = '血圧 ' + v.sbp + '/' + v.dbp + '、HR ' + v.hr + '、SpO₂ ' + v.spo2 + '%、GCS ' + v.gcs
  const note = (p.reassessment && p.reassessment !== previous ? p.reassessment + '。' : '') + summary
  if (worse) {
    notify(s, p, '状態変化 ・ ' + note, true)
    if (p.status === '入院中') p.wardAlert = true
  } else if (p.reassessment !== previous || p.course < stage) notify(s, p, '再評価 ・ ' + note)
  else record(s, p, '再評価 ・ ' + note)
}
function moveWaiters(s: Sim) {
  const q = s.patients
    .filter((p) => available(p) && p.bed === 'wait')
    .sort((a, b) => (a.triage ?? 3) - (b.triage ?? 3) || a.arrival - b.arrival)
  for (const p of q) {
    if (s.tasks.some((t) => t.pid === p.id && busy(t))) continue
    const dest = room(s, p)
    if (dest === 'wait') continue
    p.place = p.bed = dest
    record(s, p, places[dest] + 'へ案内')
  }
}
function events(s: Sim) {
  const times: number[] = [s.nextArrival, s.blockedUntil, s.end]
  for (const p of s.patients) {
    if (isClosed(p)) continue
    if (p.status === '搬送中') {
      times.push(p.arrival)
      continue
    }
    times.push(
      p.nextChange,
      p.responses?.[0] ?? 0,
      p.recheck ?? 0,
      p.nextCall ?? 0,
      p.morning ?? 0,
      ivDeadline(p),
      balanceDue(p),
      p.callAfter ?? 0,
      p.wardRearm ?? 0,
      p.nextRead ?? 0,
    )
    if (p.nextSafety) times.push(p.nextSafety)
    if (p.monitor) times.push(p.nextMonitor ?? 0)
  }
  for (const t of s.tasks) {
    if (t.state === '移動中') times.push(t.until!)
    if (t.state === '実施中') times.push(t.end!)
    if (t.state === '予約') times.push(t.at + t.delay!)
    if (t.state === '結果待ち') times.push(t.report!)
  }
  return Math.min(...times.filter((n) => n > s.now))
}
function process(s: Sim) {
  for (const p of s.patients) {
    if (isClosed(p)) continue
    if (p.status === '搬送中') {
      if (p.arrival <= s.now) arrive(s, p)
      continue
    }
    if (p.nextChange <= s.now || (p.responses?.[0] ?? Infinity) <= s.now) course(s, p)
    if (isClosed(p)) continue
    if (p.nextSafety && s.now >= p.nextSafety) {
      const minutes = Math.round((s.now - p.arrival) / 60)
      const consulted = s.tasks.some(
        (t) => t.pid === p.id && t.kind === 'consult' && t.state === '完了' && consultMatches(p.c, t.name),
      )
      delete p.nextSafety
      if (p.status !== '引継待ち' && p.status !== '入院待ち') {
        measure(s, p, '症状の経過確認')
        notify(
          s,
          p,
          '来院から' +
            minutes +
            '分 ・ ' +
            localCourse(p, s.now) +
            '症状の変化と' +
            (consulted ? '専門科対応の進み具合' : '専門科相談や転送の必要性') +
            'を再評価してください',
          true,
        )
        if (minutes < 120) p.nextSafety = s.now + 5400
      }
    }
    if (p.monitor && (p.nextMonitor ?? 0) <= s.now) {
      measure(s, p, 'モニター')
      p.nextMonitor = s.now + 120
    }
    if (p.nextRead && p.nextRead <= s.now) {
      measure(s, p, '病棟定時測定')
      const step = p.plans.at(-1)?.fields.バイタル || '1時間ごと'
      p.nextRead = s.now + parseInt(step) * (step.includes('時間') ? 3600 : 60)
    }
    if (ivDeadline(p) && ivDeadline(p) <= s.now) {
      endInfusion(s, p)
      if (p.deferredIV) {
        const f = p.plans.at(-1)!.fields
        delete p.deferredIV
        startInfusion(s, p, f.輸液製剤 || '病棟輸液', parseInt(f.輸液量), parseInt(f.速度))
      } else notify(s, p, '輸液が終了しました')
    }
    if (balanceDue(p) === s.now) {
      const text = readBalance(p, s.now, s.tasks)
      if (text) record(s, p, text)
    }
    if (p.recheck && p.recheck <= s.now) {
      if (p.status === '入院中' && p.readings[0]?.at !== s.now) measure(s, p, '病棟再評価')
      notify(s, p, '予定した再評価の時刻です', true)
      delete p.recheck
    }
    if (p.nextCall && p.nextCall <= s.now) {
      const f = p.plans.at(-1)?.fields ?? {}
      p.wardAlert = true
      p.calls++
      const text =
        p.status === '引継待ち'
          ? '担当医への引き継ぎをお願いします'
          : Object.values(f).includes('照会中')
            ? '持参薬について照会の回答が届きました'
            : !f['飲水']
              ? '飲水の扱いを確認してください'
              : '経過報告です。夜間の再評価と翌朝の予定を確認してください'
      measure(s, p, '病棟からの報告')
      notify(s, p, '病棟連絡 ・ ' + text, true)
      delete p.nextCall
    }
    if (p.morning && p.morning <= s.now) {
      delete p.morning
      const v = p.plans.at(-1)?.fields['翌朝検査']
      notify(s, p, '翌朝の指示確認 ・ ' + (v || '未設定'), false, true)
      if (v && !/なし|不要|未/.test(v)) {
        const batch = s.seq
        if (/血|腎|電解/.test(v))
          for (const name of ['血算', '生化学', '電解質']) queue(s, p, { kind: 'test', name }).batch = batch
        if (/尿/.test(v)) queue(s, p, { kind: 'test', name: '尿検査' })
      }
    }
  }
  for (const t of s.tasks) {
    const p = byId(s, t.pid)!
    if (t.state === '予約' && s.now >= t.at + t.delay!) {
      t.state = '待機'
      if (t.kind === 'transfer' && t.acceptanceAt) {
        const plan = p.plans.at(-1)!
        plan.fields.受入状況 = '受諾済み'
        plan.acceptedAt = s.now
        delete t.end
        notify(s, p, plan.to + 'の受け入れ回答 ・ 受諾済み。移送を手配します')
      }
    }
    if (t.state === '移動中' && s.now >= t.until!) begin(s, p, t)
    if (t.state === '実施中' && s.now >= t.end!) finishTask(s, p, t)
  }
  for (const t of s.tasks) if (t.state === '結果待ち' && s.now >= t.report!) report(s, byId(s, t.pid)!, t)
  for (const p of s.patients) if (p.status === '入院中') wardCall(s, p)
  moveWaiters(s)
  if (s.now >= s.end) {
    s.ended = true
    s.speed = 0
    return
  }
  if (s.nextArrival <= s.now) {
    introduce(s, pick(s))
    nextVisit(s)
  }
  dispatch(s)
}
/** Step across event boundaries, independent of refresh rate. Explicit skip stops at a visible change. */
export function advance(s: Sim, seconds: number, skip = false) {
  if (s.ended || seconds <= 0) return
  const target = Math.min(s.end, s.now + Math.floor(seconds))
  s.stopReason = ''
  const first = s.notices[0]?.id,
    completed = s.tasks.filter((t) => t.state === '完了').length
  while (s.now < target && !s.ended) {
    const at = events(s)
    if (at > target) {
      s.now = target
      break
    }
    s.now = at
    process(s)
    if (s.stopReason) break
    if (skip && (s.notices[0]?.id !== first || s.tasks.filter((t) => t.state === '完了').length > completed))
      break
  }
  if (skip) s.speed = 0
}
export function pauseDoctor(s: Sim) {
  const t = s.tasks.find((t) => busy(t) && t.staff?.includes('doc'))
  if (!t || !['move', 'exam', 'ask'].includes(t.kind)) return false
  if (t.state === '実施中') t.remaining = Math.max(1, t.end! - s.now)
  release(s, t)
  t.state = '保留'
  delete t.end
  record(s, byId(s, t.pid)!, t.name + 'を保留')
  return true
}
export function act(s: Sim, a: Action): string {
  const p = byId(s, a.pid)
  if (!p) return '対象の患者を確認してください'
  if (a.type === 'draft') {
    Object.assign(p.draft, a.patch)
    return ''
  }
  if (a.type === 'read') {
    const t = s.tasks.find((t) => t.id === a.id && t.pid === p.id)
    if (t && t.state === '完了' && !t.read) {
      t.read = true
      t.readAt ??= s.now
      record(s, p, t.name + ' 結果を確認')
    }
    return ''
  }
  if (s.ended || isClosed(p)) return '担当を終了した患者です'
  if (p.status === '搬送中' && a.type !== 'order') return '搬送中です'
  if (a.type === 'order') {
    if (p.status === '搬送中' && a.items.some((i) => i.kind !== 'move')) return '到着後に依頼できます'
    let count = 0
    const batch = s.seq
    for (const item of a.items) {
      if (
        item.drugId === 'glucagon' &&
        s.tasks.some((t) => t.pid === p.id && t.drugId === 'glucagon' && t.state !== '取消')
      )
        continue
      if (
        item.name === '透析' &&
        (isDialyzing(p, s.now) || s.tasks.some((t) => t.pid === p.id && t.name === '透析' && pending(t)))
      )
        continue
      if (
        s.tasks.some(
          (t) =>
            t.pid === p.id &&
            pending(t) &&
            t.kind === item.kind &&
            t.name === item.name &&
            t.detail === item.detail &&
            (t.delay ?? 0) === (item.delay ?? 0),
        )
      )
        continue
      if (item.kind === 'move' && item.destination && s.staff[0].task) pauseDoctor(s)
      count++
      const t = queue(s, p, item)
      if (t.kind === 'test' && panels[t.name]) t.batch = batch
      record(
        s,
        p,
        (t.urgent ? '至急 ・ ' : '') +
          t.name +
          ' 依頼' +
          (t.delay ? '　' + time(s.now + t.delay) + ' 予定' : '') +
          (t.detail ? ' ・ ' + t.detail : ''),
      )
    }
    dispatch(s)
    return count ? count + '件の依頼を受け付けました' : '同じ指示が進行中です'
  }
  if (a.type === 'plan') {
    const plan: Plan = { ...a.plan, at: s.now, fields: { ...a.plan.fields } }
    const moving =
      !['帰宅', '経過観察'].includes(plan.to) && !(plan.to === '一般病棟' && p.status === '入院中')
    const receptionState = reception(
      plan.to,
      plan.fields,
      s.tasks.filter((t) => t.pid === p.id),
    )
    if (moving) {
      if (!receptionState.accepted && (receptionState.need || receptionState.waiting))
        return receptionState.name + 'への相談・回答を確認してください'
      if (plan.fields.受入状況 === '不可') return '受入先を再選択してください'
      if (receptionState.accepted) plan.acceptedAt = s.now
      plan.fields.受入状況 = plan.acceptedAt ? '受諾済み' : '回答待ち'
    } else if (plan.to === '一般病棟') plan.fields.受入状況 = '入院中'
    if (p.status === '入院待ち' || p.status === '引継待ち') return '移送または引き継ぎの完了をお待ちください'
    if (p.status === '入院中' && plan.to === '一般病棟') p.wardAlert = false
    // Preserve exactly what was visible when this decision was made. A later
    // action can change what is known even while the simulation is paused.
    plan.snapshot = {
      reading: p.readings[0],
      diagnoses: [...p.diagnoses],
      known: { ...p.known },
      tests: s.tasks
        .filter((t) => t.pid === p.id && t.kind === 'test' && t.state !== '取消')
        .map((t) => ({ id: t.id, status: t.state !== '完了' ? '未報告' : t.read ? '確認済み' : '未確認' })),
    }
    p.plans.push(plan)
    record(s, p, '方針 ・ ' + plan.to)
    if (plan.to === '一般病棟' && p.status === '入院中') {
      delete p.callAfter
      p.alerted = false
      wardOrders(s, p)
    }
    if (['一般病棟', 'HCU', 'ICU'].includes(plan.to)) {
      delete p.morning
      delete p.recheck
    }
    if (plan.recheck) p.recheck = s.now + plan.recheck * 60
    if (plan.morning && /^\d\d:\d\d$/.test(plan.morning)) {
      const [h, m] = plan.morning.split(':').map(Number)
      p.morning = Math.floor(s.now / 86400) * 86400 + h * 3600 + m * 60
      if (p.morning <= s.now) p.morning += 86400
    }
    if (plan.to === '帰宅') {
      close(s, p, '帰宅')
      moveWaiters(s)
    } else if (plan.to === '経過観察') {
      p.recheck ??= s.now + 1800
    } else if (p.status !== '入院中' || plan.to !== '一般病棟') {
      p.status = '入院待ち'
      const t = queue(s, p, {
        kind: 'transfer',
        name: plan.to + 'へ移送',
        destination: 'ward',
        detail: plan.fields.付き添い || '看護師',
        delay: plan.acceptedAt ? 0 : 90,
      })
      if (!plan.acceptedAt) {
        t.acceptanceAt = s.now + 90
        t.end = t.acceptanceAt + 90 + duration(t)
        t.reason = '病床照会・回答待ち'
        record(s, p, plan.to + 'に受け入れを照会 ・ 回答待ち')
      }
    }
    dispatch(s)
    return '方針を記録しました ・ ' + plan.to
  }
  if (a.type === 'diagnose') {
    p.diagnoses = a.diagnoses.map((d) => ({ ...d }))
    record(
      s,
      p,
      '診断更新 ・ ' +
        (p.diagnoses.map((d) => d.name + '（' + d.role + '・' + d.certainty + '）').join('、') || '登録なし'),
    )
  }
  if (a.type === 'triage') {
    p.triage = a.level
    record(s, p, 'トリアージ レベル' + a.level)
  }
  if (a.type === 'recheck') {
    p.recheck = s.now + a.minutes * 60
    record(s, p, '再評価予定 ' + time(p.recheck))
  }
  if (a.type === 'handover' && p.status === '引継待ち') {
    close(s, p, '移管済')
    dispatch(s)
    return 'ユニット当直へ引き継ぎました'
  }
  if (a.type === 'respond') {
    p.wardAlert = false
    if (p.alerted) p.wardRearm = s.now + 1800
    record(s, p, '病棟の連絡を確認')
  }
  if ('id' in a) {
    const t = s.tasks.find((x) => x.id === a.id && x.pid === p.id && pending(x))
    if (!t) return ''
    if (a.type === 'evacuate' && leaveScanner(s, t)) {
      dispatch(s)
      return t.name + 'を中止します'
    }
    if (
      a.type === 'assist' &&
      t.state === '待機' &&
      t.kind === 'treat' &&
      requirements(t).includes('医師') &&
      t.name !== '透析' &&
      t.name !== '透析終了'
    ) {
      t.urgent = true
      t.assistance = true
      record(s, p, t.name + ' ・ 外科当直へ応援を依頼')
    }
    if (a.type === 'cancel' && !['実施中', '結果待ち'].includes(t.state) && t.kind !== 'transfer') {
      release(s, t)
      t.state = '取消'
      record(s, p, t.name + ' 取消')
    }
    if (a.type === 'urgent' && t.state === '待機') {
      t.urgent = true
      record(s, p, t.name + ' 至急へ変更')
    }
    if (a.type === 'resume' && t.state === '保留') {
      t.state = '待機'
      t.urgent = true
      record(s, p, t.name + ' 再開依頼')
    }
    dispatch(s)
  }
  return ''
}

function endInfusion(s: Sim, p: Patient) {
  if (!p.iv || p.iv.stopped !== undefined) return
  p.iv.stopped = s.now
  if (/ブドウ糖/.test(p.iv.product) && p.c.labs.血糖 < 70) schedule(p, s.now, [10, 20, 30, 40, 50, 60])
  record(s, p, p.iv.product + ' 終了 ・ ' + ivVolume(p, s.now) + ' mL')
}
function startInfusion(s: Sim, p: Patient, product: string, amount: number, rate: number) {
  if (!(amount > 0 && rate > 0)) return
  endInfusion(s, p)
  if (p.iv) (p.ivPrevious ??= []).push(p.iv)
  p.ivTotal = (p.ivTotal ?? 0) + ivVolume(p, s.now)
  p.iv = { amount, rate, started: s.now, product }
  const mins = (amount * 60) / rate
  schedule(p, s.now, [...[10, 30, 60, 90, 120, 180, 240, 360, 480].filter((t) => t < mins), mins])
  record(s, p, product + ' 開始 ・ ' + amount + ' mL / ' + rate + ' mL/h')
}
function ivDeadline(p: Patient) {
  return p.iv && p.iv.stopped === undefined ? p.iv.started + Math.ceil((p.iv.amount * 3600) / p.iv.rate) : 0
}
function wardOrders(s: Sim, p: Patient) {
  const f = p.plans.at(-1)!.fields
  measure(s, p, '入室・病棟指示確認時')
  p.wardBaseline = p.readings[0]
  p.wardCallStart = s.now
  delete p.callAfter
  delete p.wardObservedAt
  delete p.wardRearm
  p.alerted = false
  if (f.尿量 === '時間尿' && !p.balance) record(s, p, startBalance(p, s.now))
  const warning = wardMessage(p, f)
  if (warning) notify(s, p, warning)
  const inquiry = Object.values(f).includes('照会中')
  p.nextCall = s.now + (inquiry ? 60 * (parseInt(f.回答期限) || 10) : 2400)
  if (f.モニター) p.monitor = f.モニター !== '不要'
  if (p.monitor) p.nextMonitor = s.now + 120
  if (f.バイタル === '連続') {
    p.monitor = true
    p.nextMonitor = s.now + 120
  }
  const n = parseInt(f.バイタル)
  p.nextRead = n ? s.now + n * (f.バイタル.includes('時間') ? 3600 : 60) : undefined
  if (f.点滴 === 'ER指示を終了' || f.点滴 === 'なし') endInfusion(s, p)
  if (f.点滴 === '新規輸液') {
    if (f.輸液開始 === '再評価後') notify(s, p, '再評価後の輸液開始待ち。再評価後に指示を更新してください。')
    else if (f.輸液開始 === '現在の輸液終了時' && ivDeadline(p) > s.now) p.deferredIV = true
    else if (f.輸液量 && f.速度) {
      if (
        f.輸液開始 !== '入室時' ||
        p.iv?.product !== f.輸液製剤 ||
        p.iv.rate !== parseInt(f.速度) ||
        p.iv.amount !== parseInt(f.輸液量)
      )
        startInfusion(s, p, f.輸液製剤 || '病棟輸液', parseInt(f.輸液量), parseInt(f.速度))
    } else notify(s, p, '病棟輸液の量・速度を確認してください')
  }
  if (f.点滴 !== '新規輸液' || f.輸液開始 !== '現在の輸液終了時') delete p.deferredIV
}
function wardCall(s: Sim, p: Patient) {
  if (p.status !== '入院中') return
  const f = p.plans.at(-1)?.fields

  if (!f?.コール基準) return
  const vitals = !['尿量の変化', '血糖変動'].includes(f.コール基準)
  const confirmationDue = (p.callAfter ?? Infinity) <= s.now || (p.wardRearm ?? Infinity) <= s.now
  if (vitals && confirmationDue && p.readings[0]?.at !== s.now) measure(s, p, '病棟コール基準の再測定')
  const state = observeCriterion(s, p, f)
  if (!state) return
  if (!state.hit) {
    p.alerted = false
    delete p.callAfter
    delete p.wardRearm
    delete p.wardObservedAt
    return
  }
  const repeat = !!p.wardRearm && s.now >= p.wardRearm
  if (p.alerted && !repeat) return
  if (repeat) {
    delete p.wardRearm
    if (['尿量の変化', '血糖変動'].includes(f.コール基準) && p.wardObservedAt === state.at) {
      p.alerted = false
      notify(s, p, '病棟 ・ ' + f.コール基準 + 'の新しい測定値がありません。再検を確認してください。')
      return
    }
  }
  if (!repeat && !p.callAfter && p.wardObservedAt === state.at) return
  const duration = parseInt(f.持続時間) || 0
  if (p.wardObservedAt == null && !repeat) {
    p.wardObservedAt = state.at
    if (f.持続時間 === '再測定後') {
      if (vitals) p.callAfter = s.now + 300
      return
    }
    if (duration) {
      p.callAfter = s.now + duration * (f.持続時間.includes('時間') ? 3600 : 60)
      return
    }
  }
  if (p.callAfter && s.now < p.callAfter) return
  if (!vitals && p.callAfter && state.at < p.callAfter) {
    // One specimen cannot demonstrate a persisting abnormality.
    p.wardObservedAt = state.at
    delete p.callAfter
    notify(s, p, '病棟 ・ ' + f.コール基準 + 'の持続判定には新しい測定値が必要です。')
    return
  }
  if (f.持続時間 === '再測定後' && state.at === p.wardObservedAt && !repeat) return
  delete p.callAfter
  p.wardObservedAt = state.at
  p.alerted = true
  p.wardAlert = true
  p.calls++
  notify(
    s,
    p,
    '病棟コール ・ ' +
      f.コール基準 +
      '（' +
      (f.閾値 || '変化あり') +
      '） 測定 ' +
      time(state.at) +
      '　' +
      state.detail +
      ' ／ ' +
      (f.連絡先 || '当直医'),
    true,
  )
}
