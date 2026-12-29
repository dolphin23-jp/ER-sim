import { renalOrder, renalCourse } from './dialysis'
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
  if (c.labs.血糖 < 60 && /低血糖/.test(d)) return 'hypoglycemia'
  if (/糖尿病性ケトアシドーシス|正常血糖ケトアシドーシス|高浸透圧高血糖|糖尿病性ケトーシス/.test(d))
    return 'hyperglycemia'
  if (/カリウム血症|BRASH/.test(d)) return 'potassium'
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
  解熱鎮痛薬: [30, 60, 300],
  制吐薬: [15, 180],
  抗アレルギー薬: [3, 10, 30, 60, 120, 240],
  副腎皮質ステロイド: [20, 60, 120, 240],
  気管支拡張薬: [5, 15, 180],
  昇圧薬: [3, 30, 60],
  利尿薬: [20, 60, 180],
  糖補正: [5, 15, 45, 60, 90],
  電解質補正: [10, 30, 60, 120, 180, 240, 360],
  抗菌薬: [30, 90, 240, 480],
  抗けいれん薬: [5, 30],
  消化管治療薬: [45, 240],
  鎮痙薬: [20, 90],
  モニター: [],
  バイタル再測定: [],
  酸素投与: [2, 5],
  NPPV: [3, 10, 30],
  酸素終了: [2],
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
  if (t.name === '酸素終了') p.oxygen = '室内気'
  else if (['酸素投与', '気道管理', 'NPPV'].includes(t.name)) p.oxygen = t.detail || t.name
  if (t.name === '透析') {
    // The clinician orders the conditions. The receiving team takes time to set up.
    if (!p.c.effects.includes('透析') || p.dialysisAt || p.dialysisStart) return
    if (/シャント閉塞/.test(p.c.dx) && /アクセス AVF/.test(t.detail ?? '')) return
    const activeAccess = /維持透析|維持血液透析|シャント/.test(p.c.history)
    if (!activeAccess && /アクセス AV[FG]/.test(t.detail ?? '')) return
    const prep = /新規カテーテル/.test(t.detail ?? '') ? 45 : 25
    p.renalSession = renalOrder(p.c, t.detail ?? '')
    p.dialysisAt = at + prep * 60
    schedule(p, at, [
      prep,
      ...Array.from({ length: p.renalSession.hours * 2 }, (_, i) => prep + (i + 1) * 30),
      prep + p.renalSession.hours * 60 + 90,
    ])
    return
  }
  schedule(p, at, windows[t.name] ?? [])
}
interface Response {
  pattern: Pattern
  age: (name: string) => number
  works: (name: string, start: number, end?: number) => boolean
  progress: number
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
  rebound: boolean
  binder: boolean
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
  const { minutes: dialysis, removed, soluteTime, rebound: redistribution } = renalCourse(p, now)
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
  const deficit = c.effects.includes('輸液') && kind !== 'congestion'
  const replaced = deficit && volume >= Math.max(140, (c.kg ?? 60) * 3)
  const insulin = /インスリン|insulin/i.test(meds.get('糖補正')?.detail ?? meds.get('糖補正')?.drugId ?? '')
  const glucose = c.labs.血糖 < 70 && works('糖補正', 5) && !insulin
  const rebound =
    glucose &&
    age('糖補正') >= 60 &&
    /グリメピリド|グリベンクラミド|SU薬|遷延性|インスリン グラルギン|インスリノーマ/.test(
      c.meds.join(' ') + c.dx,
    )
  const binder =
    c.labs.K >= 5.5 && (has('zirconium', 120) || has('polystyrene', 240) || has('polystyreneca', 240))
  const replaceK = c.labs.K < 3.5 && has('potassium', 120)
  const diuresis =
    c.effects.includes('利尿薬') &&
    works('利尿薬', meds.get('利尿薬')?.detail?.includes('経口') ? 60 : 20, 180) &&
    !/維持透析|維持血液透析|無尿/.test(c.history)
  const oxygen = p.oxygen !== '室内気' && Math.min(age('酸素投与'), age('NPPV'), age('気道管理')) >= 2
  const vent = oxygen && /NPPV|気道管理/.test(p.oxygen)
  const inhaler = works('気管支拡張薬', 5, 180) && kind === 'bronchospasm'
  const pressor = works('昇圧薬', 3, 60) && c.effects.includes('昇圧薬')
  const abx = meds.get('抗菌薬')
  const suitableAntibiotic =
    abx != null &&
    (!abx.drugId ||
      (/肺炎|肺臓炎|気管支/.test(c.dx)
        ? ['ceftriaxone', 'pipera', 'azithromycin', 'levofloxacin', 'sulbactam', 'cefepime', 'meropenem']
        : /尿路|腎盂|前立腺|膀胱/.test(c.dx)
          ? ['ceftriaxone', 'pipera', 'levofloxacin', 'cefepime', 'meropenem']
          : /皮膚|蜂窩|創|丹毒/.test(c.dx)
            ? ['cefazolin', 'ceftriaxone', 'sulbactam', 'pipera', 'meropenem']
            : ['ceftriaxone', 'pipera', 'cefepime', 'meropenem', 'cefmetazole', 'sulbactam']
      ).includes(abx.drugId))
  const adequateAbx =
    suitableAntibiotic &&
    kind === 'infection' &&
    c.effects.includes('抗菌薬') &&
    works('抗菌薬', 30, 480) &&
    !(c.severity <= 2 && /経口|amoxicillin/.test((abx?.detail ?? '') + (abx?.drugId ?? '')))
  // +1 progression, 0 temporary stabilization, -1 recovery by one stage at the next review.
  let progress = c.decline ? 1 : 0
  if (glucose && !rebound && kind === 'hypoglycemia') progress = -1
  else if (
    (soluteTime >= 30 && kind === 'potassium' && c.labs.K >= 5.5) ||
    (kind === 'congestion' && removed > volume + 250)
  )
    progress = -1
  else if (soluteTime >= 60 && /高マグネシウム|尿毒症|メトホルミン関連/.test(c.dx)) progress = 0
  else if (epinephrine) progress = -1
  else if (adrenal) progress = replaced ? -1 : 0
  else if (kind === 'bronchospasm' && works('副腎皮質ステロイド', 120, 480)) progress = 0
  else if (works('導尿', 5) && /腎後性急性腎障害/.test(c.dx)) progress = -1
  else if (kind === 'potassium' && replaceK) progress = 0
  else if (kind === 'congestion' && diuresis) progress = age('利尿薬') >= 60 ? -1 : 0
  else if (kind === 'bronchospasm' && inhaler) progress = -1
  else if (kind === 'heat' && works('体表冷却', 10)) progress = replaced ? -1 : 0
  else if (kind === 'cold' && works('保温', 20)) progress = -1
  else if (adequateAbx && (c.severity >= 3 || replaced || pressor)) progress = age('抗菌薬') >= 90 ? -1 : 0
  else if (kind === 'volume' && replaced && /脱水|腎前性|急性腎障害|胃腸炎|循環血|嘔吐/.test(c.dx))
    progress = -1
  else if (replaced && minutes < (c.decline ?? 0) * 2 && kind !== 'hyperglycemia') progress = 0
  else if (vent && ['pulmonary', 'congestion'].includes(kind) && age('NPPV') < 45) progress = 0
  else if (kind === 'pulmonary' && works('気道管理', 2) && c.effects.includes('気道管理')) progress = 0
  else if (kind === 'hemorrhage' && works('止血', 5) && /鼻出血|切創|穿刺部止血/.test(c.dx)) progress = -1
  else if (pressor && kind !== 'obstruction') progress = 0
  return {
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
    rebound,
    has,
    dialyticRemoval,
    binder,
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
    p.course = clamp(-1, p.course + r.progress, ceiling)
    p.nextChange = now + Math.max(300, (c.decline ?? 90) * 60)
  }
  const k = Math.max(0, p.course)
  const v: Vitals = { ...b }
  const t: string[] = []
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
    const restored = Math.min(1, volume / Math.max(300, (c.kg ?? 60) * 7))
    v.sbp += Math.min(14, Math.max(0, 121 - v.sbp)) * restored
    v.dbp += Math.min(7, Math.max(0, 74 - v.dbp)) * restored
    v.hr -= Math.min(12, Math.max(0, v.hr - 82)) * restored
    if (r.replaced && kind !== 'hemorrhage') t.push('末梢の冷感がやや軽くなりました')
  }
  if (kind === 'congestion') {
    const extra = Math.min(8, Math.floor(Math.max(0, volume - r.removed) / 150))
    v.spo2 -= extra
    v.rr += extra
    if (extra >= 2) t.push('輸液中に息苦しさが増しました')
    const relief = Math.min(1, Math.max(0, (r.removed - volume) / 1200))
    if (r.diuresis || relief >= 0.2) {
      const effect = r.diuresis ? 1 : relief
      v.spo2 += Math.round(effect * 6)
      v.rr -= Math.min(effect * 6, Math.max(0, v.rr - 16))
      v.sbp -= Math.min(18 * effect, Math.max(0, v.sbp - 110))
      t.push('起座呼吸がやや軽くなりました')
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
  if (r.oxygen && v.spo2 < 98) {
    const gain = r.vent ? 10 : /高流量|リザーバー/.test(p.oxygen) ? 8 : /マスク/.test(p.oxygen) ? 6 : 4
    v.spo2 = Math.min(99, v.spo2 + gain)
    if (r.vent && v.rr > 22) v.rr -= 4
  }
  if (r.inhaler) {
    v.rr -= Math.min(7, Math.max(0, v.rr - 16))
    v.spo2 = Math.min(99, v.spo2 + 3)
    v.hr += r.age('気管支拡張薬') < 15 ? 7 : 2
    t.push('喘鳴が軽くなりました')
  }
  if (r.pressor && v.sbp < 115) {
    v.sbp += 16
    v.dbp += 9
  }
  if (r.glucose && !r.rebound) {
    v.gcs = Math.max(v.gcs, Math.min(15, b.gcs + (r.age('糖補正') >= 15 ? 6 : 3)))
    v.hr = Math.min(v.hr, 90)
    t.length = 0
    t.push('発汗が減り、呼びかけへの反応が改善しました')
  }
  if (r.rebound) {
    v.gcs = Math.min(v.gcs, 12)
    t.push('いったん落ち着いた冷汗が再び出ています')
  }
  if (kind === 'potassium' && c.labs.K >= 5.5 && r.soluteTime >= 30 && v.hr < 55) v.hr += 9
  if (kind === 'heat' && r.works('体表冷却', 10))
    v.temp = Math.max(37.5, b.temp - Math.min(2.8, r.age('体表冷却') * 0.08))
  if (kind === 'cold' && r.works('保温', 20))
    v.temp = Math.min(36.3, b.temp + Math.min(3, r.age('保温') / 60))
  if (r.works('解熱鎮痛薬', 30, 300) && kind !== 'heat') {
    if (v.temp > 37.5) v.temp = Math.max(37.3, v.temp - (r.age('解熱鎮痛薬') < 60 ? 0.4 : 0.8))
    if (c.effects.includes('解熱鎮痛薬')) t.push('痛みやつらさは少し和らいだとのことです')
  }
  if (r.works('鎮痙薬', 20, 90) && /尿管結石/.test(c.dx)) t.push('間欠的な痛みが少し和らぎました')
  if (r.works('消化管治療薬', 45, 240) && /胃炎|胃食道逆流/.test(c.dx))
    t.push('心窩部の不快感はやや軽快しました')
  if (r.works('抗けいれん薬', 5, 30) && /てんかん|けいれん/.test(c.dx)) {
    v.gcs = Math.max(3, v.gcs - 2)
    v.rr = Math.max(7, v.rr - 3)
    t.push('けいれんは認めません。傾眠があるため呼吸と意識を再評価')
  }
  if (r.works('制吐薬', 15, 180) && c.effects.includes('制吐薬')) t.push('吐き気が軽くなりました')
  if (r.works('抗アレルギー薬', 30, 240) && c.effects.includes('抗アレルギー薬'))
    t.push('かゆみが軽くなりました')
  if (c.dx === '腎後性急性腎障害' && r.works('導尿', 60, 360)) {
    t.push('初回の排尿後も尿量が多く、直近1時間は約350 mLです')
    if (r.works('導尿', 120) && volume < 500) {
      v.sbp -= 18
      v.hr += 12
      t.push('口渇と立ちくらみを訴えています。尿量・出納の確認をお願いします')
    }
  }
  if (r.works('導尿', 5) && /尿閉|腎後性急性腎障害|尿道カテーテル閉塞/.test(c.dx))
    t.push('排尿があり、下腹部の張りが軽くなりました')
  if (r.works('安静', 30) && c.dx === '血圧上昇') {
    v.sbp -= 14
    v.dbp -= 5
  }
  if (r.works('安静', 30) && c.dx === '過換気症候群') {
    v.rr = 18
    v.hr = 84
  }
  if (r.works('止血', 5) && /鼻出血|切創|穿刺部止血/.test(c.dx)) t.push('外からの出血は止まっています')
  if (r.works('固定', 10) && c.effects.includes('固定')) t.push('固定後、動かした際の痛みが減りました')
  if (p.course < 0 && kind === 'infection') {
    v.temp = Math.max(Math.min(v.temp, 37), v.temp - 0.4)
    v.hr -= Math.min(8, Math.max(v.hr - 80, 0))
  }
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
export function sampleLabs(p: Patient, now: number, tasks: Task[], keys: string[], volume: number) {
  const r = response(p, now, tasks, volume),
    k = Math.max(0, p.course)
  const out: Record<string, number> = {}
  const shock = ['hemorrhage', 'infection', 'obstruction', 'volume', 'ischemia'].includes(r.pattern)
  for (const key of keys) {
    let n = p.c.labs[key]
    if (!Number.isFinite(n)) continue
    if (key === '血糖' && r.glucose) n = r.rebound ? 48 : r.age('糖補正') < 15 ? 86 : 105
    if (key === 'K' && n > 5) {
      if (r.binder) n -= 0.35
      if (r.dialyticRemoval) n -= Math.min(1.6, r.soluteTime * 0.015) * (1 - r.redistribution)
      else if (r.pattern === 'potassium') n += k * 0.12
      n = Math.max(3.9, n)
    }
    if (p.c.dx === '腎後性急性腎障害') {
      const hoursSinceDrain = r.works('導尿', 30) ? Math.min(6, (r.age('導尿') - 30) / 60) : 0
      if (key === 'K') n += k * 0.12 - hoursSinceDrain * 0.22
      if (key === 'Cr') n += k * 0.18 - hoursSinceDrain * 0.17
      if (key === 'BUN') n += k * 3 - hoursSinceDrain * 2
    }
    if (key === '乳酸' && shock) n = Math.max(0.6, n + k * 0.7 - (r.replaced ? 0.35 : 0))
    if (key === 'Hb' && r.pattern === 'hemorrhage')
      n = Math.max(3, n - k * 0.55 - Math.min(0.8, volume / 1400))
    if (key === 'Cr' && r.minutes >= 60 && (shock || r.deficit) && n < 7)
      n = Math.max(0.45, n + 0.12 * k - (r.replaced && r.minutes > 180 ? 0.18 : 0))
    if (key === 'Mg' && n > 4 && r.dialyticRemoval) n -= Math.min(n - 2.5, r.soluteTime * 0.03)
    if (key === 'K' && r.replaceK) n += 0.25
    if (key === 'BUN' && r.dialyticRemoval) n = n * (1 - Math.min(0.35, r.soluteTime / 500))
    if (key === 'トロポニン' && /心筋梗塞/.test(p.c.dx)) n += Math.min(520, r.minutes * 1.8)
    if (key === '血糖' && n > 200 && r.pattern === 'hyperglycemia' && r.replaced)
      n = Math.max(120, n - Math.min(45, volume / 20))
    out[key] = +n.toFixed(2)
  }
  return out
}
