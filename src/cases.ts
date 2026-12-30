import { chemistry } from './chemistry'
import { complex, existingProblems } from './complex'
import { visitsRenal, renalVisits } from './visitsRenal'
import { visitsTorso } from './visitsTorso'
import { visitsGeneral } from './visitsGeneral'
import { extraReports } from './extraReports'
import { newNeuro } from './newNeuro'
import { newTrunk } from './newTrunk'
import { newSystemic } from './newSystemic'
import { newRenal, kidneyTopics } from './newRenal'
import { thorax } from './casesThorax'
import type { CaseData } from './model'
import type { Frame } from './casesTypes'
import { supplementalReports } from './casesImaging'
import { labBaseline } from './casesLabs'
import { general } from './casesGeneral'
import { renal } from './casesRenal'
import { surgery } from './casesSurgery'
import { emergency } from './casesEmergency'
import { metabolicCases, renalExtension } from './casesMetabolic'
import { digest } from './casesDigest'
import { layersFor, present } from './presentations'
import { walkin } from './casesWalkin'
export { caseReport } from './casesImaging'
export { labRanges, labUnits } from './casesLabs'

const frames: Frame[] = [
  ...general,
  ...renal,
  ...surgery,
  ...emergency,
  ...walkin,
  ...metabolicCases,
  ...thorax,
  ...digest,
  ...newRenal,
  ...newNeuro,
  ...newTrunk,
  ...newSystemic,
  ...visitsRenal,
  ...visitsTorso,
  ...visitsGeneral,
  ...complex,
]
const backgrounds = [
  '同居家族が車で迎えに来られる。日常生活は自立している。',
  '独居。近くに住む親族に連絡するには本人の同意が必要。',
  '同居人は夜勤中。明朝まで送迎の手配がつかない。',
  '自宅は遠方。最終バスがなく、帰宅手段を心配している。',
  '家族が付き添っている。帰宅後に気を付ける点を一緒に聞きたい。',
  '近くに頼れる人がいない。仕事を休む場合の連絡を気にしている。',
]
const support65 = [
  '夫婦二人暮らし。配偶者は車を運転できない。近居の子どもに電話で相談できる。',
  '独居。薬は訪問看護師が整理しており、次の訪問は明後日。',
  '同居の家族が食事を用意している。通院は普段タクシーを利用。',
]
const concerns = [
  '結果がいつ分かるのかを気にしている。',
  '家族にも説明を聞いてほしい。',
  '説明を紙に残してほしい。',
  '一番不安なのは、帰宅後に同じ症状が出た場合の対応。',
  '仕事や家庭の予定があり、入院の見通しを知りたい。',
]
const allergyHistory = [
  '本人の申告では既知の薬剤アレルギーなし。',
  '過去に内服後の発疹あり。薬剤名は不明。',
  '花粉症あり。薬剤への反応は記憶にない。',
]
const neutralExam: Record<string, string> = {
  CVA叩打痛: '左右とも明らかな叩打痛なし。',
  Murphy徴候: '明らかな吸気停止なし。',
  神経診察: '四肢の運動に明らかな左右差なし。',
  咽頭診察: '口腔内に明らかな腫脹なし。',
  四肢診察: '明らかな変形や皮膚色の左右差なし。',
  両上肢血圧: '明らかな収縮期血圧の左右差なし。',
  心肺診察: '呼吸音に明らかな左右差なし。',
  腹部診察: '腹部は平坦・軟。強い局所の圧痛なし。',
  皮膚診察: '体幹に広範な皮疹なし。',
  項部硬直: '項部硬直なし。',
  頸部リンパ節: '著明な腫大なし。',
}
const normalResults: Record<string, string> = {
  CT: 'この症例のCT所見は未収載。陰性所見とは区別してください。',
  MRI: 'この症例のMRI所見は未収載。陰性所見とは区別してください。',
  X線: 'この症例のX線所見は未収載。陰性所見とは区別してください。',
  エコー: 'この症例のエコー所見は未収載。陰性所見とは区別してください。',
  尿検査: '尿蛋白・尿糖・潜血・白血球反応いずれも陰性。',
  迅速検査: 'インフルエンザA・B、新型コロナ抗原陰性。',
  培養: '速報なし。最終報告は後日。結果の追跡が必要。',
}
// Reproducible variations stay inside each presentation's clinical envelope.
// The game clock and other patients never consume this generator's stream.
function assemble(frame: Frame, seed: number): CaseData {
  const [base, sex, route, severity, weight, season] = frame.profile
  let state = seed >>> 0
  const draw = (n: number) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor((state * n) / 4294967296)
  }
  const jitter = (span: number) => (seed ? draw(span * 2 + 1) - span : 0)
  const pick = (xs: string[]) => xs[seed ? draw(xs.length) : 0]
  const age = Math.max(18, Math.min(98, base + jitter(5)))
  const [sbp, dbp, baseHr, rr, spo2, temp, gcs = 15] = frame.v
  const hr = baseHr + jitter(3)
  const impaired = gcs < 14
  const social = frame.social ?? pick(age >= 65 ? support65 : backgrounds)
  const communication = impaired
    ? '本人からの情報は限られる。同行者・家族からの補足を含む。'
    : severity <= 2
      ? '症状がつらく、短い問いに答えるのがやっと。'
      : age >= 65
        ? pick([
            '普段の会話は自立している。',
            'やや難聴。正面からゆっくり話すと聞き取れる。',
            '普段は眼鏡で薬の説明書を読んでいる。',
          ])
        : '日常の会話に支障はない。'
  const meds = frame.meds?.slice() ?? []
  const allergy =
    frame.allergy ?? (impaired ? '本人からは確認困難。家族への照会が必要。' : pick(allergyHistory))
  const history = frame.history ?? '院内で参照できる特記事項なし。'
  const labs: Record<string, number> = {
    ...labBaseline,
    Hb: sex === '女' ? 12.8 : 14.2,
    Cr: sex === '女' ? 0.68 : 0.85,
    ...frame.labs,
  }
  if (seed) {
    labs.WBC = Math.max(100, labs.WBC + jitter(3) * 100)
    labs.Hb = Number((labs.Hb + jitter(2) / 10).toFixed(1))
    labs.Plt = Math.max(0.1, Number((labs.Plt + jitter(5) / 10).toFixed(1)))
    // Disease-specific deviations are fixed. Only vary incidental normal labs.
    for (const [key, span] of Object.entries({
      MCV: 4,
      Na: 2,
      Cl: 2,
      BUN: 3,
      血糖: 8,
      AST: 5,
      ALT: 4,
      LDH: 15,
      ALP: 10,
      CK: 17,
      リパーゼ: 5,
    })) {
      if (!(key in (frame.labs ?? {}))) labs[key] += jitter(span)
    }
    if (!frame.labs?.K) labs.K = Number((labs.K + jitter(2) / 10).toFixed(1))
  }
  const rhythm = hr > 100 ? '洞性頻脈' : hr < 60 ? '洞性徐脈' : '洞調律'
  const results = {
    ...normalResults,
    ...supplementalReports(frame.dx),
    心電図: rhythm + '。明らかな急性ST変化なし。',
    ...extraReports[frame.dx],
    ...frame.result,
  }
  const ask = {
    '発症・経過': frame.course,
    随伴症状: frame.symptoms,
    既往歴: history,
    持参薬: meds.length
      ? meds.join('、')
      : impaired
        ? '内服状況を確認できていない。'
        : '申告された定期薬なし。',
    アレルギー: allergy,
    '生活・支援': social,
    意思疎通: communication,
    本人の希望: impaired ? '現時点では本人への確認が難しい。' : pick(concerns),
    ...frame.ask,
  }
  const exam: Record<string, string> = { 基本診察: frame.exam, ...neutralExam, ...frame.detail }
  // Offer the same focused examinations for similar chief complaints.
  if (/腹|嘔吐|腰|みぞおち|悪寒/.test(frame.chief)) exam.McBurney点 ??= '同部位に限局する圧痛なし。'
  if (/めまい|ぐるぐる/.test(frame.chief)) {
    exam.眼振 ??= '安静正面視で自発眼振なし。'
    exam.頭位変換 ??= '体位の保持が困難で評価できない。'
  }
  if (/維持透析|維持血液透析|シャント/.test(history)) exam.シャント診察 ??= 'シャントの情報なし。'
  if (frame.dx === '糖尿病性ケトアシドーシス')
    Object.assign(results, { 血中ケトン体: 'βヒドロキシ酪酸 7.8 mmol/L。' })
  if (frame.dx === '急性腎障害') Object.assign(results, { 尿電解質: '尿Na 12 mEq/L、尿Cr 108 mg/dL。' })
  if (frame.dx === '低ナトリウム血症')
    Object.assign(results, { 血清浸透圧: '251 mOsm/kg。', 尿電解質: '尿Na 49 mEq/L、尿浸透圧 392 mOsm/kg。' })
  const story = frame.dx === '急性腎盂腎炎' && seed ? '発熱と右側腹部の痛みで救急要請。' : frame.story
  return {
    dx: frame.dx,
    problems: frame.problems ?? existingProblems[frame.dx],
    consult: frame.consult,
    region: frame.region,
    chief: frame.chief,
    age,
    sex,
    route,
    severity,
    weight,
    season,
    story,
    history,
    dryWeight: frame.dryWeight,
    ...(frame.kg ? { kg: frame.kg } : {}),
    ask,
    exam,
    vitals: {
      sbp: sbp + jitter(4),
      dbp: dbp + jitter(3),
      hr,
      rr,
      spo2,
      temp: Number((temp + jitter(1) / 10).toFixed(1)),
      gcs,
    },
    labs,
    results,
    effects: frame.effects.slice(),
    decline: frame.time,
    review: frame.review,
    social,
    meds,
    allergy,
    past: frame.past ? { ...frame.past } : undefined,
  }
}
export function makeCase(caseIndex: number, seed: number, presentation?: number): CaseData {
  const frame = frames[caseIndex]
  if (!frame) throw new RangeError('未登録の症例番号 ' + caseIndex)
  const c = assemble(frame, seed)
  c.number = caseIndex + 1
  const chosen =
    presentation ?? (seed % 10 < 5 ? 0 : Math.floor(seed / 10) % layersFor(cases[caseIndex]).length)
  return present(chemistry(c, seed, frame.labs), chosen, cases[caseIndex])
}
export const cases: CaseData[] = frames.map((f, i) =>
  chemistry({ ...assemble(f, 0), number: i + 1 }, 0, f.labs),
)

// 腎臓モードでは腎後性・代謝性の鑑別、腎機能低下を伴う低血糖も経験できる。
const renalDiagnoses = new Set([
  ...renal.map((frame) => frame.dx),
  ...renalVisits,
  ...complex.filter((f) => f.consult?.includes('腎臓内科')).map((f) => f.dx),
  'リチウム中毒疑い',
  '長時間臥床による圧迫性筋障害',
  '急性腎盂腎炎',
])
export function renalCase(c: CaseData): boolean {
  return renalDiagnoses.has(c.dx) || renalExtension.has(c.dx) || kidneyTopics.has(c.dx)
}

// 本施設での担当候補。連絡先の一致と、実際に介入が行われたことは別に扱う。
const departments: Record<string, string[]> = {
  外科当直: [
    '急性虫垂炎',
    '急性胆嚢炎',
    '急性胆管炎',
    '小腸閉塞',
    '大腸憩室炎',
    '手指切創',
    '肋骨骨折',
    '軽症熱傷',
    '蜂窩織炎',
    '自然気胸',
    '透析シャント閉塞',
  ],
  整形外科: ['足関節捻挫', '橈骨遠位端骨折', '大腿骨頸部骨折', '手指切創', '急性腰痛症', '肋骨骨折'],
  循環器内科: [
    '急性心筋梗塞',
    '急性心不全',
    '急性大動脈解離',
    '発作性心房細動',
    '肺血栓塞栓症',
    '高カリウム血症',
    '維持透析患者の溢水',
    '血圧上昇',
  ],
  消化器内科: [
    '胃食道逆流症',
    '急性胃腸炎',
    '便秘症',
    '急性胆嚢炎',
    '急性胆管炎',
    '急性膵炎',
    '小腸閉塞',
    '上部消化管出血',
    '大腸憩室炎',
  ],
  呼吸器内科: ['肺血栓塞栓症', '自然気胸', '気管支喘息発作', '市中肺炎', 'インフルエンザ'],
  脳神経内科: ['脳梗塞', '小脳梗塞', 'てんかん発作', '片頭痛', '良性発作性頭位めまい症'],
  脳神経外科: ['急性硬膜下血腫', 'くも膜下出血', '脳梗塞', '小脳梗塞'],
  腎臓内科: [
    '高カリウム血症',
    '維持透析患者の溢水',
    '急性腎障害',
    '低ナトリウム血症',
    '透析シャント閉塞',
    '横紋筋融解症',
    '急性腎盂腎炎',
    '急性心不全',
  ],
  糖尿病内科: ['糖尿病性ケトアシドーシス', '低血糖症'],
  耳鼻咽喉科: [
    '外耳炎',
    '耳垢栓塞',
    'アフタ性口内炎',
    '鼻出血',
    '良性発作性頭位めまい症',
    '急性喉頭蓋炎',
    '急性咽頭炎',
    '季節性アレルギー性鼻炎',
  ],
  泌尿器科: [
    '肉眼的血尿',
    '尿道カテーテル周囲の尿漏れ',
    '急性腎盂腎炎',
    '急性膀胱炎',
    '急性尿閉',
    '尿管結石',
    '閉塞性腎盂腎炎',
  ],
  眼科: ['結膜下出血', '麦粒腫', '季節性アレルギー性鼻炎'],
  皮膚科: ['接触皮膚炎', '帯状疱疹', '爪囲炎', '日光皮膚炎', '急性蕁麻疹', '虫刺症', '蜂窩織炎', '軽症熱傷'],
  集中治療部: [
    '閉塞性腎盂腎炎',
    '急性胆管炎',
    '上部消化管出血',
    '糖尿病性ケトアシドーシス',
    '急性心不全',
    '維持透析患者の溢水',
    '肺血栓塞栓症',
    '気管支喘息発作',
    '急性喉頭蓋炎',
    '高カリウム血症',
    '低ナトリウム血症',
  ],
  三次救急へ転送相談: [
    '急性大動脈解離',
    '脳梗塞',
    '小脳梗塞',
    'くも膜下出血',
    '急性硬膜下血腫',
    '肺血栓塞栓症',
  ],
}
export function consultMatches(c: CaseData, specialty: string): boolean {
  if (c.consult?.includes(specialty)) return true
  return Object.hasOwn(departments, specialty) && departments[specialty].includes(c.dx)
}
