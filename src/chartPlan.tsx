import { reception, openItems, wardMessage } from './ward'
import { ivFluids, ProductReferences } from './chartDrugs'
import { DrugCard, medicationDraft, oral, prnChoices } from './chartDrugs'
import { useLayoutEffect, useRef } from 'react'
import { ArrowLeft, Bed, Check, ClipboardCheck, Eye, FileCheck2, History, TriangleAlert } from 'lucide-react'
import type { Patient, Plan } from './model'
import {
  Fields,
  Fold,
  Infusion,
  Pairs,
  Section,
  fieldsToRecord,
  spanChoice,
  stamp,
  type ChartView,
  type Choice,
  type Values,
} from './chartUi'

type Group = { title: string; rows: Choice[] }
type To = Plan['to']
const allGoals: To[] = ['一般病棟', 'ICU', 'HCU', '帰宅', '経過観察', '転送', '手術']
const depts = [
  '一般内科',
  '腎臓内科',
  '循環器内科',
  '呼吸器内科',
  '消化器内科',
  '脳神経内科',
  '糖尿病内科',
  '外科',
  '整形外科',
  '脳神経外科',
  '泌尿器科',
  '耳鼻咽喉科',
  '眼科',
  '皮膚科',
  '集中治療部',
]
const waitTimes = ['5分後', '15分後', '30分後', '60分後', '120分後', '180分後', '240分後', '360分後']
const modes = ['歩行', '車椅子', 'ストレッチャー', 'ベッド']
const monitors = ['不要', '心電図', 'SpO₂', '心電図・SpO₂', '血圧・心電図・SpO₂']
const contacts = ['当直医', '外科系当直医', 'ユニット当直医', '担当科オンコール']
const morningOptions = ['05:00', '05:30', '06:00', '06:30', '07:00', '07:30', '08:00', '08:30']
const handoverTopics = [
  '症状の推移',
  '循環動態',
  '呼吸状態',
  '意識の変化',
  '未報告の検査',
  '薬歴の再確認',
  '家族への連絡',
  '腎機能・尿量',
  '電解質の再評価',
  '専門科への相談',
  '処置後の再評価',
  '退院調整',
  '特記事項なし',
]
const medActions = ['継続', '休薬', '変更', '照会中']
const criteria = [
  '呼吸状態の変化',
  '血圧変動',
  '脈拍変動',
  '意識状態の変化',
  '尿量の変化',
  '血糖変動',
  '発熱',
  '疼痛増悪',
  '個別の条件',
  '状態変化時',
]
const routeFields: Choice[] = [
  ['transport', '移送方法', modes],
  ['escort', '付き添い', ['医師・看護師', '看護師', '助手', '家族']],
  ['transit', '移送中監視', monitors],
]
const family: Choice[] = [
  ['person', '説明相手', ['本人', '家族', '本人・家族', '施設職員', '連絡待ち']],
  ['consent', '本人の意向', ['同意あり', '保留', '拒否あり', '意思確認困難', '相談を継続']],
  ['communication', '意思決定支援', ['不要', '家族同席', '筆談', '通訳', '代理意思決定者と相談']],
  ['policy', '療養方針', ['未確認', '本人に確認済み', '家族へ照会中', '診療録に記録あり']],
]
const nutrition: Choice[] = [
  ['rest', '安静度', ['制限なし', '病棟内', 'ベッド上', '介助下で移動']],
  ['fall', '転倒対策', ['不要', '離床時に介助', 'ベッドセンサー', '見守り']],
  ['excretion', '排泄', ['自立', '介助下', 'ベッド上', 'ポータブルトイレ']],
  ['food', '食事', ['絶食', '常食', '軟食', '嚥下調整食', '腎臓病食', '糖尿病食', '塩分制限食']],
  ['water', '飲水', ['可', '禁止', '内服時のみ', '制限あり']],
  ['dietReview', '見直し', ['診察後', '検査後', '翌朝', '担当科指示まで']],
]
const watch: Choice[] = [
  [
    'vitals',
    'バイタル',
    ['連続', '15分ごと', '30分ごと', '1時間ごと', '2時間ごと', '4時間ごと', '6時間ごと', '定時'],
  ],
  ['monitor', 'モニター', monitors],
  ['oxygen', '酸素', ['なし', 'ER指示を継続', '治療指示を参照']],
  ['weight', '体重', ['入室時', '入室時と翌朝', '翌朝', '不要']],
  ['urine', '尿量', ['時間尿', '排尿ごと', '蓄尿', '不要']],
  ['balance', '水分出納', ['時間ごと', '勤務帯ごと', '24時間', '不要']],
  ['glucose', '血糖', ['不要', '定時', '各食前・眠前', '絶食時の別指示']],
]
const infuse: Choice[] = [
  ['iv', '点滴', ['なし', 'ER指示を継続', '新規輸液', 'ER指示を終了']],
  ['inject', '注射薬', ['なし', '直近の指示を継続', '別途指示', '終了']],
  ['nextDose', '次回投与', ['投与記録を確認後', '入室時', '夜間', '翌朝', 'なし']],
]
const fluid: Choice[] = [
  ['liquid', '輸液製剤', ivFluids],
  ['volume', '輸液量', ['100 mL', '250 mL', '500 mL', '1000 mL']],
  ['rate', '速度', ['20', '40', '60', '80', '100', '120', '150', '200', '250'].map((v) => v + ' mL/h')],
  ['start', '輸液開始', ['入室時', '現在の輸液終了時', '再評価後']],
  ['stop', '輸液終了', ['指示量まで', '翌朝', '次回の診察まで']],
]
const recheck: Choice = ['recheck', '再評価', waitTimes]
const morning: Choice[] = [
  recheck,
  ['morningTests', '翌朝検査', ['なし', '採血', '採血・尿検査', '腎機能・電解質', '尿検査']],
  ['morning', '予定時刻', morningOptions],
  ['owner', '結果確認者', ['当直医', '翌朝の担当医', 'ユニット当直医']],
  ['specialty', '診察依頼', ['不要', ...depts]],
  ['signOut', '申し送り', handoverTopics],
]
const protocols: Record<string, Values> = {
  転倒予防: { rest: '介助下で移動', fall: '離床時に介助', excretion: '介助下' },
  出納の記録: { weight: '入室時と翌朝', urine: '排尿ごと', balance: '勤務帯ごと', signOut: '腎機能・尿量' },
  翌朝の再検: { morningTests: '採血・尿検査', morning: '06:00', owner: '当直医', signOut: '未報告の検査' },
}
const thresholds: Record<string, readonly string[]> = {
  血糖変動: ['55 mg/dL未満', '70 mg/dL未満', '250 mg/dL以上', '350 mg/dL以上'],
  発熱: ['38 ℃以上', '39 ℃以上'],
  血圧変動: [
    '収縮期 80 mmHg未満',
    '収縮期 90 mmHg未満',
    '収縮期 100 mmHg未満',
    '収縮期 180 mmHg以上',
    '収縮期 200 mmHg以上',
  ],
  呼吸状態の変化: ['SpO₂ 88%未満', 'SpO₂ 90%未満', 'SpO₂ 92%未満', 'SpO₂ 94%未満', '酸素需要の増加'],
  脈拍変動: ['40回/分未満', '50回/分未満', '110回/分以上', '120回/分以上', '130回/分以上'],
  尿量の変化: ['無尿', '10 mL/h未満', '20 mL/h未満', '30 mL/h未満', '200 mL/h以上', '300 mL/h以上'],
  意識状態の変化: ['新たな意識障害', 'GCS低下', '覚醒困難', '不穏出現'],
}
const group = (title: string, rows: Choice[]): Group => ({ title, rows })
const needsPharmacy = (p: Patient) => '薬局への照会' in p.c.ask && !p.known['薬局への照会']
const medicationList = (p: Patient) => (p.known['持参薬'] && !needsPharmacy(p) ? p.c.meds : [])
function groupsFor(to: To, p: Patient, v: Values): Group[] {
  if (to === '帰宅')
    return [
      group('処方・説明', [
        [
          'safety',
          '再受診の条件',
          ['症状の悪化', '新しい症状', '飲水困難', '意識・呼吸の変化', '個別に説明済み'],
        ],
        ['understand', '理解度', ['本人が復唱', '家族が復唱', '再説明が必要', '未確認']],
      ]),
      group('帰宅手段・再診', [
        ['transport', '帰宅手段', ['家族の迎え', '徒歩', '公共交通機関', 'タクシー', '施設の送迎', '調整中']],
        ['care', '生活支援', ['家族と同居', '見守り手配済み', '施設で対応', '不要', '調整中']],
        ['visit', '再診先', ['当院外来', 'かかりつけ医', '紹介先', '症状に応じ受診']],
        ['when', '再診予定', ['翌日', '数日以内', '次回予約日', '症状に応じて']],
        ['owner', '結果確認者', ['当直医', '翌朝の担当医', '紹介先へ依頼', '未報告なし']],
        ['report', '連絡方法', ['本人へ電話', '家族へ電話', '紹介先に連絡', '再診時', '不要']],
      ]),
      group('本人・家族', family),
    ]
  if (to === '経過観察')
    return [group('観察計画', [recheck, ['reason', '観察の目的', handoverTopics], ...watch])]
  if (to === '転送' || to === '手術')
    return [
      group('受け入れと移送', [
        ['department', '担当科', depts],
        [
          'referral',
          '受入先',
          to === '転送'
            ? ['三次救急病院', '専門病院', 'かかりつけ病院', '精神科対応施設']
            : ['手術室', 'カテーテル室', '内視鏡室'],
        ],
        ...(to === '転送' ? [['vehicle', '搬送手段', ['救急車', 'ドクターカー', '専門搬送']] as Choice] : []),
        ...routeFields,
        ['signOut', '申し送り', handoverTopics],
      ]),
      group('本人・家族', family),
    ]
  const meds: Choice[] = [['meds', '持参薬', [...medActions, '個別指示', 'なし']]]
  if (v.meds === '個別指示') {
    medicationList(p).forEach((name, j) => meds.push(['med' + j, name, medActions]))
  }
  if (meds.some(([k]) => v[k] === '照会中'))
    meds.push(
      ['inquiry', '確認者', ['当直医', '病棟看護師', '薬剤師']],
      ['until', '回答期限', waitTimes],
      ['interim', '回答まで', ['別指示を確認', '次回投与前に医師連絡', '薬剤師確認まで保留']],
    )
  if (meds.some(([k]) => v[k] === '休薬'))
    meds.push(['restart', '再開条件', ['医師の診察後', '食事再開後', '検査確認後', '担当科に相談']])
  if (v.meds && v.meds !== 'なし')
    meds.push(
      ['lastDose', '最終内服', ['朝', '昼', '夕', '就寝前', '本日未服用', '確認中']],
      ['resumeDose', '次回内服', ['通常どおり', '医師確認後', '食事再開時', '翌朝から', '投与なし']],
    )
  if (v.oral?.includes('｜')) meds.push(['oralStart', '内服開始', ['入室時', '食事再開後', '就寝前', '翌朝']])
  meds.push(['asNeeded', '頓用', ['なし', '発熱時', '疼痛時', '嘔気時', '不眠時', '不穏時']])
  if (v.asNeeded && v.asNeeded !== 'なし')
    meds.push(
      ['prnNext', '再使用', ['単回', '再使用前に必ず医師へ連絡']],
      ['prnHold', '見合わせ', ['症状消失時', 'バイタルの変化時', '意識状態の変化時', '内服困難時']],
      ['prnCall', '無効時', ['当直医に連絡', '担当科へ連絡']],
    )
  const call: Choice[] = [['alert', 'コール基準', criteria]]
  if (thresholds[v.alert]) call.push(['threshold:' + v.alert, '閾値', thresholds[v.alert]])
  call.push(
    ['persist', '持続時間', ['直ちに', '再測定後', '5分', '15分', '30分', '1時間', '2時間']],
    ['call', '連絡先', contacts],
    ['backup', '不通時', contacts],
  )
  return [
    group('受け入れ・移送', [['department', '担当科', depts], ...routeFields]),
    group('安静・食事・飲水', [
      ...nutrition,
      ...(v.water === '制限あり'
        ? [['limit', '飲水上限', ['500 mL/日', '800 mL/日', '1000 mL/日', '1500 mL/日']] as Choice]
        : []),
    ]),
    group('観察・尿量・出納', watch),
    group('輸液・注射薬', [...infuse, ...(v.iv === '新規輸液' ? fluid : [])]),
    group('持参薬・内服・頓用', meds),
    group('医師コール条件', call),
    group('再評価・翌朝の指示', morning),
    group('本人・家族', family),
  ]
}
function recorded(p: Patient) {
  return (
    p.plans.length > 0 && (
      <Section
        title={
          <>
            <History size={17} />
            方針・指示の履歴
          </>
        }
      >
        {p.plans
          .slice()
          .reverse()
          .map((plan, n) => (
            <Fold
              key={p.plans.length - n}
              title={plan.to}
              initial={n === 0}
              badge={
                <small>
                  {stamp(plan.at)} ・ 第{p.plans.length - n}版
                </small>
              }
            >
              {Object.keys(plan.fields).length ? (
                <Pairs rows={Object.entries(plan.fields)} />
              ) : (
                <small>追加指示なし</small>
              )}
            </Fold>
          ))}
      </Section>
    )
  )
}

export function Handoff({ ctx }: { ctx: ChartView }) {
  const { patient: p, send, locked } = ctx
  return (
    <Section title="ユニットへ申し送り">
      <p>引き継ぎ後は、未完了の依頼と結果確認を含めてユニット当直医が担当します。</p>
      <Pairs
        rows={[
          ['担当中', p.id + '　' + p.c.chief],
          ['診断', p.diagnoses.map((x) => x.name + '（' + x.certainty + '）').join('、') || '未登録'],
          ['引き継ぎ先', (p.plans.at(-1)?.to || 'ユニット') + ' 当直医'],
          ['未完了・継続管理', openItems(p, ctx.tasks, ctx.sim.now).join(' ／ ') || 'なし'],
          ['申し送り', p.plans.at(-1)?.fields['申し送り'] || '未選択'],
        ]}
      />
      <button className="ec-act" disabled={locked} onClick={() => send({ type: 'handover', pid: p.id })}>
        <ClipboardCheck size={17} />
        申し送りを完了
      </button>
    </Section>
  )
}

export default function ChartPlan({ ctx }: { ctx: ChartView }) {
  const { patient: p, patch, go, locked, send, tasks, active } = ctx
  const goals = p.status === '入院中' ? allGoals.filter((x) => x !== '経過観察') : allGoals
  const selected = goals.find((v) => v === p.draft.to)
  const to: To = selected || '一般病棟'
  const review = p.draft.planReview === 'yes'
  const ward = ['一般病棟', 'ICU', 'HCU'].includes(to)
  const prefix = ward ? 'ward.' : to + '.'
  const v: Values = {}
  for (const [k, value] of Object.entries(p.draft))
    if (k.startsWith(prefix)) v[k.substring(prefix.length)] = value
  const change = (values: Values) =>
    patch({
      ...Object.fromEntries(Object.entries(values).map(([k, value]) => [prefix + k, value])),
      planReview: '',
      preset: '',
    })
  if (v.liquid && !ivFluids.includes(v.liquid)) v.liquid = ''
  const groups = groupsFor(to, p, v)
  const all = groups.flatMap((g) => g.rows)
  const fields = fieldsToRecord(all, v)
  const oralKey = ward ? 'oral' : 'prescription'
  const dischargeMed = medicationDraft(ctx, oralKey, oral, v)
  const prnList = prnChoices(v.asNeeded)
  const prnMed = medicationDraft(ctx, 'prnDrug', prnList, v)
  const hasPrn = ward && prnList.length > 0
  const hasOral = (ward || to === '帰宅') && !!dischargeMed.drug
  if (
    (ward || to === '帰宅') &&
    v[oralKey] &&
    !hasOral &&
    ['なし', '既存処方を確認', '別途指示', '翌朝に再評価'].includes(v[oralKey])
  )
    fields[ward ? '新規内服' : '帰宅処方'] = v[oralKey]
  if (hasOral) fields[ward ? '新規内服' : '帰宅処方'] = dischargeMed.detail
  if (hasPrn && prnMed.drug) fields['頓用薬'] = prnMed.detail
  const monitoring = !!fields['翌朝検査'] && fields['翌朝検査'] !== 'なし'
  const awaiting = active.filter((t) => t.kind === 'test')
  const openTests = tasks.filter((t) => t.kind === 'test' && t.state === '完了' && !t.read)
  const safety: string[] = []
  const changingWard = ward && to === '一般病棟' && p.status === '入院中'
  const receptionState = reception(to, fields, tasks)
  const consultNeeded =
    (receptionState.need || receptionState.waiting) && !receptionState.accepted && !changingWard
  const callWarning = ward ? wardMessage(p, fields) : ''
  if (callWarning) safety.push(callWarning)
  if (selected && (ward || receptionState.need)) {
    fields.受入状況 = changingWard
      ? '入院中'
      : receptionState.accepted
        ? '受諾済み'
        : consultNeeded
          ? '相談・回答待ち'
          : '確定後に病床照会'
    if (!fields.付き添い && !changingWard) fields.付き添い = '看護師'
  }
  if (ward && fields.血糖 && fields.血糖 !== '不要')
    safety.push('血糖測定時刻は申し送りに記録します。自動採血は行わないため、検査を予約してください。')
  if (ward && fields.尿量 === '時間尿' && !callWarning) {
    const issue = wardMessage(p, { ...fields, コール基準: '尿量の変化' })
    if (issue) safety.push(issue)
  }
  if (!p.diagnoses.length) safety.push('診断が未登録です。症候診断でも登録できます。')
  if (awaiting.length) safety.push('未報告の検査　' + awaiting.map((t) => t.name).join('、'))
  if (openTests.length) safety.push('未確認の検査　' + openTests.map((t) => t.name).join('、'))
  if (to === '帰宅' && active.length) safety.push('帰宅すると未実施の依頼は取り消されます。')
  if (ward && v.food === '絶食' && Object.values(fields).includes('継続'))
    safety.push('絶食中の持参薬を継続します。服用方法を確認してください。')
  if (ward && !p.known['持参薬']) safety.push('まだ持参薬を確認していません。')
  else if (ward && needsPharmacy(p)) safety.push('薬局への照会が済んでいません。')
  if (hasPrn && hasOral && prnMed.drug?.id === dischargeMed.drug?.id)
    safety.push('定期薬と頓用薬が同成分です。使用上限と投与間隔を確認してください。')
  if (ward && v.food === '絶食' && hasOral)
    safety.push('絶食中に内服を開始する場合は投与時刻と飲水の指示を確認してください。')
  if (ward && v.asNeeded && v.asNeeded !== 'なし' && !hasPrn)
    safety.push('この症状の頓用薬は未収載です。投与前に当直医へ照会してください。')
  const error =
    hasOral && dischargeMed.invalid
      ? dischargeMed.invalid
      : hasPrn && prnMed.invalid
        ? prnMed.invalid
        : to === '経過観察' && !v.recheck
          ? '再評価時刻を選択してください。'
          : consultNeeded
            ? receptionState.name + ' の回答を確認してください。'
            : to === '帰宅' && awaiting.length && (!v.owner || v.owner === '未報告なし')
              ? '未報告の検査の確認者を選択してください。'
              : ward && monitoring && !v.morning
                ? '翌朝検査の時刻を選択してください。'
                : ward && v.iv === '新規輸液' && (!v.liquid || !v.volume || !v.rate || !v.start)
                  ? '輸液製剤・量・速度・輸液開始を選択してください。'
                  : ward && Object.values(fields).includes('照会中') && (!v.inquiry || !v.until || !v.interim)
                    ? '持参薬の確認者・回答期限・回答までの対応を選択してください。'
                    : ward &&
                        v.meds === '個別指示' &&
                        (!medicationList(p).length || medicationList(p).some((_, j) => !v['med' + j]))
                      ? needsPharmacy(p)
                        ? '問診で「薬局への照会」を行い、薬剤名を確認してください。'
                        : '持参薬を確認し、各薬剤の指示を選択してください。'
                      : ''
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (review) anchor.current?.scrollIntoView({ block: 'start' })
  }, [review])
  if (p.status === '引継待ち')
    return (
      <>
        <Handoff ctx={ctx} />
        {recorded(p)}
      </>
    )
  if (locked || p.status === '入院待ち')
    return (
      <>
        <div className="ec-panel">
          {p.status === '入院待ち'
            ? (p.plans.at(-1)?.fields.受入状況 || '移送調整中') + ' ・ 入室後に指示を変更できます。'
            : p.status + ' ・ 指示の変更はできません。'}
        </div>
        {recorded(p)}
      </>
    )
  const confirm = () => {
    if (error || !review || !selected) return
    const plan: Plan = {
      to,
      fields,
      at: ctx.sim.now,
      recheck: ward || to === '経過観察' ? spanChoice(v.recheck) || undefined : undefined,
      morning: ward && monitoring ? v.morning : undefined,
    }
    send({ type: 'plan', pid: p.id, plan })
    patch({ planReview: '', preset: '', page: '要約' })
  }
  const preset = protocols[p.draft.preset]
  const previous = p.plans.at(-1)
  return (
    <div className="ec-stack" ref={anchor} style={{ scrollMarginTop: 100 }}>
      <Section
        title={
          <>
            <Bed size={18} />
            {review ? '方針の最終確認' : '診療方針'}
          </>
        }
        action={
          !review && (
            <button className="ec-link" onClick={() => go('診断')}>
              診断を登録
            </button>
          )
        }
      >
        <small>担当　当直医 ・ {stamp(ctx.sim.end)} 当直終了</small>
        <div className="ec-wrap">
          {p.diagnoses.length ? (
            p.diagnoses.map((d) => (
              <span className="ec-badge" key={d.name}>
                {d.name} ・ {d.certainty}
              </span>
            ))
          ) : (
            <small>診断未登録</small>
          )}
        </div>
        {review ? (
          <div className="ec-panel">
            <b>
              {p.id}　{p.c.age}歳 {p.c.sex}性　{p.c.chief}
            </b>
            <h2>{to}</h2>
          </div>
        ) : (
          <div className="ec-options">
            {goals.map((g) => (
              <button
                key={g}
                aria-pressed={g === selected}
                onClick={() => patch({ to: g, planReview: '', preset: '' })}
              >
                {g}
              </button>
            ))}
          </div>
        )}
        {!selected && <p className="ec-note">転帰を選ぶと指示欄が開きます。</p>}
        {selected && (
          <p className="ec-note">
            {to === '一般病棟'
              ? '入室後も翌朝の引き継ぎまで担当します。'
              : ward
                ? '入室後にユニット当直医への引き継ぎが必要です。'
                : to === '経過観察'
                  ? '再評価の時刻に通知します。'
                  : to === '帰宅'
                    ? '帰宅手段、再受診条件、未報告結果の扱いを確認します。'
                    : '受け入れ先への申し送りを確認し、移送を依頼します。'}
          </p>
        )}
      </Section>
      {selected && (ward || receptionState.need) && !changingWard && (
        <section className="ec-card">
          <h3>受け入れ調整</h3>
          <p>
            {receptionState.name}　{fields.受入状況}
          </p>
          {consultNeeded && !receptionState.waiting && (
            <button
              className="ec-act"
              onClick={() => ctx.order([{ kind: 'consult', name: receptionState.name }])}
            >
              受け入れを相談
            </button>
          )}
          {!receptionState.accepted && !consultNeeded && (
            <small>方針確定後に病床を照会します。受諾後に付き添いを手配し、移送します。</small>
          )}
          {receptionState.waiting && <small>電話相談中 ・ 回答後に方針を確定できます。</small>}
        </section>
      )}
      {selected && ward && (
        <div className="ec-panel">
          <b>入室後に実施</b>　輸液・定時バイタル・モニター・時間尿（対応症例）・再評価通知・翌朝検査
          <p>
            <b>申し送りのみ</b>
            　食事・安静・持参薬・内服・注射薬・頓用。投薬と個別の再検は別途依頼してください。
          </p>
          {callWarning && <small className="ec-abnormal">{callWarning}</small>}
        </div>
      )}
      {selected && !review && ward && (
        <Section title="指示テンプレート">
          <div className="ec-wrap">
            {Object.keys(protocols).map((name) => (
              <button
                key={name}
                aria-pressed={p.draft.preset === name}
                onClick={() => patch({ preset: name })}
              >
                {name}
              </button>
            ))}
          </div>
          {preset && (
            <>
              <Pairs
                rows={all
                  .filter(([k]) => preset[k])
                  .map(([k, label]) => [label, (v[k] || '未選択') + ' → ' + preset[k]])}
              />
              <div className="ec-switch">
                <button onClick={() => patch({ preset: '' })}>閉じる</button>
                <button className="ec-main" onClick={() => change(preset)}>
                  下書きに反映
                </button>
              </div>
            </>
          )}
        </Section>
      )}
      {selected && !review && (
        <Section
          title={ward ? '入院指示簿' : to + 'の指示'}
          action={
            <span className="ec-badge">
              {all.filter(([k]) => v[k]).length} / {all.length}
            </span>
          }
        >
          {groups.map((g, n) => (
            <Fold
              key={to + g.title}
              title={g.title}
              initial={!n || groups.length < 3}
              badge={
                <small>
                  {g.rows.filter(([k]) => v[k]).length}/{g.rows.length}
                </small>
              }
            >
              {g.title.includes('持参薬') && (
                <div className="ec-panel">
                  {p.known['持参薬']?.text || '持参薬は未確認です。'}
                  {(!p.known['持参薬'] || needsPharmacy(p)) && (
                    <button className="ec-link" onClick={() => go('問診・診察')}>
                      {needsPharmacy(p) && p.known['持参薬'] ? '薬局への照会は問診へ' : '問診へ'}
                    </button>
                  )}
                </div>
              )}
              {g.title.includes('帰宅手段') && (
                <div className="ec-panel">生活・支援　{p.known['生活・支援']?.text || '未確認'}</div>
              )}
              {g.title.includes('輸液') && (
                <>
                  <Infusion ctx={ctx} />
                  {v.iv === '新規輸液' && <ProductReferences items={[v.liquid]} />}
                </>
              )}
              <Fields
                rows={g.rows}
                form={v}
                patch={(values) =>
                  change(
                    'asNeeded' in values
                      ? { ...values, prnDrug: '', 'prnDrug.review': '', 'prnDrug.dose': '' }
                      : values,
                  )
                }
              />
              {(g.title.includes('持参薬') || g.title === '処方・説明') && (
                <>
                  <DrugCard
                    ctx={ctx}
                    title={ward ? '新規内服' : '帰宅処方'}
                    rxKey={oralKey}
                    choices={oral}
                    form={v}
                    patch={change}
                    extra={ward ? ['なし', '別途指示', '翌朝に再評価'] : ['なし', '既存処方を確認']}
                  />
                  {hasPrn && (
                    <DrugCard
                      ctx={ctx}
                      title="頓用薬"
                      rxKey="prnDrug"
                      choices={prnList}
                      form={v}
                      patch={change}
                    />
                  )}
                  <small>薬剤は申し送りに記録します。投薬の実施は治療画面から依頼してください。</small>
                </>
              )}
            </Fold>
          ))}
          <small>選択した項目だけ記録します。医薬品と指示条件は学習用です。</small>
          <button className="ec-main" onClick={() => patch({ planReview: 'yes' })}>
            <Eye size={17} />
            入力内容を確認
          </button>
        </Section>
      )}
      {selected && review && (
        <Section title="確定する指示">
          <Infusion ctx={ctx} />
          {Object.keys(fields).length ? (
            <Pairs rows={Object.entries(fields)} />
          ) : (
            <p>追加指示はありません。</p>
          )}
          {previous?.to === to && (
            <Fold title="前回からの変更点">
              <Pairs
                rows={[...new Set([...Object.keys(previous.fields), ...Object.keys(fields)])]
                  .filter((k) => fields[k] !== previous.fields[k])
                  .map((k) => [k, (previous.fields[k] || '未選択') + ' → ' + (fields[k] || '未選択')])}
              />
            </Fold>
          )}
          {all.some(([k]) => !v[k]) && (
            <Fold title="未選択の項目">
              <small>
                {all
                  .filter(([k]) => !v[k])
                  .map(([, name]) => name)
                  .join('、')}
              </small>
            </Fold>
          )}
          {safety.map((text) => (
            <div className="ec-panel ec-warn ec-tip" key={text}>
              <TriangleAlert size={15} />
              {text}
            </div>
          ))}
          {error && (
            <p role="alert" className="ec-abnormal">
              {error}
            </p>
          )}
          <div className="ec-switch">
            <button onClick={() => patch({ planReview: '' })}>
              <ArrowLeft size={15} />
              修正
            </button>
            <button className="ec-act" disabled={!!error} onClick={confirm}>
              <FileCheck2 size={17} />
              {to}を確定
            </button>
          </div>
        </Section>
      )}
      {recorded(p)}
    </div>
  )
}
