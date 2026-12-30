import { alternative, variantKey } from './geriatric'
import type { CaseData } from './model'

/** A new story layer changes the information that can be obtained, drug
 * reconciliation, trajectory, or discharge logistics, not just age jitter. */
type Layer = { name: string; eligible: (c: CaseData) => boolean; apply: (c: CaseData) => void }
const responsive = (c: CaseData) => c.vitals.gcs === 15 && c.severity >= 3
const without = (c: CaseData, re: RegExp) =>
  !re.test(c.story + c.history + c.social + c.ask['発症・経過'] + c.ask['随伴症状'] + c.meds.join(''))
const options: Layer[] = [
  { name: '標準経過', eligible: () => true, apply: () => {} },
  {
    name: 'いったん軽快した後の再燃',
    eligible: (c) => /アナフィラキシー/.test(c.dx),
    apply(c) {
      c.recurrence = true
      c.review +=
        ' 初期治療に反応しても経過観察中に症状が再燃する設定。症状とバイタルを再評価した時刻を振り返る。'
    },
  },
  {
    name: '薬の情報が遅れて判明',
    eligible: (c) => c.meds.length > 0 && without(c, /不明|薬局|入所/),
    apply(c) {
      const meds = c.ask.持参薬
      c.ask.持参薬 = '薬剤名を思い出せない。薬局への照会記録がある。'
      c.ask['薬局への照会'] = meds + '。調剤歴と実際の服用状況を照合する必要あり。'
      c.review += ' 薬剤名が分からない時点の指示と、薬局照会後の変更を比較する。'
    },
  },
  {
    name: '帰宅支援が必要',
    eligible: (c) =>
      responsive(c) && without(c, /施設|訪問|介護|独居|夫|妻|家族|同居|転倒|入所|職場|送迎|付き添/),
    apply(c) {
      c.social = '今夜は自宅に一人。玄関まで急な階段があり、家族の迎えは翌朝になる。'
      c.ask['生活・支援'] = c.social
      c.ask.本人の希望 = '費用を心配して帰宅を希望しているが、移動手段が決まらない。'
      c.ask['家族への連絡'] = '本人の同意あり。親族は電話での説明を希望。'
      c.review += ' 深夜に実現可能な帰宅手段と見守りを検討する。'
    },
  },
  {
    name: '非処方薬の追加使用',
    eligible: (c) =>
      responsive(c) &&
      c.vitals.temp >= 37.8 &&
      c.age < 80 &&
      without(c, /内服|服用|アセトアミノフェン|市販|解熱|風邪薬|肝硬変|過量|薬疹/) &&
      /なし/.test(c.allergy),
    apply(c) {
      c.meds.push('アセトアミノフェン含有の市販薬')
      c.ask.持参薬 = c.meds.join('、')
      c.ask['最終服薬時刻'] = '来院の1時間前に市販薬を使った。外箱を持参しており同一成分の重複に注意。'
      c.vitals.temp = +(c.vitals.temp - 0.4).toFixed(1)
      c.review += ' 来院前の解熱薬の重複、薬効下の体温を確認。'
    },
  },
  {
    name: '経口摂取不良を合併',
    eligible: (c) =>
      responsive(c) &&
      c.effects.includes('輸液') &&
      c.labs.Cr < 1.3 &&
      without(c, /透析|浮腫|心不全|過剰|制限|十分|摂れている|溢水|多飲|体重増加|飲めている|輸液/),
    apply(c) {
      c.ask['食事・飲水量'] = '半日以上ほとんど飲めず、排尿は普段より少ない。'
      c.exam.口腔内 = '舌と口腔粘膜が乾燥。'
      c.vitals.sbp -= 6
      c.vitals.dbp -= 3
      c.vitals.hr += 7
      c.labs.BUN += 9
      c.labs.Cr = +(c.labs.Cr + 0.21).toFixed(2)
      c.decline = Math.round((c.decline ?? 120) * 0.8)
      c.review += ' 経口摂取の可否と腎機能の変化にも注目する。'
    },
  },
  {
    name: '進行が速い経過',
    eligible: (c) => !!c.decline && c.severity <= 3 && c.vitals.sbp > 82 && c.vitals.hr >= 75,
    apply(c) {
      c.decline = Math.max(6, Math.round(c.decline! * 0.68))
      c.ask['直近の変化'] = '直近30分で急に症状が強くなったという情報がある。'
      c.vitals.hr += 6
      c.vitals.rr += 2
      if (c.vitals.sbp < 120) {
        c.vitals.sbp -= 6
        c.vitals.dbp -= 3
      }
      if (c.labs.乳酸 > 2) c.labs.乳酸 = +(c.labs.乳酸 + 0.6).toFixed(1)
      c.review += ' 急な増悪を聴取した時刻と再評価・担当移管までの時間を確認。'
    },
  },
  {
    name: '申告された過敏歴',
    eligible: (c) =>
      responsive(c) &&
      c.effects.includes('抗菌薬') &&
      without(c, /アモキシシリン|ペニシリン|アナフィラキシー|薬疹|アレルギー/) &&
      /既知の薬剤アレルギーなし|薬剤での発疹歴なし/.test(c.allergy),
    apply(c) {
      c.allergy = 'ペニシリン系内服時に全身の蕁麻疹を生じたことがある。'
      c.ask.アレルギー = c.allergy
      c.ask['過敏歴の詳細'] = '以前の処方記録にはアモキシシリン。呼吸苦の有無は不明。'
      c.review += ' 過敏歴の詳細と投与前の照合を確認。'
    },
  },
  {
    name: '家族による平時の情報',
    eligible: (c) => c.age >= 65 && !/施設|入所|家族と疎遠|家族なし|身寄りなし/.test(c.social),
    apply(c) {
      c.ask['家族からの補足'] = '親族から電話あり。普段は自分の予定や通院日を正確に答えられる。'
      c.ask['かかりつけ'] = '過去の外来記録の照会は平日の日中に可能。'
      c.review += ' 家族から得た平時の情報と今回の変化を比較する。'
    },
  },
  {
    name: '単独での説明に配慮',
    eligible: (c) => responsive(c) && c.age < 65 && without(c, /会話|通訳|聴覚|難聴|家族|通院同伴/),
    apply(c) {
      c.ask.意思疎通 = '難聴があり、静かな場所での筆談を希望している。'
      c.ask.本人の希望 = '治療の予定と再受診の目安を文字でも残してほしい。'
      c.review += ' 意思疎通の希望に沿った説明と理解の確認を振り返る。'
    },
  },
]
export const layersFor = (c: CaseData) => {
  const list = options.filter((v) => v.eligible(c))
  if (variantKey(c)) list.push({ ...alternative(c), eligible: () => true })
  return list
}
export function present(c: CaseData, index: number, base: CaseData) {
  const layer = layersFor(base)[index] ?? options[0]
  layer.apply(c)
  c.labs.AG = +(c.labs.Na - c.labs.Cl - c.labs['HCO₃⁻']).toFixed(2)
  c.presentation = layer.name
  return c
}
