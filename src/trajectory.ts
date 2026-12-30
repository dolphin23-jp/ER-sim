import { sustainedRisk } from './longitudinal'
import { acuteCare, urgentCare } from './acute'
import { activeTreatments, metabolism, protocols } from './metabolic'
import { interactions, competingSigns } from './interactions'
import { beginNiv, endNiv, nivResponse, residualSupport } from './niv'
import { delivered, exposure, fluidResponse, gasPH, rise } from './physiology'
import { archiveDialysis, isDialyzing, renalOrder, renalCourse } from './dialysis'
import { upperObstruction } from './balance'
import type { CaseData, Patient, Task, Vitals } from './model'

/**
 * Scenarios, not a dose-response calculator. All clocks below are teaching
 * parameters in minutes. No effect is applied when merely entering an order.
 * Every re-evaluation is derived from baseline, so it is independent of FPS,
 * repeated monitor reads and the number of times a chart was opened.
 */
type Pattern =
  | 'infection'
  | 'obstruction'
  | 'hemorrhage'
  | 'volume'
  | 'pulmonary'
  | 'bronchospasm'
  | 'congestion'
  | 'neuro'
  | 'hypoglycemia'
  | 'hyperglycemia'
  | 'potassium'
  | 'rhythm'
  | 'ischemia'
  | 'heat'
  | 'cold'
  | 'allergy'
  | 'other'
export function pattern(c: CaseData): Pattern {
  const d = c.dx
  if (c.problems?.includes('急性心不全')) return 'congestion'
  if (c.problems?.includes('脳梗塞')) return 'neuro'
  if (c.problems?.includes('急性腎盂腎炎')) return 'infection'
  if (c.problems?.includes('脱水症') && c.labs.K < 3.5) return 'volume'
  if (/体液過剰と高K血症/.test(d)) return 'congestion'
  if (/劇症1型糖尿病/.test(d)) return 'hyperglycemia'
  if (/リチウム中毒|高アンモニア血症|不均衡症候群/.test(d)) return 'neuro'
  if (/インスリン自己免疫症候群/.test(d)) return 'hypoglycemia'
  if (/膵胸水|乳び胸|肺腎症候群/.test(d)) return 'pulmonary'
  if (/心筋虚血/.test(d)) return 'ischemia'
  if (/大腿ヘルニア嵌頓|無石性胆嚢炎|胆汁漏|人工血管感染/.test(d)) return 'obstruction'
  if (/単腎の尿管結石|デノスマブ/.test(d)) return 'potassium'

  if (/肝腎症候群/.test(d)) return 'volume'
  if (/溶血性尿毒症症候群/.test(d)) return 'potassium'
  if (/腱索断裂|頻脈誘発性心筋症/.test(d)) return 'congestion'
  if (/大動脈壁内血腫|Wellens|冠動脈解離/.test(d)) return 'ischemia'
  if (/特発性血胸|肋間動脈|消化管出血/.test(d)) return 'hemorrhage'
  if (/低Na血症/.test(d) && !/偽性|高血糖|消化管喪失/.test(d)) return 'neuro'
  if (
    /低K血症|低Mg血症|遠位尿細管性|Gitelman|原発性アルドステロン|偽アルドステロン|腫瘍崩壊|尿管閉塞による急性腎/.test(
      d,
    )
  )
    return 'potassium'
  if (/インスリノーマ/.test(d)) return 'hypoglycemia'
  if (/乳酸アシドーシス|続発性副腎/.test(d)) return 'volume'
  if (/胸腹腔交通/.test(d)) return 'pulmonary'
  if (/アナフィラキシー/.test(d)) return 'allergy'
  if (
    /水頭症|ベンゾジアゼピン|ウェルニッケ|尿毒症性脳症|アルコール離脱|水中毒|SIADH|橋梗塞|延髄|椎骨動脈/.test(
      d,
    )
  )
    return 'neuro'
  if (
    /気管支異物|肥満低換気|誤嚥性肺臓炎|重症筋無力症クリーゼ|血管性浮腫|口底蜂窩織炎|ギラン・バレー|食道食塊/.test(
      d,
    )
  )
    return 'pulmonary'
  if (/ペースメーカー|高マグネシウム/.test(d)) return 'rhythm'
  if (/心筋炎|心タンポナーデ|たこつぼ/.test(d)) return 'ischemia'
  if (/穿刺部止血|肝細胞癌破裂/.test(d)) return 'hemorrhage'
  if (c.labs.血糖 < 70 && /低血糖/.test(d)) return 'hypoglycemia'
  if (/糖尿病性ケトアシドーシス|正常血糖ケトアシドーシス|高浸透圧高血糖|糖尿病性ケトーシス/.test(d))
    return 'hyperglycemia'
  if (/カリウム血症|BRASH|高K血症/.test(d)) return 'potassium'
  if (/熱中症|熱疲労|熱射病/.test(d)) return 'heat'
  if (/低体温|粘液水腫性昏睡/.test(d)) return 'cold'
  if (/心不全|肺水腫|溢水|体液過剰/.test(d)) return 'congestion'
  if (/喘息|COPD|閉塞性肺疾患/.test(d)) return 'bronchospasm'
  if (/脳|頭蓋|硬膜|くも膜|てんかん|髄膜|低ナトリウム|けいれん/.test(d)) return 'neuro'
  if (/心筋梗塞|狭心症|冠症候群|大動脈解離|肺血栓|肺塞栓/.test(d)) return 'ischemia'
  if (/頻拍|徐脈|心房|ブロック|不整脈|不全症候群|QT延長/.test(d)) return 'rhythm'
  if (/出血|静脈瘤破裂|喀血|失血|吐血|下血/.test(d)) return 'hemorrhage'
  if (/閉塞性腎盂|胆管炎|膿瘍|腎膿|穿孔|壊死性|膿胸/.test(d)) return 'obstruction'
  if (/気胸|気道閉塞|喉頭蓋|間質性肺|呼吸不全|肺胞/.test(d)) return 'pulmonary'
  if (c.effects.includes('抗菌薬') || /感染|肺炎|敗血症/.test(d)) return 'infection'
  if (c.effects.includes('輸液')) return 'volume'
  return 'other'
}
const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(v, hi))
const round = (n: number) => Math.round(n * 10) / 10
const windows: Record<string, number[]> = {
  血管拡張薬: [2, 5, 10, 20, 30],
  降圧薬: [5, 10, 20, 45, 60, 85, 120, 240, 360],
  不整脈治療薬: [2, 4, 8, 15, 30, 50, 85],
  鎮咳・去痰薬: [45, 120, 240],
  ビタミン補充: [60, 180, 360],
  抗ウイルス薬: [],
  止血薬: [],
  解熱鎮痛薬: [15, 30, 60, 90, 150, 210, 270, 300, 330, 360],
  制吐薬: [15, 180],
  抗アレルギー薬: [3, 10, 30, 60, 120, 240],
  副腎皮質ステロイド: [20, 60, 120, 240],
  気管支拡張薬: [5, 12, 18, 30, 60, 90, 120, 165, 210],
  昇圧薬: [1, 3, 6, 9, 30, 60, 120],
  昇圧薬終了: [1, 3, 5, 8, 15, 30],
  利尿薬: [15, 20, 30, 45, 60, 90, 120, 180, 240, 320, 360],
  糖補正: [5, 10, 15, 20, 30, 45, 60, 75, 90, 120],
  電解質補正: [10, 30, 60, 120, 180, 240, 360],
  抗菌薬: [30, 90, 240, 360, 480, 600, 720, 900, 1080, 1260, 1440],
  抗けいれん薬: [3, 5, 15, 30, 55],
  消化管治療薬: [45, 240],
  鎮痙薬: [20, 90],
  モニター: [],
  バイタル再測定: [],
  酸素投与: [2, 5, 15, 30, 60, 90],
  NPPV: [2, 5, 10, 20, 30, 60, 90],
  酸素終了: [1, 2, 4, 6, 10, 15, 25, 45, 75],
  気道管理: [2, 10],
  体表冷却: [10, 20, 30],
  保温: [20, 60, 120],
  導尿: [5, 30, 60, 120, 240, 360],
  安静: [30, 90],
  固定: [10],
  創処置: [10],
  止血: [5, 20],
}
export function schedule(p: Patient, at: number, minutes: number[]) {
  p.responses = [...new Set([...(p.responses ?? []), ...minutes.map((m) => at + Math.round(m * 60))])].sort(
    (a, b) => a - b,
  )
}
export function afterTreatment(p: Patient, t: Task, at: number) {
  if (t.drugId && protocols[t.drugId])
    schedule(
      p,
      at,
      [
        1, 3, 5, 10, 15, 25, 30, 45, 55, 60, 90, 120, 150, 180, 210, 240, 300, 360, 420, 480, 540, 600, 660,
        720,
      ],
    )
  if (urgentCare[t.name]) schedule(p, at, [1, 3, 5, 10, 15, 20, 30, 40, 60, 90, 120, 180, 240, 360])
  if (['loxoprofen', 'diclofenac'].includes(t.drugId ?? '') && p.c.vulnerability === 'kidney')
    schedule(p, at, [180, 360, 540])
  if (t.name === 'NPPV') beginNiv(p, at, t.niv)
  else if (['酸素投与', '酸素終了', '気道管理'].includes(t.name)) {
    endNiv(p, at)
    p.oxygen = t.name === '酸素終了' ? '室内気' : t.detail || t.name
  }
  if (t.name === '透析終了') {
    archiveDialysis(p, at)
    schedule(p, at, [1, 15, 30, 60, 90, 120])
    return
  }
  if (t.name === '透析') {
    // The clinician orders the conditions. The receiving team takes time to set up.
    if (!p.c.effects.includes('透析') || isDialyzing(p, at)) return
    if (/シャント閉塞/.test(p.c.dx) && /アクセス AVF/.test(t.detail ?? '')) return
    const activeAccess = /維持透析|維持血液透析|シャント/.test(p.c.history)
    if (!activeAccess && /アクセス AV[FG]/.test(t.detail ?? '')) return
    archiveDialysis(p, at)
    const prep = /新規カテーテル/.test(t.detail ?? '') ? 45 : 25
    p.renalSession = renalOrder(p.c, t.detail ?? '', delivered(p, at) - renalCourse(p, at).removed)
    p.dialysisAt = at + prep * 60
    schedule(p, at, [
      prep,
      ...Array.from({ length: p.renalSession.hours * 2 }, (_, i) => prep + (i + 1) * 30),
      ...[15, 30, 60, 90, 120, 180].map((m) => prep + p.renalSession!.hours * 60 + m),
    ])
    return
  }
  schedule(p, at, windows[t.name] ?? [])
}
interface Response {
  metabolic: ReturnType<typeof metabolism>
  care: ReturnType<typeof acuteCare>
  competing: ReturnType<typeof interactions>
  pattern: Pattern
  age: (name: string) => number
  works: (name: string, start: number, end?: number) => boolean
  progress: number
  primaryProgress: number
  potassium: number
  upper: ReturnType<typeof upperObstruction>
  minutes: number
  dialysis: number
  soluteTime: number
  removed: number
  redistribution: number
  allergicRelapse: boolean
  deficit: boolean
  volume: number
  replaced: boolean
  glucose: boolean
  measuredGlucose: number
  rebound: boolean
  therapy: ReturnType<typeof exposure>
  fluids: ReturnType<typeof fluidResponse>
  antibiotic: number
  ventilation: number
  glucoseAge: number
  replaceK: boolean
  adrenal: boolean
  epinephrine: boolean
  dialyticRemoval: boolean
  has: (id: string, start: number, end?: number) => boolean
  diuresis: boolean
  pressor: boolean
  oxygen: boolean
  vent: boolean
  inhaler: boolean
}
function response(p: Patient, now: number, tasks: Task[], volume: number): Response {
  const c = p.c,
    kind = pattern(c)
  const meds = new Map<string, Task>()
  const drugs = new Map<string, Task>()
  const minutes = Math.max(0, (now - p.arrival) / 60)
  for (const t of tasks) {
    if (t.pid !== p.id || t.kind !== 'treat' || t.state !== '完了' || t.end == null || t.end > now) continue
    // These decisions do not represent a dose or an administration.
    if (['potassium-shift', 'insulin', 'calcium-protection'].includes(t.drugId ?? '')) continue
    // Keep any prior response while the new administration is still latent.
    const onset =
      t.drugId === 'zirconium' || t.drugId === 'potassium'
        ? 120
        : t.drugId?.startsWith('polystyrene')
          ? 240
          : t.name === '利尿薬' && t.detail?.includes('経口')
            ? 60
            : (windows[t.name]?.[0] ?? 0)
    if (t.drugId && now < t.end + 60 * onset) continue
    const last = meds.get(t.name)
    if (t.name === '導尿' && last && last.end! <= t.end) continue
    if (!last || last.end! <= t.end) meds.set(t.name, t)
    if (t.drugId && (drugs.get(t.drugId)?.end ?? -1) <= t.end) drugs.set(t.drugId, t)
  }
  const has = (id: string, start: number, end = Infinity) => {
    const elapsed = (now - (drugs.get(id)?.end ?? -Infinity)) / 60
    return elapsed >= start && elapsed < end
  }
  const age = (name: string) => (now - (meds.get(name)?.end ?? -Infinity)) / 60
  const works = (name: string, start: number, end = Infinity) => age(name) >= start && age(name) < end
  const renal = renalCourse(p, now)
  const { minutes: dialysis, removed, soluteTime, rebound: redistribution } = renal
  const dialyticRemoval = soluteTime > 0
  const firstEpi = tasks.find((t) => t.pid === p.id && t.drugId === 'epinephrine' && t.state === '完了')?.end
  const relapseAt = firstEpi == null ? Infinity : firstEpi + 120 * 60
  const allergicRelapse =
    kind === 'allergy' &&
    !!c.recurrence &&
    now >= relapseAt &&
    (drugs.get('epinephrine')?.end ?? 0) < relapseAt
  const epinephrine = kind === 'allergy' && has('epinephrine', 3) && !allergicRelapse
  const adrenal = /副腎クリーゼ|続発性副腎不全/.test(c.dx) && has('hydrocortisone', 20, 240)
  const therapy = exposure(p, now, tasks)
  const fluids = fluidResponse(p, now, volume)
  const done = activeTreatments(p, now, tasks)
  const metabolic = metabolism(p, now, done, fluids, therapy)
  const care = acuteCare(c, now, done)
  const competing = interactions(p, now, tasks, fluids, therapy, removed, renal.weightedRate)
  const upper = upperObstruction(p, now, done)
  const catheterHours = works('導尿', 30) ? Math.min(6, (age('導尿') - 30) / 60) : 0
  const potassium = potassiumAt(p, kind, renal, upper, catheterHours, therapy, competing, metabolic)
  const clearing =
    p.dialysisStart != null && (p.dialysisEnd ?? Infinity) > now && p.renalSession?.mode !== 'ECUM'
  const deficit = c.effects.includes('輸液') && kind !== 'congestion'
  const replaced = deficit && fluids.isotonic >= Math.max(140, (c.kg ?? 60) * 3)
  const glucagon =
    therapy.glucagonAge >= 10 &&
    therapy.glucagonAge < therapy.glucoseAge &&
    !/低栄養|飢餓|飲酒|アルコール|肝不全|インスリノーマ|副腎/.test(c.dx)
  const glucoseAge = glucagon ? therapy.glucagonAge : therapy.glucoseAge
  const rescued = c.labs.血糖 < 70 && Number.isFinite(glucoseAge)
  const recurrent =
    /グリメピリド|グリベンクラミド|SU薬|遷延性|インスリン グラルギン|インスリノーマ|シベンゾリン|インスリン自己免疫/.test(
      c.meds.join(' ') + c.dx,
    )
  let measuredGlucose = c.labs.血糖
  if (rescued) {
    const peak = glucagon ? 92 : 105
    const first = glucagon ? 10 : 5
    const risen = peak - (peak - 82) * (1 - rise(glucoseAge, first, first + 10))
    measuredGlucose = risen + ((recurrent ? 48 : 88) - risen) * rise(glucoseAge, 30, recurrent ? 60 : 100)
  }
  // Support from glucose-containing maintenance fluid wanes after the bag
  // runs out. A glucose recheck and the simulated relapse share this signal.
  measuredGlucose = Math.round(measuredGlucose + Math.min(52, fluids.recentSugar / 7))
  if (metabolic.active || metabolic.diabetic) measuredGlucose = metabolic.glucose
  const rebound = rescued && recurrent && glucoseAge >= 60 && measuredGlucose < 60
  const glucose = c.labs.血糖 < 70 && measuredGlucose >= 70
  const replaceK = c.labs.K < 3.5 && therapy.potassiumSupplement >= 0.4
  const diuresis = therapy.diuretic > 0.08
  const supportAge = Math.min(age('酸素投与'), age('NPPV'), age('気道管理'))
  const niv = nivResponse(p, now)
  const oxygen = !!niv || (p.oxygen !== '室内気' && supportAge >= 2)
  const vent = oxygen && /NPPV|気道管理/.test(p.oxygen)
  const residual = residualSupport(p, now)
  const ventilation =
    niv?.ventilation ??
    (vent
      ? residual.ventilation + (1 - residual.ventilation) * rise(supportAge, 1, 45)
      : residual.ventilation)
  const inhaler = therapy.bronchodilation > 0 && kind === 'bronchospasm'
  const pressor = therapy.pressor > 0 && (c.effects.includes('昇圧薬') || c.vitals.sbp < 100)
  const { antibiotic, covered: adequateAbx } = care
  // +1 progression, 0 temporary stabilization, -1 recovery by one stage at the next review.
  let progress = c.decline ? 1 : 0
  if (metabolic.dka && metabolic.ketone < 0.6 && replaced && metabolic.glucose >= 70) progress = -1
  else if (upper.success) progress = upper.minutes < 15 ? 0 : -1
  else if (care.relief > 0.4 || (care.scoped >= 0 && kind === 'hemorrhage')) progress = -1
  else if (metabolic.high && kind === 'potassium' && (metabolic.calcium > 0.2 || metabolic.shift > 0.25))
    progress = metabolic.shift > 0.65 ? -1 : 0
  else if (metabolic.diabetic && metabolic.insulinOn && metabolic.glucose >= 70)
    progress = replaced && metabolic.minutes >= 25 ? -1 : !replaced && minutes > 90 ? 1 : 0
  else if (kind === 'hyperglycemia' && replaced && minutes < 60) progress = 0
  else if (adequateAbx && care.source)
    progress =
      care.drained >= 0 ? (antibiotic > 0.1 ? -1 : 0) : (replaced || pressor) && minutes < 100 ? 0 : progress
  // Drainage alone can briefly stabilize perfusion, but residual infection can still progress.
  else if (care.drained >= 0 && care.sourceEffect > 0.4 && (care.drained < 120 || antibiotic > 0.12))
    progress = 0
  else if (adequateAbx && kind === 'neuro') progress = antibiotic >= 0.4 ? -1 : 0
  else if (glucose && !rebound && kind === 'hypoglycemia') progress = -1
  else if (
    (soluteTime > 0 && kind === 'potassium' && c.labs.K >= 5.5 && potassium < 6.5) ||
    (kind === 'congestion' && removed > volume + 250)
  )
    progress = -1
  else if (kind === 'potassium' && metabolic.high && clearing) progress = 0
  else if (soluteTime >= 60 && /高マグネシウム|尿毒症|メトホルミン関連/.test(c.dx)) progress = 0
  else if (epinephrine) progress = -1
  else if (adrenal) progress = replaced ? -1 : 0
  else if (kind === 'bronchospasm' && therapy.steroid > 0.4 && !inhaler) progress = 0
  else if (therapy.converted) progress = -1
  else if (works('導尿', 5) && /腎後性急性腎障害/.test(c.dx)) progress = -1
  else if (kind === 'potassium' && replaceK) progress = 0
  else if (kind === 'congestion' && (diuresis || therapy.urine > 0.5) && volume - removed < 750)
    progress = therapy.urine >= 0.3 ? -1 : 0
  else if (kind === 'bronchospasm' && inhaler) progress = -1
  else if (kind === 'heat' && works('体表冷却', 10)) progress = replaced ? -1 : 0
  else if (kind === 'cold' && works('保温', 20)) progress = -1
  else if (
    kind === 'infection' &&
    adequateAbx &&
    (c.severity >= 3 || replaced || pressor || (oxygen && c.vitals.spo2 < 94))
  )
    progress = antibiotic >= 0.3 ? -1 : 0
  else if (kind === 'volume' && replaced && /脱水|腎前性|急性腎障害|胃腸炎|循環血|嘔吐/.test(c.dx))
    progress = -1
  else if (replaced && minutes < (c.decline ?? 0) * 2 && kind !== 'hyperglycemia') progress = 0
  else if (
    vent &&
    ['pulmonary', 'bronchospasm', 'congestion'].includes(kind) &&
    (!niv ||
      (!/緊張性気胸|気道閉塞/.test(c.dx) &&
        c.vitals.gcs >= 11 &&
        (c.labs['pCO₂'] > 50 ? niv.ventilation >= 0.12 : niv.gain >= 4))) &&
    ((p.niv ? (now - p.niv.started) / 60 : Math.min(age('NPPV'), age('気道管理'))) < 45 ||
      (niv &&
        c.labs['pCO₂'] > 50 &&
        niv.ventilation >= 0.45 &&
        competing.co2 < 6 &&
        c.vitals.spo2 + niv.gain >= 88 &&
        c.vitals.sbp > 90 + niv.drop &&
        (!c.problems?.includes('市中肺炎') || adequateAbx || minutes < 90)))
  )
    progress = 0
  else if (kind === 'pulmonary' && works('気道管理', 2) && c.effects.includes('気道管理')) progress = 0
  else if (
    kind === 'hemorrhage' &&
    works('止血', 5) &&
    /鼻出血|切創|穿刺部止血|シャント瘤の皮膚破綻/.test(c.dx)
  )
    progress = -1
  else if (pressor && kind !== 'obstruction') progress = 0
  // A relieved fluid burden and a persistent conduction risk may coexist.
  // Track respiratory stage independently of the overall clinical assessment.
  const primaryProgress = progress
  if (metabolic.high && potassium >= 6.5 && metabolic.calcium < 0.2) {
    progress = Math.max(0, progress)
    if (kind === 'potassium' && soluteTime > 0 && !clearing && metabolic.shift < 0.25) progress = 1
  }
  return {
    primaryProgress,
    potassium,
    upper,
    metabolic,
    care,
    competing,
    pattern: kind,
    age,
    works,
    progress,
    minutes,
    dialysis,
    removed,
    soluteTime,
    redistribution,
    allergicRelapse,
    deficit,
    volume,
    replaced,
    glucose,
    measuredGlucose,
    rebound,
    has,
    dialyticRemoval,
    therapy,
    fluids,
    antibiotic,
    ventilation,
    glucoseAge,
    replaceK,
    adrenal,
    epinephrine,
    diuresis,
    pressor,
    oxygen,
    vent,
    inhaler,
  }
}
export function evaluate(p: Patient, now: number, tasks: Task[], volume: number, step = false) {
  const c = p.c,
    b = c.vitals
  const r = response(p, now, tasks, volume),
    kind = r.pattern
  if (step) {
    const ceiling = c.severity <= 2 ? 5 : c.severity === 3 ? 2 : 1
    p.course = clamp(-1, p.course + (kind === 'congestion' ? r.primaryProgress : r.progress), ceiling)
    // Reassess ongoing metabolic stress and infection on different clocks.
    const interval = c.decline ?? 90
    const pace = r.metabolic.dka
      ? r.replaced
        ? 2.1
        : 1.5
      : c.effects.includes('抗菌薬')
        ? r.care.covered || r.replaced
          ? 1.5
          : 1.15
        : 1
    p.nextChange = now + Math.max(300, Math.round(interval * 60 * pace))
  }
  const k = Math.max(0, p.course) * (1 - r.care.relief)
  const v: Vitals = { ...b }
  const t: string[] = []
  const fx = r.therapy
  const hypoxic = b.spo2 < 94 || ['pulmonary', 'bronchospasm', 'congestion'].includes(kind)
  const pump = [
    'allergy',
    'infection',
    'obstruction',
    'hemorrhage',
    'volume',
    'ischemia',
    'hyperglycemia',
  ].includes(kind)
  if (k) {
    if (pump) {
      v.sbp -= k * (kind === 'hemorrhage' ? 14 : 10)
      v.dbp -= k * 6
      v.hr += k * (kind === 'hemorrhage' ? 11 : 8)
      v.rr += k * 3
      v.spo2 -= k * (hypoxic ? 3 : 1)
      v.gcs -= Math.max(0, k - 1)
      t.push('末梢が冷たく、脈が速くなっています')
    } else if (hypoxic) {
      v.spo2 -= k * 4
      v.rr += k * 4
      v.hr += k * 6
      v.gcs -= Math.max(0, k - 2) * 2
      v.sbp -= Math.max(0, k - 2) * 16
      t.push('呼吸努力が強く、会話が途切れます')
    } else if (kind === 'neuro' || kind === 'hypoglycemia') {
      v.gcs -= 2 * k
      v.rr -= Math.max(0, k - 2) * 2
      v.spo2 -= Math.max(0, k - 2) * 3
      v.sbp += kind === 'neuro' ? k * 5 : 0
      t.push('呼びかけへの反応が鈍くなっています')
    } else if (kind === 'potassium' || kind === 'rhythm') {
      v.hr += b.hr < 65 ? -5 * k : 8 * k
      v.sbp -= 10 * k
      v.dbp -= 5 * k
      v.gcs -= Math.max(0, k - 2)
      t.push('脈の乱れが目立ちます')
    } else {
      v.hr += k * 5
      v.sbp -= k * 6
      v.dbp -= k * 3
      v.rr += k * 2
      v.gcs -= Math.max(0, k - 1)
    }
  }
  if (r.epinephrine) {
    v.sbp += Math.min(26, Math.max(0, 115 - v.sbp))
    v.dbp += Math.min(13, Math.max(0, 70 - v.dbp))
    v.spo2 = Math.min(99, v.spo2 + 4)
    v.rr = Math.max(16, v.rr - 4)
    v.gcs = Math.min(15, v.gcs + 2)
    v.hr -= Math.min(15, Math.max(0, v.hr - 90))
    t.length = 0
    t.push('息苦しさと膨疹が軽くなりました。症状の再燃に注意')
  }
  if (r.allergicRelapse) t.push('いったん落ち着いた膨疹と呼吸苦が再び出現しました')
  if (r.adrenal) {
    v.sbp += Math.min(14, Math.max(0, 108 - v.sbp))
    v.gcs = Math.min(15, v.gcs + 1)
  }
  if (r.deficit && volume > 0) {
    const restored = Math.min(1, r.fluids.isotonic / Math.max(300, (c.kg ?? 60) * 7))
    v.sbp += Math.min(14, Math.max(0, 121 - v.sbp)) * restored
    v.dbp += Math.min(7, Math.max(0, 74 - v.dbp)) * restored
    v.hr -= Math.min(12, Math.max(0, v.hr - 82)) * restored
    if (r.replaced && kind !== 'hemorrhage') t.push('末梢の冷感がやや軽くなりました')
  }
  if (kind === 'congestion') {
    const net = volume - r.removed - fx.urine * 680
    const extra = Math.min(8, Math.max(0, net) / 150)
    v.spo2 -= extra
    v.rr += extra
    if (extra >= 2) t.push('輸液中に息苦しさが増しました')
    const relief = Math.min(1, Math.max(0, -net / 1100) + fx.diuretic * 0.35)
    if (relief > 0) {
      v.spo2 += relief * 6
      v.rr -= Math.min(relief * 7, Math.max(0, v.rr - 16))
      v.sbp -= Math.min(18 * relief, Math.max(0, v.sbp - 110))
      if (relief >= 0.2) t.push('起座呼吸がやや軽くなりました')
    }
  }
  if (r.removed > 0) {
    const excess = Math.max(0, r.removed - volume - (c.kg && c.dryWeight ? (c.kg - c.dryWeight) * 1000 : 0))
    if (excess >= 400) {
      v.sbp -= Math.min(35, excess / 55)
      v.hr += Math.min(20, excess / 100)
      t.push('除水が進み、血圧低下と気分不良がみられます')
    }
  }
  const residual = residualSupport(p, now)
  if (!p.niv && p.weaning) {
    // Respiratory effort can return faster than the venous gas changes.
    v.rr -= Math.min(Math.max(v.rr - 17, 0), residual.unload)
    v.sbp -= residual.drop
    v.dbp -= residual.drop * 0.5
    if (!r.oxygen) v.spo2 += Math.min(Math.max(0, 99 - v.spo2), residual.gain)
  }
  if (r.oxygen) {
    const { flow, high, fio } = r.competing.air
    const highFlowEffect = high ? rise(r.age('酸素投与'), 0, 12) : 0
    if (high) v.rr -= Math.min(Math.max(0, v.rr - 16), (flow / 12) * highFlowEffect)
    const niv = nivResponse(p, now)
    const gain = r.vent
      ? (niv?.gain ?? 6 + 5 * r.ventilation)
      : high
        ? Math.min(15, (fio - 21) * 0.27 * (0.55 + flow / 120)) * (0.6 + 0.4 * highFlowEffect)
        : /リザーバー/.test(p.oxygen)
          ? 8
          : /マスク/.test(p.oxygen)
            ? 6
            : flow
              ? Math.min(5, flow * 1.4)
              : 4
    if (v.spo2 < 98) v.spo2 = Math.min(99, v.spo2 + Math.max(gain, residual.gain))
    if (r.vent) v.rr -= Math.min(Math.max(v.rr - 17, 0), niv?.unload ?? 1 + 5 * r.ventilation)
    if (niv) {
      if (p.niv && p.niv.settings.rate > b.rr && r.ventilation > 0.25)
        v.rr = Math.max(v.rr, p.niv.settings.rate)
      v.sbp -= niv.drop
      v.dbp -= niv.drop * 0.5
      if (v.sbp < 90) t.push('陽圧補助中に血圧低下がみられます')
      if (b.gcs < 11) t.push('マスクの密着不良。気道保護と呼吸管理方針の再評価が必要です')
    }
  }
  if (r.inhaler || (kind === 'bronchospasm' && fx.steroid)) {
    const effect = Math.min(1, fx.bronchodilation + fx.steroid * 0.45)
    v.rr -= Math.min(7 * effect, Math.max(0, v.rr - 16))
    if (v.spo2 < 99) v.spo2 = Math.min(99, v.spo2 + 3 * effect)
    if (effect > 0.3) t.push('喘鳴が軽くなりました')
  }
  v.hr += fx.beta * 8
  if (fx.pressor > 0) {
    const strength = r.pressor ? 1 : 0.55
    v.sbp += 16 * fx.pressor * strength
    v.dbp += 9 * fx.pressor * strength
    v.hr += fx.pressorPulse
    if (fx.pressor > 0.1) t.push('昇圧薬の作用中。血圧・脈拍と末梢循環を再評価してください')
  }
  if (fx.nitrate || fx.calciumBlock) {
    const drop =
      (/右室梗塞|大動脈弁狭窄/.test(c.dx) ? 26 : 12) * fx.nitrate +
      Math.max(10, (v.sbp - 95) * 0.23) * fx.calciumBlock
    v.sbp -= drop
    v.dbp -= drop * 0.48
    v.hr += drop * 0.22
    if (fx.nitrate > 0.3 && /狭心症/.test(c.dx)) t.push('胸部の圧迫感が軽くなりました')
    if (v.sbp < 90) t.push('血圧が低下し、気分不良を訴えています')
  }
  if (fx.rateControl || fx.converted) {
    if (fx.converted) {
      v.hr = 86
      t.push('動悸が急に治まりました。脈は整っています')
    } else if (/早期興奮|心室頻拍|房室ブロック|BRASH/.test(c.dx)) {
      v.sbp -= 24 * fx.rateControl
      if (v.hr < 60) v.hr -= 10 * fx.rateControl
      t.push('冷汗があり、末梢の脈を触れにくくなりました')
    } else {
      v.hr -= Math.max(0, Math.min(37, v.hr - 75)) * fx.rateControl
    }
    v.sbp -= 8 * fx.rateControl
    v.dbp -= 4 * fx.rateControl
  }
  if (fx.vagolytic) v.hr += fx.vagolytic * (/完全房室ブロック|BRASH/.test(c.dx) ? 2 : 17)
  if (c.vulnerability === 'sugar') {
    if (r.glucose) {
      v.gcs = Math.min(15, v.gcs + 2)
      t.push('冷汗は改善。初診時の神経・循環所見をもう一度確認してください')
    } else if (r.minutes >= 20) v.gcs -= 1
  } else if (c.problems?.includes('低血糖症') && kind !== 'hypoglycemia') {
    if (r.glucose) {
      v.gcs = Math.min(14, v.gcs + 3)
      t.push(
        kind === 'neuro'
          ? '呼びかけへの反応は改善。言葉の出にくさと右上肢の脱力が残ります'
          : '開眼し会話が可能。四肢冷感は残っています',
      )
    } else if (!r.rebound && r.minutes > 15) v.gcs -= 1
  }
  if (c.problems?.includes('市中肺炎') && r.minutes >= 30) {
    const burden = rise(r.minutes, 30, 210) * (1 - r.antibiotic)
    v.rr += 4 * burden
    v.spo2 -= 4 * burden
    v.hr += 10 * burden
    if (burden > 0.35) t.push('局所の粗いラ音と痰が持続しています')
    if (r.ventilation > 0.4 && c.labs['pCO₂'] > 55) v.gcs = Math.min(15, v.gcs + 1)
  }
  if (c.problems?.includes('上部消化管出血')) {
    const loss = rise(r.minutes - Math.max(0, r.care.scoped), 0, 145)
    v.sbp -= 34 * loss
    v.hr += 20 * loss
    if (loss > 0.35 && r.care.scoped < 0) t.push('黒色便が再度あり、顔色が悪くなっています')
  }
  if (c.problems?.includes('低カリウム血症') && r.replaced && !r.replaceK)
    t.push('立ちくらみは軽減しましたが脚の力が戻りません')
  if (r.glucose && kind === 'hypoglycemia') {
    v.gcs = Math.max(v.gcs, Math.min(15, b.gcs + (r.glucoseAge >= 15 ? 6 : 3)))
    v.hr -= Math.min(14, Math.max(0, v.hr - 90))
    t.length = 0
    t.push('発汗が減り、呼びかけへの反応が改善しました')
  }
  if (r.rebound) {
    v.gcs = Math.min(v.gcs, 12)
    t.push('いったん落ち着いた冷汗が再び出ています')
  }
  if (
    (kind === 'potassium' || c.problems?.includes('高カリウム血症')) &&
    c.labs.K >= 5.5 &&
    r.soluteTime >= 30 &&
    r.potassium < 5.8 &&
    v.hr < 55
  )
    v.hr += 9
  const hyperthermia = kind === 'heat' || /セロトニン症候群|悪性症候群/.test(c.dx)
  if (hyperthermia && r.works('体表冷却', 10))
    v.temp = Math.max(37.5, b.temp - Math.min(2.8, r.age('体表冷却') * 0.08))
  if (kind === 'cold' && r.works('保温', 20))
    v.temp = Math.min(36.3, b.temp + Math.min(3, r.age('保温') / 60))
  if (fx.fever && !hyperthermia) {
    const cooling = Math.min(0.95, Math.max(0, v.temp - 37.1)) * fx.fever
    v.temp -= cooling
    v.hr -= Math.min(Math.max(0, v.hr - 78), cooling * 6)
    if (c.effects.includes('解熱鎮痛薬') && fx.fever > 0.3) t.push('痛みやつらさは少し和らいだとのことです')
  }
  if (fx.migraine > 0.35 && /片頭痛/.test(c.dx)) t.push('拍動性の痛みが軽くなり、光が気にならなくなりました')
  if (r.has('dextromethorphan', 45, 240) && /咳|気管支炎/.test(c.chief + c.dx))
    t.push('咳のつらさは和らぎました')
  if (r.works('鎮痙薬', 20, 90) && /尿管結石/.test(c.dx)) t.push('間欠的な痛みが少し和らぎました')
  if (
    r.works('消化管治療薬', 45, 240) &&
    /胃炎|胃食道逆流/.test(c.dx) &&
    ['omeprazole', 'famotidine', 'esomeprazole'].some((id) => r.has(id, 45, 240))
  )
    t.push('心窩部の不快感はやや軽快しました')
  if (fx.sedation) {
    v.gcs -= Math.round(2 * fx.sedation)
    v.rr -= Math.min(3 * fx.sedation, Math.max(0, v.rr - 7))
    if (fx.sedation >= 0.3) t.push('傾眠があるため呼吸と意識を再評価')
  }
  if (r.works('抗けいれん薬', 5, 30) && /てんかん|けいれん/.test(c.dx)) t.push('観察時にけいれんは認めません')
  if (r.works('制吐薬', 15, 180) && c.effects.includes('制吐薬')) t.push('吐き気が軽くなりました')
  if (r.works('抗アレルギー薬', 30, 240) && c.effects.includes('抗アレルギー薬') && !r.epinephrine)
    t.push('かゆみが軽くなりました')
  if (c.dx === '腎後性急性腎障害' && r.works('導尿', 60, 360)) {
    t.push('初回の排尿後も尿量が多く、直近1時間は約350 mLです')
    if (r.works('導尿', 120) && volume < 500) {
      v.sbp -= 18
      v.hr += 12
      t.push('口渇と立ちくらみを訴えています。尿量・出納の確認をお願いします')
    }
  }
  if (r.works('導尿', 5) && /尿閉|腎後性急性腎障害|尿道カテーテル閉塞/.test(c.dx)) {
    t.push('排尿があり、下腹部の張りが軽くなりました')
    if (/尿閉/.test(c.dx)) {
      const relief = rise(r.age('導尿'), 2, 25)
      v.sbp -= Math.min(17, Math.max(0, v.sbp - 120)) * relief
      v.hr -= Math.min(13, Math.max(0, v.hr - 80)) * relief
    }
  }
  if (r.works('安静', 30) && c.dx === '血圧上昇') {
    v.sbp -= 14
    v.dbp -= 5
  }
  if (r.works('安静', 30) && /過換気症候群|過換気による/.test(c.dx)) {
    v.rr = 18
    v.hr = 84
  }
  if (r.works('止血', 5) && /鼻出血|切創|穿刺部止血|シャント瘤の皮膚破綻/.test(c.dx))
    t.push('外からの出血は止まっています')
  if (r.works('固定', 10) && c.effects.includes('固定')) t.push('固定後、動かした際の痛みが減りました')
  if (r.antibiotic) {
    v.temp = Math.max(Math.min(v.temp, 37), v.temp - 0.55 * r.antibiotic)
    v.hr -= Math.min(8 * r.antibiotic, Math.max(v.hr - 80, 0))
  }
  const m = r.metabolic,
    a = r.care
  if (a.relief > 0) {
    const tension = c.dx.includes('緊張性')
    v.spo2 += a.relief * (tension ? 15 : 4)
    v.rr -= Math.max(0, v.rr - 20) * a.relief * 0.8
    v.hr -= Math.max(0, v.hr - 92) * a.relief * 0.75
    if (tension) {
      v.sbp += a.relief * 35
      v.dbp += a.relief * 15
      v.gcs += Math.round(a.relief * 2)
    }
    t.push(
      a.tube >= 0
        ? '胸腔ドレーン留置後、呼吸音が戻り始めています'
        : a.release > 15
          ? '減圧後に再び呼吸苦が増えています'
          : '減圧後に胸郭の動きが改善。再緊張に注意',
    )
  }
  if (a.drained >= 0) {
    if (c.dx.includes('膿胸')) {
      v.spo2 += Math.min(6, Math.max(0, 96 - v.spo2)) * a.sourceEffect
      v.rr -= Math.min(6, Math.max(0, v.rr - 18)) * a.sourceEffect
      t.push('胸腔排液を確認。呼吸状態と排液の推移を確認してください')
    }
    v.sbp += a.sourceEffect * Math.min(12, Math.max(0, 105 - v.sbp))
    v.hr -= a.sourceEffect * Math.min(9, Math.max(0, v.hr - 85))
    t.push('感染源への処置が終了。循環と感染徴候を再評価してください')
  }
  if (r.upper.treated) {
    if (!r.upper.success)
      t.push('閉塞を解除できず、尿流が確認できません。泌尿器科と別経路の減圧を再検討してください')
    else {
      t.push(
        r.upper.urine > 0
          ? '尿路減圧後に尿流が再開。時間尿量、出納と電解質を再評価してください'
          : '尿路減圧が完了。尿流の再評価をお願いします',
      )
      const loss = rise(r.upper.urine - volume, 650, 1800)
      v.sbp -= 24 * loss
      v.hr += 14 * loss
      if (loss > 0.2) t.push('排尿が増え、口渇が強くなりました')
    }
  }
  if (a.scoped >= 0) t.push('内視鏡的止血後です。残存する貧血と再出血を確認してください')
  if (m.high && b.hr < 60) {
    const relief = Math.min(1, m.calcium * 0.62 + m.shift * 0.76)
    v.hr += Math.max(0, 62 - v.hr) * relief
    v.sbp += Math.max(0, 104 - v.sbp) * relief * 0.5
  }
  if (m.high && r.potassium >= 6.0 && m.calcium < 0.5 && (kind === 'congestion' || r.soluteTime > 0)) {
    const stress = rise(r.potassium, 6, 7.1) * rise(r.minutes, 20, 135) * (1 - m.calcium)
    if (b.hr < 65) v.hr -= Math.max(0, v.hr - 32) * stress
    v.sbp -= 12 * stress
    if (stress > 0.18) t.push('脈拍の不整が続いています。心電図と電解質の再確認をお願いします')
  }
  if (m.high && m.calcium > 0.3) t.push('心筋保護の作用中。血清Kは別途再検してください')
  if (m.gi && m.shift > 0.25) t.push('GI療法後。血糖の遅発性低下とK再上昇に注意')
  if (m.paused) t.push('低Kのため持続インスリンを保留。電解質と再開条件を確認してください')
  if (m.active && m.diabetic && m.minutes > 0 && m.glucose >= 70 && !m.insulinOn && !m.paused)
    t.push('持続管理終了。再検して次の管理方針を確認してください')
  if (m.dka && m.recovery > 0) {
    v.rr -= Math.max(0, v.rr - 17) * m.recovery
    if (r.replaced && m.recovery > 0.45) v.gcs = Math.min(15, v.gcs + 1)
    v.hr -= Math.max(0, v.hr - 88) * m.recovery * 0.65
  }
  if (m.active && m.glucose < 70) {
    v.gcs = Math.min(v.gcs, m.glucose < 54 ? 10 : 13)
    v.hr += 10
    t.push('冷汗と反応低下。直ちに血糖を再確認してください')
  }
  competingSigns(v, t, r.competing)
  sustainedRisk(p, now, v, r.progress, t)
  v.sbp = clamp(44, Math.round(v.sbp), 260)
  v.dbp = clamp(21, Math.round(v.dbp), v.sbp - 10)
  v.hr = clamp(19, Math.round(v.hr), 220)
  v.rr = clamp(4, Math.round(v.rr), 60)
  v.spo2 = clamp(52, Math.round(v.spo2), 100)
  v.gcs = clamp(3, v.gcs, 15)
  v.temp = round(v.temp)
  p.v = v
  p.reassessment = t.join('。')
  return r
}
// Calculate coupled measurements once at collection. Never recompute an
// existing specimen when a later intervention completes or a report arrives.
export function sampleLabs(p: Patient, now: number, tasks: Task[], keys: string[], volume: number) {
  const r = response(p, now, tasks, volume),
    k = Math.max(0, p.course)
  const b = p.c.labs,
    values = { ...b },
    d = p.c.dx,
    kind = r.pattern,
    fx = r.therapy
  const shock = ['hemorrhage', 'infection', 'obstruction', 'volume', 'ischemia'].includes(kind)
  const { isotonic, earlier, saline, freeWater } = r.fluids
  const restored = r.deficit ? Math.min(1, isotonic / 650) : 0
  const renalLag = r.deficit ? Math.min(1, earlier / 600) * rise(r.minutes, 60, 270) : 0
  const clearance = Math.min(1, r.soluteTime / 170)
  const redistribution = 1 - r.redistribution
  const responseToAbx = r.antibiotic
  const m = r.metabolic
  if (shock) {
    const perfusion = 0.46 * restored + 0.27 * responseToAbx + 0.21 * r.care.sourceEffect
    values.乳酸 = Math.max(0.6, b.乳酸 + k * 0.7 - perfusion * Math.max(0, b.乳酸 - 1))
  }
  if (p.c.problems?.includes('上部消化管出血'))
    values.Hb -= 1.65 * rise(r.minutes - Math.max(0, r.care.scoped), 10, 150)
  if ((p.c.effects.includes('抗菌薬') || kind === 'infection') && b.WBC > 10000)
    values.WBC = Math.round((b.WBC * (1 + 0.025 * k - 0.08 * responseToAbx)) / 100) * 100
  if (kind === 'hemorrhage')
    values.Hb = Math.max(
      3,
      b.Hb -
        0.55 *
          Math.max(
            k,
            r.care.scoped >= 0
              ? Math.min(5, Math.floor((r.minutes - r.care.scoped) / (p.c.decline ?? 90)))
              : 0,
          ) -
        Math.min(0.85, isotonic / 1300),
    )
  if (p.c.vulnerability === 'anemia' && kind !== 'hemorrhage')
    values.Hb *= 1 - Math.min(0.12, Math.max(0, isotonic - r.removed) / 10500)
  if ((shock || r.deficit) && b.Cr < 7) {
    values.Cr += 0.12 * k * rise(r.minutes, 25, 110)
    if (kind !== 'obstruction' && !/尿細管壊死|尿細管障害|腎炎|間質性/.test(d)) {
      values.Cr -= Math.min(0.55, Math.max(0, b.Cr - (p.c.past?.Cr ?? 0.85)) * 0.32) * renalLag
      values.BUN -= Math.min(10, Math.max(0, b.BUN - 13) * 0.26) * renalLag
    }
  }
  if (d === '腎後性急性腎障害') {
    const hours = r.works('導尿', 30) ? Math.min(6, (r.age('導尿') - 30) / 60) : 0
    values.Cr += k * 0.18 - hours * 0.17
    values.BUN += k * 3 - hours * 2
  }
  if (r.upper.success) {
    const progress = rise(r.upper.minutes, 45, 540)
    values.Cr -= Math.max(0, b.Cr - (p.c.past?.Cr ?? 0.95)) * progress * 0.38
    values.BUN -= Math.max(0, b.BUN - 15) * progress * 0.32
    values['HCO₃⁻'] += Math.max(0, 22 - b['HCO₃⁻']) * progress * 0.45
  }
  values.K = r.potassium
  if (r.dialyticRemoval) {
    values.BUN *= 1 - 0.55 * clearance * redistribution
    values.Cr *= 1 - 0.34 * clearance * redistribution
    values.Mg -= Math.max(0, b.Mg - 2.5) * clearance * 0.76
    values.P -= Math.max(0, b.P - 3.8) * clearance * 0.6 * redistribution
    if (/メトホルミン関連/.test(d)) values.乳酸 -= Math.max(0, b.乳酸 - 1) * clearance * 0.5
  }
  if (/心筋梗塞/.test(d)) values.トロポニン += Math.min(520, r.minutes * 1.8)
  values.血糖 = r.measuredGlucose
  if (m.diabetic) {
    values.Na += Math.max(-2, (b.血糖 - values.血糖) * 0.016)
    values.P = Math.max(0.6, values.P - m.recovery * 1.25)
    values['βヒドロキシ酪酸'] = m.ketone
  } else if (b.血糖 > 200 && (kind === 'hyperglycemia' || /高血糖/.test(d))) {
    const fall = Math.min(95, isotonic / 12)
    values.血糖 = Math.max(120, values.血糖 - fall)
    values.Na += fall * 0.014
  }
  if (b.血糖 >= 70)
    values.血糖 = Math.round(values.血糖 + fx.steroid * (/糖尿病/.test(p.c.history) ? 48 : 18))
  // A fall in glucose during volume replacement is not proof that ketogenesis has stopped.
  if (kind === 'hyperglycemia' && b['HCO₃⁻'] < 18) {
    values['HCO₃⁻'] -= Math.min(3.8, k * 0.85)
    values['pCO₂'] -= Math.min(2.8, k * 0.7)
  }
  if (!/偽性低Na/.test(d)) {
    const dilution = Math.min(5, freeWater / (b.Na > 150 ? 235 : 340))
    values.Na -= dilution
    if (/消化管喪失に伴う低Na|低Na血症性脱水/.test(d))
      values.Na += Math.min(4.2, isotonic / 380 + earlier / 520)
    if (/高ナトリウム血症性脱水|自由水不足/.test(d)) values.Na -= Math.min(1.3, isotonic / 1600)
    values.Cl += Math.min(4.5, saline / 420) - dilution * 0.68
  }
  // Ventilation, concentration and buffering can change independently of SpO2.
  const co2 = b['pCO₂'],
    hco3 = b['HCO₃⁻']
  const unloading = kind === 'bronchospasm' ? fx.bronchodilation : kind === 'congestion' ? fx.urine : 0
  if (/過換気による/.test(d) && r.works('安静', 5)) {
    const relaxed = rise(r.age('安静'), 5, 45)
    values['pCO₂'] += 14 * relaxed
    values['HCO₃⁻'] += 2.3 * relaxed
  }
  const hypercapnia =
    co2 > 50 && (p.c.vulnerability === 'lung' || ['bronchospasm', 'pulmonary', 'congestion'].includes(kind))
  if (hypercapnia)
    values['pCO₂'] += k * 3 - Math.min(22, co2 - 46) * Math.min(1, 0.78 * r.ventilation + 0.21 * unloading)
  if (kind === 'bronchospasm' && co2 < 39) values['pCO₂'] += Math.min(4, 39 - co2) * unloading
  values['pCO₂'] += fx.sedation * 4 + r.competing.co2
  values.Mg -= 0.22 * r.competing.depletion
  values.Cr += 0.65 * r.competing.renal
  values.BUN += 8 * r.competing.renal
  values['HCO₃⁻'] += Math.max(0, 23 - hco3) * clearance * 0.74 - Math.min(3, Math.max(0, saline - 350) / 550)
  if (shock) values['HCO₃⁻'] += 0.7 * (b.乳酸 - values.乳酸)
  if (m.dka) {
    const repaired = m.recovery * (23 - hco3)
    values['HCO₃⁻'] += repaired
    values['pCO₂'] += repaired * 1.22
    values.Cl += Math.max(0, values.Na - b.Na) * 0.62
  }
  if (r.care.relief && b.乳酸 > 2)
    values.乳酸 -=
      Math.max(0, b.乳酸 - 1.6) * r.care.relief * rise(Math.max(r.care.tube, r.care.release), 3, 95)
  if (r.care.relief) values['pCO₂'] -= r.care.relief * Math.max(0, values['pCO₂'] - 44)
  values['HCO₃⁻'] = Math.max(3, values['HCO₃⁻'])
  // Carry renal buffering and chloride-rich dilution into ventilation.
  const bicarbonateChange = values['HCO₃⁻'] - hco3
  if (!m.dka && co2 <= 48 && !/過換気による/.test(d)) {
    values['pCO₂'] += bicarbonateChange * rise(r.minutes, 5, 55)
  }
  if (r.soluteTime > 0) {
    const bath = clearance * 0.45
    values.Na += (139 - values.Na) * bath
    const residualGap = b.Na - b.Cl - hco3
    values.Cl = values.Na - values['HCO₃⁻'] - (residualGap + (11 - residualGap) * clearance * 0.7)
  }
  values.AG = values.Na - values.Cl - values['HCO₃⁻']
  values.pH = gasPH(b.pH, hco3, co2, values['HCO₃⁻'], values['pCO₂'])
  const out: Record<string, number> = {}
  for (const key of keys) if (Number.isFinite(values[key])) out[key] = +values[key].toFixed(2)
  return out
}

// One shared concentration for the lab, ECG and bedside risk calculation.
function potassiumAt(
  p: Patient,
  kind: Pattern,
  renal: ReturnType<typeof renalCourse>,
  upper: ReturnType<typeof upperObstruction>,
  catheterHours: number,
  fx: ReturnType<typeof exposure>,
  competing: ReturnType<typeof interactions>,
  m: ReturnType<typeof metabolism>,
) {
  const b = p.c.labs,
    stage = Math.max(0, p.course)
  let K = b.K
  if (p.c.dx === '腎後性急性腎障害') K += 0.12 * stage - catheterHours * 0.22
  if (b.K > 5) {
    if (kind === 'potassium') K += stage * 0.12 * (1 - rise(renal.soluteTime, 0, 25))
    if (b.K >= 5.5) K -= 0.42 * fx.potassiumBinder
    if (upper.success) K -= Math.max(0, K - 4.1) * Math.min(1, upper.urine / 1750)
    K -= Math.min(renal.potassiumRemoval, Math.max(0, K - 4))
  }
  if (b.K < 3.5 && !m.diabetic) K += 0.32 * fx.potassiumSupplement
  K -= 0.13 * fx.beta + 0.24 * fx.urine
  K += -0.19 * competing.depletion - 0.38 * competing.shift + 0.38 * competing.renal
  return Math.max(1.4, K - m.shift - m.insulinK + (m.diabetic ? m.replacement : 0))
}

// ECG observations are captured once, at acquisition. No electrolyte result
// is disclosed by the tracing. Limit dynamic descriptions to the authored
// conduction phenotypes and do not replace concurrent ECG pathology.
export function potassiumECG(p: Patient, now: number, tasks: Task[]): string | undefined {
  if (p.c.labs.K < 5.5 || /偽性/.test(p.c.dx)) return
  const baseline = p.c.results.心電図 ?? ''
  if (!/尖鋭|T波増高|高いT波|接合部調律/.test(baseline)) return
  const r = response(p, now, tasks, delivered(p, now))
  if (r.metabolic.calcium > 0.25)
    return '心筋保護後。伝導障害の増悪はみられず。血清Kの低下を意味しないため再検が必要。'
  if (r.potassium < 5.8)
    return baseline.includes('接合部調律')
      ? '接合部調律。QRS延長は目立たなくなったが、徐脈が残存。'
      : '尖鋭なT波は目立たず。血清Kの再検と再上昇に注意。'
  if (r.potassium >= 6.5 && (r.soluteTime > 0 || r.removed > 0 || (r.metabolic.gi && r.minutes > 120))) {
    const rhythm = p.c.vitals.hr < 60 ? '徐脈、' : ''
    return rhythm + 'T波の尖鋭化が目立ち、QRS幅はやや延長。伝導障害の進行に注意。'
  }
  if (r.potassium < p.c.labs.K - 0.4 && /尖鋭|T波増高|高いT波/.test(baseline))
    return 'T波増高はやや軽減。血清Kの再検が必要。'
}
