export const places = {
  ns: 'ステーション',
  er1: '処置室1',
  er2: '処置室2',
  er3: '処置室3',
  er4: '処置室4',
  exam1: '診察室1',
  exam2: '診察室2',
  resus: '蘇生室',
  wait: '待合室',
  entrance: '救急入口',
  ct: 'CT室',
  mri: 'MRI室',
  xr: 'X線室',
  ward: '病棟',
  lab: '検査室',
}
export type Place = keyof typeof places
export type Vitals = {
  sbp: number
  dbp: number
  hr: number
  rr: number
  spo2: number
  temp: number
  gcs: number
}
export type CaseData = {
  number?: number
  vulnerability?: import('./geriatric').Vulnerability
  consult?: string[]
  region?: Partial<Record<'CT' | 'MRI' | 'X線' | 'エコー', string[]>>
  problems?: string[]
  dx: string
  chief: string
  age: number
  sex: '男' | '女'
  route: '救急搬送' | '徒歩' | '紹介'
  severity: 1 | 2 | 3 | 4 | 5
  weight: number
  kg?: number
  dryWeight?: number
  season?: number
  story: string
  history: string
  ask: Record<string, string>
  exam: Record<string, string>
  vitals: Vitals
  labs: Record<string, number>
  results: Record<string, string>
  effects: string[]
  decline?: number
  review: string
  social: string
  meds: string[]
  allergy: string
  past?: Record<string, number>
  presentation?: string
  recurrence?: boolean
}
export type Entry = { at: number; text: string }
export type Reading = { at: number; v: Vitals; source: string; oxygen: string }
export type Diagnosis = { name: string; role: string; certainty: string }
export type Kind = 'ask' | 'exam' | 'test' | 'treat' | 'consult' | 'move' | 'transfer'
export type Request = {
  kind: Kind
  name: string
  niv?: import('./niv').NIV
  drugId?: string
  detail?: string
  urgent?: boolean
  delay?: number
  destination?: Place
}
export type Task = Request & {
  id: string
  pid: string
  at: number
  start?: number
  end?: number
  sample?: number
  report?: number
  staff?: string[]
  state: '予約' | '待機' | '移動中' | '実施中' | '結果待ち' | '完了' | '取消' | '保留'
  reason?: string
  result?: string
  values?: Record<string, number>
  read?: boolean
  readAt?: number
  evacuating?: boolean
  assistance?: boolean
  acceptanceAt?: number
  remaining?: number
  until?: number
  batch?: number
}
export type Status =
  '搬送中' | '救急外来' | '入院待ち' | '入院中' | '引継待ち' | '移管済' | '帰宅' | '転送' | '手術' | '死亡'
export type Plan = {
  to: '一般病棟' | 'ICU' | 'HCU' | '帰宅' | '転送' | '手術' | '経過観察'
  fields: Record<string, string>
  recheck?: number
  morning?: string
  at: number
  acceptedAt?: number
  snapshot?: {
    reading?: Reading
    diagnoses: Diagnosis[]
    known: Record<string, Entry>
    tests: { id: string; status: '未報告' | '未確認' | '確認済み' }[]
  }
}
export type Patient = {
  id: string
  index: number
  caseSeed?: number
  c: CaseData
  arrival: number
  place: Place
  bed: Place
  status: Status
  triage?: number
  v: Vitals
  readings: Reading[]
  oxygen: string
  niv?: import('./niv').Support
  renalHistory?: import('./dialysis').RenalRecord[]
  weaning?: import('./niv').Weaning
  unresolvedSince?: number
  nextSafety?: number
  lastSafety?: number
  wardRearm?: number
  wardBaseline?: Reading
  wardObservedAt?: number
  wardCallStart?: number
  handoffItems?: string[]
  monitor: boolean
  course: number
  responses?: number[]
  renalSession?: import('./dialysis').RenalSession
  dialysisAt?: number
  dialysisStart?: number
  dialysisEnd?: number
  reassessment?: string
  lastVolume?: number
  collapseAt?: number
  nextChange: number
  known: Record<string, Entry>
  draft: Record<string, string>
  diagnoses: Diagnosis[]
  log: Entry[]
  plans: Plan[]
  recheck?: number
  morning?: number
  calls: number
  wardAlert?: boolean
  closedAt?: number
  nextCall?: number
  nextRead?: number
  ack?: boolean
  lastCourse?: number
  nextMonitor?: number
  followup?: string
  iv?: { amount: number; rate: number; started: number; product: string; stopped?: number }
  balance?: import('./balance').Balance
  ivPrevious?: NonNullable<Patient['iv']>[]
  ivTotal?: number
  deferredIV?: boolean
  callAfter?: number
  alerted?: boolean
}
export type Staff = {
  id: string
  role: '医師' | '看護師' | '助手' | '放射線技師' | '検査技師' | '外科医' | '臨床工学技士'
  place: Place
  from: Place
  depart: number
  arrive: number
  task?: string
}
export type Config = {
  season: number
  day: number
  start: number
  hours: number
  pace: '標準' | 'ゆったり' | '多忙'
  specialty: string
  seed: number
  scenario: '当直' | '演習' | '腎臓' | '個別'
  focusTraining?: '通常' | '高齢者の複数問題' | '非典型の時間依存疾患' | '入院後の再悪化'
  comparison?: { index: number; presentation?: string; seed?: number; rows: Record<string, string> }
  caseIndex?: number
  presentation?: number
  caseSeed?: number
  stop: boolean
}
export type Notice = Entry & { pid: string; urgent: boolean; read: boolean; id: number }
export type Sim = {
  version: 1
  config: Config
  now: number
  end: number
  speed: number
  ended: boolean
  seed: number
  seq: number
  staff: Staff[]
  tasks: Task[]
  patients: Patient[]
  notices: Notice[]
  nextArrival: number
  used: number[]
  focus: string
  stopReason: string
  blockedUntil: number
}
type WithPatient = { pid: string }
export type Action = (
  | {
      type: 'draft'
      patch: Record<string, string>
    }
  | { type: 'order'; items: Request[] }
  | { type: 'diagnose'; diagnoses: Diagnosis[] }
  | { type: 'triage'; level: number }
  | { type: 'plan'; plan: Plan }
  | { type: 'handover' }
  | { type: 'respond' }
  | { type: 'recheck'; minutes: number }
  | { type: 'cancel' | 'read' | 'resume' | 'urgent' | 'evacuate' | 'assist'; id: string }
) &
  WithPatient
/** Simulation time is seconds since midnight at the start of day 1. */
export const time = (s: number) =>
  [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const isClosed = (p: Patient) => p.closedAt !== undefined
