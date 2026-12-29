import { ExternalLink, CircleAlert } from 'lucide-react'
import { inserts } from './drugSources'
import { drugUrl, drugName, type Regimen, regimens } from './drugs'
import { Field, stamp, type ChartView, type Patch, type Values } from './chartUi'
import type { Patient, Task } from './model'

export const medicines = [...new Set(regimens.map((d) => d.group))]
export const oral = regimens.filter((d) => d.route.startsWith('経口'))
export const categoryChoices = (group: string) => regimens.filter((d) => d.group === group)
export const prnChoices = (symptom: string) => {
  switch (symptom) {
    case '発熱時':
      return categoryChoices('解熱鎮痛薬').filter(
        (d) => d.indication.includes('解熱') || d.indication.includes('発熱'),
      )
    case '疼痛時':
      return regimens.filter((d) => d.id === 'acetaminophen' && d.indication === '各種疾患の鎮痛')
    case '嘔気時':
      return categoryChoices('制吐薬')
    default:
      return []
  }
}
const kidneyReview = new Set([
  'loxoprofen',
  'cefazolin',
  'ceftriaxone',
  'cefmetazole',
  'cefepime',
  'sulbactam',
  'meropenem',
  'pipera',
  'amoxicillin',
  'levofloxacin',
  'metoclopramide',
  'olopatadine',
  'famotidine',
  'furosemide',
  'potassium',
])
const deliberate = new Set([
  'epinephrine',
  'norepinephrine',
  'dopamine',
  'prednisolone',
  'glucose',
  'diazepam',
  'aspirin',
])
export function latestLab(tasks: Task[], name: string) {
  return tasks
    .filter((t) => t.state === '完了' && t.values?.[name] != null)
    .sort((a, b) => (b.sample ?? b.at) - (a.sample ?? a.at))[0]
}
type Context = { patient: Patient; tasks: Task[] }

// Match only the words in the history obtained by the player. The case's
// hidden medication list also contains drugs still awaiting pharmacy follow-up.
const ingredients: Record<string, RegExp> = {
  acetaminophen: /アセトアミノフェン|カロナール|アセリオ/,
  loxoprofen: /ロキソプロフェン|ロキソニン/,
  aspirin: /アスピリン/,
  furosemide: /フロセミド|ラシックス/,
  metoclopramide: /メトクロプラミド|プリンペラン/,
  butylscopolamine: /ブチルスコポラミン|ブスコパン/,
  salbutamol: /サルブタモール|サルタノール/,
  fexofenadine: /フェキソフェナジン|アレグラ/,
  olopatadine: /オロパタジン|アレロック/,
  diphenhydramine: /ジフェンヒドラミン/,
  famotidine: /ファモチジン|ガスター/,
  esomeprazole: /エソメプラゾール|ネキシウム/,
  prednisolone: /プレドニゾロン|プレドニン/,
  methylprednisolone: /メチルプレドニゾロン|メドロール/,
  hydrocortisone: /ヒドロコルチゾン/,
  amoxicillin: /アモキシシリン|サワシリン/,
  pipera: /ピペラシリン|タゾバクタム|ゾシン/,
  sulbactam: /アンピシリン|スルバクタム|ユナシン/,
  epinephrine: /アドレナリン|エピペン/,
  dopamine: /ドパミン/,
  glucose: /ブドウ糖/,
}
const families: [string, RegExp, string[]][] = [
  [
    'ペニシリン系',
    /ペニシリン|アモキシシリン|ピペラシリン|アンピシリン/,
    ['amoxicillin', 'pipera', 'sulbactam'],
  ],
  [
    'セフェム系',
    /セフェム|セファロスポリン|セフトリアキソン|セファゾリン|セフメタゾール|セフェピム/,
    ['ceftriaxone', 'cefazolin', 'cefmetazole', 'cefepime'],
  ],
  ['NSAIDs', /NSAIDs?|非ステロイド性|ロキソプロフェン|イブプロフェン|アスピリン/i, ['loxoprofen', 'aspirin']],
  ['キノロン系', /キノロン|レボフロキサシン/, ['levofloxacin']],
  ['マクロライド系', /マクロライド|アジスロマイシン/, ['azithromycin']],
  ['カルバペネム系', /カルバペネム|メロペネム/, ['meropenem']],
]
function matchIngredient(d: Regimen, text: string) {
  // The longer generic names refer to different active ingredients.
  if (d.id === 'prednisolone') text = text.replaceAll('メチルプレドニゾロン', '')
  if (d.id === 'epinephrine') text = text.replaceAll('ノルアドレナリン', '')
  const names = ingredients[d.id]
  return names ? names.test(text) : text.includes(d.label.replace(/(錠|注|散)$/, ''))
}

function reviewConcerns({ patient: p, tasks }: Context, d: Regimen) {
  const info = p.known
  const issues: string[] = []
  const gcs = p.readings[0]?.v.gcs
  if (d.route.startsWith('経口') && gcs != null && gcs < 15) {
    issues.push(
      '直近の意識評価はGCS ' + gcs + '。誤嚥の危険があるため、嚥下と経口投与の可否を再評価してください。',
    )
  }
  const allergy = info.アレルギー?.text
  if (!allergy) issues.push('薬剤アレルギー未確認')
  const history = [allergy, info.過敏歴の詳細?.text].filter(Boolean).join(' ')
  const family = families.find(([, pattern, ids]) => ids.includes(d.id) && pattern.test(history))
  if (matchIngredient(d, history))
    issues.push(d.label + 'と同成分の過敏歴を確認し、代替薬を検討してください。')
  else if (family)
    issues.push(family[0] + 'の過敏歴があります。原因薬と症状を照合し、代替薬を検討してください。')
  else if (allergy && !/薬剤アレルギーなし|薬剤での発疹歴なし/.test(allergy)) issues.push('過敏歴を要確認')
  const cr = latestLab(tasks, 'Cr')?.values?.Cr
  const old = p.c.past?.Cr
  // These are simulation prompts, not an estimate of clearance or renal dosing rules.
  if (
    kidneyReview.has(d.id) &&
    (cr == null ||
      old == null ||
      cr > 1.2 ||
      Math.abs(old - cr) >= 0.3 ||
      /腎|透析/.test(info.既往歴?.text || '') ||
      p.diagnoses.some((v) => v.certainty !== '除外済み' && /腎|透析/.test(v.name)))
  ) {
    issues.push('腎機能・透析歴と用量を要確認')
  }
  if (d.group === '電解質補正') {
    const k = latestLab(tasks, 'K')?.values?.K
    issues.push(k == null ? 'K未確認' : '直近K ' + k + ' mEq/L・適応を要確認')
  }
  if (d.id === 'glucose' || d.id === 'insulin' || d.id === 'potassium-shift') {
    const glucose = latestLab(tasks, '血糖')?.values?.血糖
    issues.push(glucose == null ? '血糖未確認' : '直近血糖 ' + glucose + ' mg/dL')
  }
  if (deliberate.has(d.id)) issues.push('個別の適応・用量確認が必要')
  if (matchIngredient(d, info.持参薬?.text || '')) {
    issues.push(d.label + 'と同じ成分が持参薬に含まれます。最終服用時刻と総量を確認してください。')
    if (info.最終服薬時刻) issues.push(info.最終服薬時刻.text)
  }
  const last = tasks.filter((t) => t.drugId === d.id && t.state !== '取消').at(-1)
  if (last) issues.push('同成分の指示あり（' + stamp(last.at) + '・' + last.state + '）')
  if (p.c.age < 18) issues.push('成人用量の対象外')
  return issues
}

// Bind manual choices to the information available at selection time. Never
// retain a manually approved amount after a new report, indication or route.
export function medicationDraft(ctx: Context, key: string, choices: Regimen[], form: Values) {
  const drug = choices.find((d) => drugName(d) === form[key])
  if (!drug)
    return { drug, dose: '', issues: [], token: '', detail: '', invalid: '薬剤と適応を選択してください。' }
  const issues = reviewConcerns(ctx, drug)
  if (!drug.doses.length) issues.push('投与法と用量は個別設定')
  const token = [
    drugName(drug),
    ...issues,
    latestLab(ctx.tasks, 'Cr')?.id,
    latestLab(ctx.tasks, '血糖')?.id,
    latestLab(ctx.tasks, 'K')?.id,
    ctx.patient.known.アレルギー?.at,
    ctx.patient.known.過敏歴の詳細?.at,
    ctx.patient.known.持参薬?.at,
  ].join('|')
  const chosen = form[key + '.review'] === token ? form[key + '.dose'] : undefined
  if (!drug.doses.length) {
    const dose = chosen === '判断のみ記録' ? chosen : ''
    const invalid = !dose ? '用量未収載です。入力内容を確認してください。' : ''
    return {
      drug,
      dose,
      issues,
      token,
      detail: [drug.label, drug.indication, '用量未収載・判断のみ記録'].join(' ／ '),
      invalid,
    }
  }
  const dose =
    chosen != null ? (drug.doses.includes(chosen) ? chosen : '') : issues.length ? '' : drug.doses[0]
  const detail = [drug.label, dose, drug.route, drug.indication, '添文上の用法 ' + drug.frequency].join(
    ' ／ ',
  )
  const invalid =
    ctx.patient.c.age < 18
      ? '成人用の例です。'
      : dose
        ? ''
        : drug.label + 'の用量を確認し、選択してください。'
  return { drug, dose, issues, token, detail, invalid }
}

export function DrugCard({
  ctx,
  rxKey,
  choices,
  form,
  patch,
  title,
  extra = [],
}: {
  ctx: ChartView
  rxKey: string
  choices: Regimen[]
  form: Values
  patch: Patch
  title: string
  extra?: string[]
}) {
  const { patient: p, locked } = ctx
  const { drug, dose, issues, token } = medicationDraft(ctx, rxKey, choices, form)
  const label = form[rxKey] || ''
  const change = (v: string) => patch({ [rxKey]: v, [rxKey + '.review']: '', [rxKey + '.dose']: '' })
  const options = [...extra, ...choices.map(drugName)]
  return (
    <div className="ec-stack ec-drug">
      <Field
        title={title}
        value={options.includes(label) ? label : ''}
        options={options}
        change={change}
        disabled={locked}
        placeholder="薬剤と適応を選択"
      />
      {drug && (
        <>
          <div className="ec-drug-summary">
            <b>{drug.label}</b>
            <p>
              {drug.indication} ・ {drug.route}
            </p>
            {drug.doses.length ? (
              <>
                <small>成人の用法例　{drug.frequency}</small>
                <small>上限・範囲　{drug.limit}</small>
              </>
            ) : (
              <strong>用量未収載 ・ 自動入力なし</strong>
            )}
          </div>
          <p>{drug.caution}</p>
          {drug.group === '抗菌薬' && (
            <small>用量は力価です。適応菌種・感受性と必要性を確認してください。</small>
          )}
          {issues.length > 0 && (
            <div className="ec-panel ec-warn">
              <strong>
                <CircleAlert size={15} /> {dose ? '手動選択' : '自動入力を保留'}
              </strong>
              {issues.map((issue) => (
                <p key={issue}>{issue}</p>
              ))}
              {!p.known.アレルギー && !locked && (
                <button
                  className="ec-link"
                  disabled={ctx.active.some((t) => t.name === 'アレルギー')}
                  onClick={() => ctx.order([{ kind: 'ask', name: 'アレルギー' }])}
                >
                  {ctx.active.some((t) => t.name === 'アレルギー') ? '問診中' : 'アレルギーを問診'}
                </button>
              )}
            </div>
          )}
          <Field
            title={
              !drug.doses.length ? 'シミュレーション上の選択' : drug.id === 'dopamine' ? '投与速度' : '1回量'
            }
            value={dose}
            options={drug.doses.length ? drug.doses : ['判断のみ記録']}
            change={(v) => patch({ [rxKey + '.dose']: v, [rxKey + '.review']: token })}
            disabled={locked}
            placeholder="確認後に選択"
          />
          <div className="ec-line">
            <small>教育用の選択肢 ・ 実処方不可</small>
            <a href={drugUrl(drug)} target="_blank" rel="noreferrer">
              PMDA 電子添文（{inserts[drug.source].revision}） <ExternalLink size={13} />
            </a>
          </div>
        </>
      )}
    </div>
  )
}

// Names only. Bag volumes and device settings are simulation choices.
export const ivFluids = ['生理食塩液（0.9%）', '酢酸リンゲル液', '乳酸リンゲル液', '5%ブドウ糖液']
export const hdFluids = ['キンダリー透析剤AF4号', 'キンダリー透析剤AF5号', 'カーボスター透析剤・L']
export const continuousFluid = 'シービーパック持続的血液浄化液'
export const anticoagulants = ['ヘパリンナトリウム（透析用）', 'ナファモスタットメシル酸塩']
const products: Record<string, keyof typeof inserts> = {
  [ivFluids[0]]: 3311401,
  [ivFluids[1]]: 3319557,
  [ivFluids[2]]: 3319534,
  [ivFluids[3]]: 3231401,
  [hdFluids[0]]: 3410540,
  [hdFluids[1]]: 3410542,
  [hdFluids[2]]: 3410535,
  [continuousFluid]: 3410546,
  [anticoagulants[0]]: 3334402,
  [anticoagulants[1]]: 3999407,
}
export function ProductReferences({ items }: { items: string[] }) {
  const names = items.filter((name) => products[name])
  if (!names.length) return null
  return (
    <div className="ec-drug">
      <small>適応・組成の確認用です。量・速度の選択肢は演習用です。</small>
      {names.map((name) => (
        <div key={name}>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://www.pmda.go.jp/PmdaSearch/iyakuDetail/ResultDataSetPDF/' + inserts[products[name]].pdf
            }
          >
            {name}の電子添文 <ExternalLink size={13} />
          </a>
        </div>
      ))}
    </div>
  )
}
