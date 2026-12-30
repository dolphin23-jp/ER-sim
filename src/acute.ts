import type { CaseData, Task } from './model'
import { rise } from './physiology'

// Time includes mobilization and the bedside/department team's work, in minutes.
export const urgentCare: Record<string, number> = {
  緊急胸腔減圧: 2,
  '専門科連携・DKAのK補充管理': 5,
  胸腔ドレナージ: 12,
  緊急尿路減圧: 30,
  胆道ドレナージ: 35,
  感染巣ドレナージ: 35,
  緊急外科的感染源制御: 45,
  緊急内視鏡止血: 30,
  '専門科連携・レボフロキサシン静注': 5,
  '専門科連携・髄膜炎初期抗菌薬': 5,
  '専門科連携・テトラサイクリン系静注': 5,
}
export function sourceFor(c: CaseData) {
  const d = c.dx
  if (/閉塞性腎盂/.test(d)) return '緊急尿路減圧'
  if (/胆管炎|胆嚢炎|胆汁漏/.test(d)) return '胆道ドレナージ'
  if (/膿胸/.test(d)) return '胸腔ドレナージ'
  if (/穿孔|壊死性|人工血管感染|食道破裂|虫垂炎|非閉塞性腸間膜/.test(d)) return '緊急外科的感染源制御'
  if (/膿瘍|関節炎|腱鞘炎|人工膝関節/.test(d)) return '感染巣ドレナージ'
  return ''
}
const oralAntibiotic = (t: Task) =>
  t.detail?.includes('経口') ||
  ['amoxicillin', 'azithromycin', 'levofloxacin', 'cephalexin'].includes(t.drugId ?? '')

// Coverage groups are deliberately restricted to fictional scenarios.
// A match is not a recommendation or a real susceptibility report.
function spectrum(c: CaseData, t: Task) {
  const d = c.dx
  if (!c.effects.includes('抗菌薬')) return 0
  if (t.name === '専門科連携・レボフロキサシン静注')
    return /レジオネラ|マイコプラズマ|市中肺炎/.test(d) ? 1 : 0
  if (t.name === '専門科連携・髄膜炎初期抗菌薬') return /細菌性髄膜炎/.test(d) ? 1 : 0
  if (t.name === '専門科連携・テトラサイクリン系静注') return /日本紅斑熱/.test(d) ? 1 : 0
  if (t.name !== '抗菌薬' || !t.drugId) return 0
  const id = t.drugId
  const has = (ids: string) => ids.split(' ').includes(id)
  if (oralAntibiotic(t) && (c.severity <= 2 || c.vitals.gcs < 14)) return 0
  if (/レジオネラ|マイコプラズマ/.test(d)) return +has('azithromycin levofloxacin minocycline')
  if (/百日咳/.test(d)) return +has('azithromycin')
  if (/日本紅斑熱/.test(d)) return +has('minocycline')
  if (/髄膜炎/.test(d)) return has('ceftriaxone meropenem') ? 0.65 : 0
  if (/無顆粒球|好中球減少|白血病|フェルティ|骨髄抑制/.test(d)) return +has('cefepime meropenem pipera')
  if (/淋菌|尿道炎/.test(d)) return +has('ceftriaxone')
  if (/尿路|腎盂|前立腺|膀胱|精巣上体/.test(d))
    return +has('ceftriaxone pipera levofloxacin cefepime meropenem')
  if (/肺炎|肺臓炎|胸水|気管支/.test(d))
    return +has('ceftriaxone pipera levofloxacin cefepime meropenem sulbactam amoxicillin')
  if (/胆管炎|胆嚢炎|細菌性腹膜炎/.test(d)) return +has('ceftriaxone pipera meropenem cefmetazole sulbactam')
  if (/硬膜外膿瘍/.test(d)) return has('vancomycin cefazolin cefepime') ? 0.65 : 0
  if (/膿胸/.test(d)) return has('pipera meropenem sulbactam') ? 1 : has('ceftriaxone') ? 0.55 : 0
  if (/膿瘍|穿孔|虫垂|腹膜|食道破裂|胆汁漏|壊死|咬傷|腸間膜|レミエール|褥瘡/.test(d))
    return +has('pipera meropenem cefmetazole sulbactam')
  if (/心内膜|ポート|カテーテル|人工|関節|骨髄炎|脊椎|透析/.test(d))
    return has('vancomycin cefazolin cefepime') ? 0.65 : 0
  if (/皮膚|蜂窩|創|丹毒|せつ|膿痂/.test(d))
    return +has('cefazolin ceftriaxone sulbactam pipera meropenem cephalexin clindamycin')
  return +has('ceftriaxone pipera meropenem sulbactam ampicillin amoxicillin')
}

// Relative persistence of antibiotic exposure for adult teaching scenarios.
// Only used to shape a delayed patient response, not for dosing or susceptibility.
const persistence: Record<string, number> = {
  ceftriaxone: 1140,
  levofloxacin: 980,
  azithromycin: 1440,
  minocycline: 660,
  vancomycin: 660,
  cefazolin: 510,
  cefepime: 580,
  meropenem: 420,
  cefmetazole: 525,
  pipera: 390,
  sulbactam: 375,
  ampicillin: 300,
  amoxicillin: 330,
  cephalexin: 300,
  clindamycin: 370,
}
function antibacterial(c: CaseData, done: Task[], now: number) {
  let exposure = 0,
    response = 0
  for (const t of done) {
    const potency = spectrum(c, t)
    if (!potency) continue
    const id =
      t.drugId ??
      (t.name.includes('レボフロキサシン')
        ? 'levofloxacin'
        : t.name.includes('テトラサイクリン')
          ? 'minocycline'
          : 'ceftriaxone')
    const renal = !['ceftriaxone', 'azithromycin', 'clindamycin', 'minocycline'].includes(id)
    const lag = oralAntibiotic(t) ? 45 : 15
    const age = (now - t.end!) / 60
    const sustained = (persistence[id] ?? 420) * (1 + (renal ? 0.45 * rise(c.labs.Cr, 1.3, 4) : 0))
    // Retain the response to previous active therapy during re-dosing or a
    // switch. Non-covering agents cannot replace, cancel, or boost that response.
    const remaining = 1 - rise(age, sustained, sustained + 240)
    exposure = Math.max(exposure, potency * rise(age, 0, lag) * remaining)
    const onset = rise(age, lag + 10, lag + 285)
    const residual = 1 - rise(age, sustained + 60, sustained + 420)
    const activity = potency * onset * residual
    response = Math.max(response, activity)
  }
  return { exposure, response }
}
export function acuteCare(c: CaseData, now: number, done: Task[]) {
  const since = (name: string) => {
    const matches = done.filter((x) => x.name === name)
    const t = name === '緊急胸腔減圧' ? matches.at(-1) : matches[0]
    return t ? (now - t.end!) / 60 : -1
  }
  const source = c.effects.includes('抗菌薬') ? sourceFor(c) : ''
  const drained = source ? since(source) : -1
  const sourceEffect = drained < 0 ? 0 : rise(drained, 0, 80)
  const { exposure, response } = antibacterial(c, done, now)
  const antibiotic = response * (source ? 0.3 + sourceEffect * 0.7 : 1)
  const covered = exposure >= 0.5 || response >= 0.4
  const pleural = /気胸/.test(c.dx)
  const tube = pleural ? since('胸腔ドレナージ') : -1
  const release = /緊張性気胸/.test(c.dx) ? since('緊急胸腔減圧') : -1
  const relief = Math.max(rise(tube, 0, 8), rise(release, 0, 3) * (1 - rise(release, 15, 40)))
  const scoped = /上部消化管出血|消化管出血を伴う|胃潰瘍出血|食道静脈瘤破裂/.test(c.dx)
    ? since('緊急内視鏡止血')
    : -1
  return { source, drained, sourceEffect, exposure, covered, antibiotic, tube, release, relief, scoped }
}
