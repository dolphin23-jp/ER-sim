import { urgentCare } from './acute'
import { SupportPanel } from './SupportPanel'
import { describeNiv, nivDraft } from './niv'
import { DrugSearch } from './DrugSearch'
import { drugName } from './drugs'
import { ivFluids, hdFluids, continuousFluid, anticoagulants, ProductReferences } from './chartDrugs'
import { medicines, categoryChoices, DrugCard, medicationDraft, latestLab } from './chartDrugs'
import { useRef } from 'react'
import {
  ArrowDown,
  Check,
  ChevronRight,
  Droplets,
  FlaskConical,
  HeartPulse,
  Phone,
  Pill,
  Plus,
  Scan,
  Stethoscope,
} from 'lucide-react'
import { consults, panels, tests, treatments, targetedTests, samplingProcedures } from './catalog'
import type { Request } from './model'
import {
  Field,
  Fields,
  Fold,
  Infusion,
  Pairs,
  Section,
  Toggle,
  fieldsToRecord,
  spanChoice,
  stamp,
  type ChartView,
  type Choice,
} from './chartUi'

const bundles: Record<string, string[]> = {
  腹痛: ['血算', '生化学', '電解質', '炎症反応', '尿検査'],
  発熱: ['血算', '生化学', '電解質', '炎症反応'],
  胸痛: ['血算', '生化学', '電解質', 'トロポニン', '心電図'],
  呼吸困難: ['血算', '生化学', '電解質', '炎症反応', '血液ガス', '心電図', 'X線'],
  意識障害: ['血算', '生化学', '電解質', '血液ガス', '心電図'],
  腎障害: ['生化学', '電解質', '血液ガス', '尿検査'],
  外傷: ['血算', '生化学', '凝固'],
  低Na: ['電解質', '生化学', '尿電解質', '血清浸透圧', '尿検査'],
  高K: ['心電図', '電解質', '血液ガス', '生化学', '簡易血糖'],
  DKA: ['簡易血糖', '血中ケトン体', '血液ガス', '生化学', '電解質'],
  低K: ['電解質', '生化学', '血液ガス', '尿電解質', '心電図'],
  貧血: ['血算', '生化学', '貧血精査', '白血球分画・末梢血像'],
  関節痛: ['血算', '生化学', '炎症反応', '尿酸', '血沈'],
}
const imaging = ['エコー', 'X線', 'CT', 'MRI']
const bedside = treatments.filter((n) => !medicines.includes(n) && n !== '透析' && !urgentCare[n])
const yesNo = ['あり', 'なし', '確認中']
const dialysisMain: Choice[] = [
  ['purpose', '導入目的', ['体液過剰', '電解質異常', '酸塩基異常', '尿毒症', '維持透析', 'その他']],
  ['mode', '方式', ['HD', 'HDF', 'ECUM', 'SLED', 'CHDF', 'CHF', 'CHD']],
  ['where', '実施場所', ['透析室', '救急外来', 'ICU', 'HCU']],
  ['access', 'アクセス', ['AVF', 'AVG', '既存カテーテル', '新規カテーテル']],
  ['duration', '時間', ['2時間', '3時間', '4時間', '5時間', '6時間', '8時間', '12時間', '24時間']],
  [
    'blood',
    '血流量',
    ['60', '80', '100', '120', '150', '180', '200', '220', '250', '300'].map((n) => n + ' mL/min'),
  ],
  ['filter', '膜', ['PS', 'PES', 'PMMA', 'CTA', 'AN69ST', '施設の指定膜']],
  ['area', '膜面積', ['0.6', '1.0', '1.3', '1.5', '1.8', '2.1', '2.5'].map((n) => n + ' m²')],
]
const replacement = ['100', '200', '300', '500', '800', '1000', '1200', '1500', '1800', '2000'].map(
  (n) => n + ' mL/h',
)
const dialysate = ['100', '150', '200', '250', '300', '400', '500', '600', '700'].map((n) => n + ' mL/min')
const dialysisRows = (mode: string) => {
  const rows: Choice[] = [...dialysisMain]
  const continuous = mode?.startsWith('C')
  if (mode && !['CHF', 'ECUM'].includes(mode)) {
    rows.push(
      ['solution', '透析液', continuous ? [continuousFluid, '専門科と調整'] : [...hdFluids, '専門科と調整']],
      ['dialysate', '透析液流量', continuous ? replacement : dialysate],
    )
  }
  if (['HDF', 'CHDF', 'CHF'].includes(mode)) {
    rows.push(
      ['dilution', '補液方式', ['前希釈', '後希釈']],
      [
        'substitution',
        '補液量',
        continuous ? replacement : ['4 L', '6 L', '8 L', '12 L', '20 L', '24 L', '32 L', '40 L', '48 L'],
      ],
    )
  }
  if (mode === 'CHF') rows.push(['solution', '補充液', [continuousFluid, '専門科と調整']])
  if (continuous && mode !== 'CHD') rows.push(['filtration', '濾過流量', replacement])
  rows.push(
    [
      'uf',
      '目標除水量',
      ['除水なし', 'DWまで', ...Array.from({ length: 20 }, (_, i) => (i + 1) * 250 + ' mL')],
    ],
    [
      'rate',
      '除水速度',
      [
        '一定',
        '段階的',
        '担当と協議',
        ...['50', '100', '150', '200', '250', '300', '400', '500', '600', '800', '1000'].map(
          (n) => n + ' mL/h',
        ),
      ],
    ],
    ['anticoag', '抗凝固', ['なし', ...anticoagulants, '専門科と調整']],
    ['watch', '監視項目', ['循環動態', '不整脈', '意識状態', 'アクセス', '全項目']],
    ['after', '終了時確認', ['体重・血圧', '採血・電解質', '血液ガス', '全項目']],
  )
  return rows
}
const detailOf = (fields: Record<string, string>) =>
  Object.entries(fields)
    .map(([key, v]) => key + ' ' + v)
    .join(' ／ ')
const detailRows: Record<string, Choice[]> = {
  輸液: [
    ['ivType', '輸液製剤', ivFluids],
    ['ivVolume', '量', ['100 mL', '250 mL', '500 mL', '1000 mL']],
    [
      'ivSpeed',
      '速度',
      ['20', '40', '60', '80', '100', '120', '150', '200', '250', '500'].map((n) => n + ' mL/h'),
    ],
    ['ivWatch', '確認項目', ['尿量・出納', '体重・浮腫', '血圧・脈拍', '呼吸状態', '電解質']],
  ],
  固定: [['splint', '対象部位', ['上肢', '下肢', '体幹', '頸部']]],
  モニター: [['monitor', '監視', ['心電図・SpO₂', 'SpO₂', '心電図']]],
  培養: [['specimen', '検体', ['血液', '尿', '喀痰', '創部']]],
}
const oxygenPlans: Record<string, string[]> = {
  鼻カニュラ: ['1', '2', '3', '4', '5', '6'],
  マスク: ['5', '6', '8', '10'],
  リザーバーマスク: ['10', '12', '15'],
  高流量システム: ['20', '25', '30', '35', '40', '45', '50', '55', '60'],
}
const quick: Record<string, Record<string, Record<string, string>>> = {
  輸液: {
    '生食 250 mL・1時間': {
      ivType: ivFluids[0],
      ivVolume: '250 mL',
      ivSpeed: '250 mL/h',
      ivWatch: '血圧・脈拍',
    },
    '酢酸リンゲル 500 mL・1時間': {
      ivType: ivFluids[1],
      ivVolume: '500 mL',
      ivSpeed: '500 mL/h',
      ivWatch: '呼吸状態',
    },
    '乳酸リンゲル 500 mL・5時間': {
      ivType: ivFluids[2],
      ivVolume: '500 mL',
      ivSpeed: '100 mL/h',
      ivWatch: '尿量・出納',
    },
  },
  酸素投与: {
    '鼻カニュラ 2 L/分': { device: '鼻カニュラ', flow: '2 L/分' },
    'マスク 6 L/分': { device: 'マスク', flow: '6 L/分' },
    'リザーバーマスク 12 L/分': { device: 'リザーバーマスク', flow: '12 L/分' },
    'HFNC 30 L/分・40%': { device: '高流量システム', flow: '30 L/分', highO2: '40%' },
    'HFNC 50 L/分・60%': { device: '高流量システム', flow: '50 L/分', highO2: '60%' },
  },
}
const standardHD = {
  where: '透析室',
  filter: '施設の指定膜',
  area: '1.5 m²',
  duration: '4時間',
  blood: '200 mL/min',
  uf: '除水なし',
  rate: '一定',
  anticoag: '専門科と調整',
  watch: '全項目',
  after: '全項目',
}
quick.透析 = {
  'HD・溶質除去': {
    ...standardHD,
    mode: 'HD',
    purpose: '電解質異常',
    solution: hdFluids[0],
    dialysate: '500 mL/min',
  },
  'ECUM・除水のみ': { ...standardHD, mode: 'ECUM', purpose: '体液過剰', uf: '1000 mL' },
  'CHD・持続透析': {
    ...standardHD,
    mode: 'CHD',
    purpose: '電解質異常',
    where: 'ICU',
    solution: continuousFluid,
    blood: '100 mL/min',
    duration: '24時間',
    dialysate: '1000 mL/h',
  },
}
function configure(ctx: ChartView, n: string): Choice[] {
  if (n === '酸素投与') {
    const device = ctx.patient.draft.device
    const rows: Choice[] = [
      ['device', 'デバイス', Object.keys(oxygenPlans)],
      ['flow', '流量', (oxygenPlans[device] ?? []).map((x) => x + ' L/分')],
    ]
    if (device === '高流量システム')
      rows.push([
        'highO2',
        'FiO₂',
        ['21', '25', '30', '35', '40', '45', '50', '60', '70', '80', '90', '100'].map((x) => x + '%'),
      ])
    return rows
  }
  if (n === '透析') return dialysisRows(ctx.patient.draft.mode)
  if (imaging.includes(n))
    return [
      [
        n + 'Area',
        '対象',
        ['主訴に対応する部位', '頭部', '頸部', '胸部', '腹部', '骨盤', '四肢', '脊椎', '胸腹部'],
      ],
      ...(['CT', 'MRI'].includes(n)
        ? [[n + 'Contrast', '撮影条件', ['単純', '造影', '単純＋造影']] as Choice]
        : []),
      [n + 'Transfer', '移動手段', ['歩行', '車椅子', 'ストレッチャー']],
      [n + 'Escort', '看護師同伴', yesNo],
    ]
  if (consults.includes(n))
    return [
      [n + '-purpose', '目的', ['診療方針の相談', '緊急診察', '入院依頼', '転送依頼', '処置・手術の相談']],
      [n + '-info', '共有内容', ['主訴とバイタル', '検査結果・経過', '全診療情報']],
    ]
  return detailRows[n] || []
}

function DialysisSummary({ ctx }: { ctx: ChartView }) {
  const { patient: p, go } = ctx
  const findings = Object.entries(p.known).filter(([k]) =>
    /尿量|体重|DW|透析|シャント|アクセス|出血|既往/.test(k),
  )
  return (
    <div className="ec-stack">
      <div className="ec-panel">
        <b>導入時の情報</b>
        {p.c.kg != null && <p>体重 {p.c.kg} kg</p>}
        {findings.length ? (
          <Pairs
            rows={findings.map(([k, e]) => [
              k,
              <>
                {e.text}
                <br />
                <small>{stamp(e.at)} 確認</small>
              </>,
            ])}
          />
        ) : (
          <p>透析歴・尿量・アクセスは問診や診察で確認します。</p>
        )}
        <button className="ec-link" onClick={() => go('問診・診察')}>
          問診・診察へ
          <ChevronRight size={14} />
        </button>
      </div>
      <p className="ec-note">
        導入の条件を記録して担当部署へ依頼します。透析開始後の回路管理は担当範囲外です。
      </p>
    </div>
  )
}

export default function ChartOrders({ ctx }: { ctx: ChartView }) {
  const { patient: p, patch, go, tasks, active, locked, order } = ctx
  const details = useRef<HTMLDivElement>(null)
  const review = useRef<HTMLDivElement>(null)
  const form = p.draft
  const isTreat = form.page === '治療'
  const base = isTreat ? 'tx' : 'test'
  const list = isTreat ? [...treatments, ...consults] : tests
  const draft = list.filter((name) => form[base + name] === '1')
  const urgent = form[base + 'urgent'] === '1',
    later = form[base + 'later']
  const setItems = (add: string[], remove: string[] = []) =>
    patch(Object.fromEntries([...add.map((n) => [base + n, '1']), ...remove.map((n) => [base + n, ''])]))
  const latestCr = latestLab(tasks, 'Cr')?.values?.Cr
  const fields = (n: string) => configure(ctx, n)
  const medication = (name: string) => medicationDraft(ctx, 'rx.' + name, categoryChoices(name), form)
  const filled = { ...form }
  // A new result or a modality change may invalidate an unconfirmed choice.
  for (const n of draft)
    for (const [key, , opts] of fields(n)) {
      if (filled[key] && !opts.includes(filled[key])) filled[key] = ''
    }
  const orderDetails = (n: string) => {
    if (n === 'NPPV') return describeNiv(nivDraft(form))
    const detail = fieldsToRecord(fields(n), filled)
    if (medicines.includes(n) && !medication(n).drug?.doses.length) return medication(n).detail
    if (medicines.includes(n))
      return (
        medication(n).detail +
        ' ／ ' +
        (medication(n).drug?.route.includes('持続') ? '開始のみ' : '今回1回のみ')
      )
    return detailOf(detail)
  }
  const firstIssue = draft.flatMap((n) => {
    if (draft.filter((x) => ['NPPV', '酸素投与', '酸素終了', '気道管理'].includes(x)).length > 1)
      return ['呼吸補助の指示は一種類ずつ確定してください。']
    if (n === 'NPPV' && active.some((t) => t.name === n))
      return ['先のNPPV指示が完了してから再設定してください。']
    if (urgentCare[n] && active.some((t) => t.name === n))
      return ['同じ処置を依頼中です。実施状況を確認してください。']
    if (n === '透析') {
      if (p.renalSession || active.some((t) => t.name === '透析'))
        return ['この演習では1患者につき血液浄化1回までです。経過で進行を確認してください。']
      if (filled.uf === 'DWまで' && (!p.c.dryWeight || !p.known.体重と尿量))
        return ['DWと現在体重の問診情報が必要です。確認できない場合は除水目標を再検討してください。']
      const missing = fields(n).filter(([k]) => !filled[k])
      if (missing.length)
        return ['透析条件 ・ ' + missing.map(([, l]) => l).join('、') + 'を選択してください。']
    }
    if (n === '酸素投与' && fields(n).some(([k]) => !filled[k]))
      return ['酸素の簡易設定を選ぶか、デバイスと流量、高流量時はFiO₂を設定してください。']
    if (n === '輸液' && (!filled.ivType || !filled.ivVolume || !filled.ivSpeed))
      return ['詳細設定から輸液製剤・量・速度を選択してください。']
    if (medicines.includes(n) && medication(n).invalid) return [n + ' ・ ' + medication(n).invalid]
    return []
  })[0]
  const submit = () => {
    if (firstIssue || !draft.length || locked) return
    const items: Request[] = draft.map((name) => ({
      name,
      ...(name === 'NPPV' ? { niv: nivDraft(form) } : {}),
      detail: orderDetails(name) || undefined,
      drugId: medicines.includes(name) ? medication(name).drug?.id : undefined,
      urgent,
      delay: spanChoice(later) * 60,
      kind: !isTreat ? 'test' : consults.includes(name) ? 'consult' : 'treat',
    }))
    order(items)
    patch({
      ...Object.fromEntries(
        draft
          .filter((n) => medicines.includes(n))
          .flatMap((n) => ['', '.dose', '.review'].map((suffix) => ['rx.' + n + suffix, ''])),
      ),
      ...Object.fromEntries(draft.map((n) => [base + n, ''])),
      [base + 'urgent']: '',
      [base + 'later']: '',
      page: '経過',
    })
  }
  const options = (names: string[]) => (
    <div className="ec-options">
      {names.map((name) => (
        <Toggle
          key={name}
          name={name}
          selected={draft.includes(name)}
          disabled={locked}
          onToggle={() => (draft.includes(name) ? setItems([], [name]) : setItems([name]))}
        />
      ))}
    </div>
  )
  const selectedExtra = draft.filter((n) => fields(n).length || medicines.includes(n))
  const repeating = draft.filter((n) => active.some((t) => t.name === n))
  const done = draft.filter((n) => tasks.some((t) => t.name === n && t.state === '完了'))
  return (
    <div className="ec-stack ec-orders">
      <div className="ec-stack">
        {!isTreat ? (
          <>
            <Section
              title={
                <>
                  <FlaskConical size={16} />
                  検査セット
                </>
              }
            >
              <div className="ec-wrap">
                {Object.entries(bundles).map(([name, contents]) => (
                  <button
                    key={name}
                    disabled={locked}
                    aria-pressed={contents.every((n) => draft.includes(n))}
                    onClick={() => setItems(contents)}
                  >
                    <Plus size={13} />
                    {name}セット
                  </button>
                ))}
              </div>
              <p className="ec-note">項目をまとめて追加します。明細は個別に外せます。</p>
            </Section>
            <Section title="検体検査">
              {options(
                tests.filter((n) => !imaging.includes(n) && n !== '心電図' && targetedTests[n] == null),
              )}
              {draft.some((n) => panels[n]) && (
                <Fold title="選択中の検査の内訳">
                  <Pairs rows={draft.filter((n) => panels[n]).map((n) => [n, panels[n].join('、')])} />
                </Fold>
              )}
            </Section>
            <Section
              title={
                <>
                  <Scan size={17} />
                  画像・生理検査
                </>
              }
            >
              {options(['心電図', ...imaging])}
              <p className="ec-note">
                撮影部位と条件を詳細設定で選択できます。所見は文章で届き、設定のない部位は「未収載」と表示します。
              </p>
            </Section>
            <Section title="追加検査・穿刺検体">
              {options(Object.keys(targetedTests))}
              <p className="ec-note">
                院内で得られる速報を文章で表示します。未収載の項目は陰性とは判定できません。
              </p>
              {draft.includes('血液ガス') && (
                <p>血液ガスは静脈血の想定です。酸素化はSpO₂と呼吸状態で評価します。</p>
              )}
              {draft.some((n) => samplingProcedures.includes(n)) && (
                <p className="ec-panel ec-warn">
                  穿刺を伴う検査です。適応・禁忌・出血リスクと同意を確認してください。手技の詳細や合併症は演習に含まれません。
                </p>
              )}
            </Section>
          </>
        ) : (
          <>
            <Section
              title={
                <>
                  <HeartPulse size={17} />
                  処置・観察
                </>
              }
            >
              <Infusion ctx={ctx} />
              {options(bedside)}
              <Fold title="緊急処置・専門科連携">
                <p>
                  選択すると担当チームへ実施を依頼します。診療科への相談とは別の指示です。手技の適応・禁忌と必要な搬送を確認してください。
                </p>
                {options(Object.keys(urgentCare))}
                <small>
                  専門科連携は個別用量を省略した演習用の指示です。DKAのK補充管理は腎機能・尿量とKを確認して依頼し、再検を指示してください。実施完了後に効果を評価します。
                </small>
              </Fold>
              {draft.includes('NPPV') && <SupportPanel ctx={ctx} />}
              {draft.includes('尿量測定') && (
                <p className="ec-note">
                  時間尿量を設定した症例で測定を開始します。導尿は別の指示です。測定記録は経過から確認できます。
                </p>
              )}
            </Section>
            <Section
              title={
                <>
                  <Pill size={17} />
                  薬剤
                </>
              }
              action={
                <button className="ec-link" onClick={() => go('問診・診察')}>
                  問診へ
                </button>
              }
            >
              <div className={'ec-panel ' + (!p.known['アレルギー'] ? 'ec-warn' : '')}>
                <p>アレルギー　{p.known['アレルギー']?.text || '未確認'}</p>
                <p>持参薬　{p.known['持参薬']?.text || '未確認'}</p>
                <p>
                  Cr　{latestCr != null ? latestCr + ' mg/dL' : '未確認'}
                  {p.c.past?.Cr != null ? ' （前回 ' + p.c.past.Cr + '）' : ''}
                </p>
              </div>
              <DrugSearch
                disabled={locked}
                choose={(rx) => {
                  const key = 'rx.' + rx.group
                  patch({
                    ['tx' + rx.group]: '1',
                    [key]: drugName(rx),
                    [key + '.dose']: '',
                    [key + '.review']: '',
                  })
                  requestAnimationFrame(() => {
                    const card = details.current?.querySelector<HTMLElement>('[data-rx="' + rx.group + '"]')
                    if (!card) return
                    const fold = card.closest('details')
                    if (fold) fold.open = true
                    ;(fold ?? card).scrollIntoView({ block: 'start' })
                  })
                }}
              />
              {options(medicines)}
              <p className="ec-note">
                分類を選び、詳細設定で薬剤と適応を指定します。電子添文に基づく成人の用量例です。今回の投与・開始のみを依頼します。上限、相互作用、禁忌を網羅せず、実際の診療には使えません。
              </p>
            </Section>
            <Section
              title={
                <>
                  <Droplets size={17} />
                  血液浄化
                </>
              }
            >
              {options(['透析'])}
            </Section>
            <Section
              title={
                <>
                  <Phone size={16} />
                  専門科相談
                </>
              }
            >
              {options(consults)}
              <p className="ec-note">精神科の院内対応はありません。必要に応じて転送を相談します。</p>
            </Section>
          </>
        )}
        {!!selectedExtra.length && (
          <div className="ec-target" ref={details}>
            <Section
              title={
                <>
                  <Stethoscope size={17} />
                  指示の詳細
                </>
              }
            >
              {selectedExtra.map((n) =>
                medicines.includes(n) ? (
                  <Fold
                    key={n}
                    title={n}
                    initial
                    badge={<small>{medication(n).dose ? '選択済み' : '要確認'}</small>}
                  >
                    <div data-rx={n}>
                      <DrugCard
                        ctx={ctx}
                        rxKey={'rx.' + n}
                        choices={categoryChoices(n)}
                        form={form}
                        patch={patch}
                        title="薬剤・適応"
                      />
                    </div>
                  </Fold>
                ) : (
                  <Fold
                    key={n}
                    title={n}
                    initial
                    badge={
                      <small>
                        {fields(n).filter(([k]) => filled[k]).length} / {fields(n).length}
                      </small>
                    }
                  >
                    {n === '透析' && <DialysisSummary ctx={ctx} />}
                    {quick[n] ? (
                      <>
                        <b>簡易設定</b>
                        <div className="ec-wrap">
                          {Object.entries(quick[n]).map(([label, values]) => (
                            <button
                              key={label}
                              disabled={locked}
                              aria-pressed={Object.entries(values).every(([k, v]) => filled[k] === v)}
                              onClick={() => patch(values)}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {n === '透析' && (
                          <>
                            <small>
                              アクセスは患者ごとに確認します。除水量・抗凝固・実施場所も確認してください。
                            </small>
                            <Fields
                              rows={fields(n).filter(([k]) => k === 'access')}
                              form={filled}
                              patch={patch}
                            />
                          </>
                        )}
                        {orderDetails(n) && <div className="ec-panel">{orderDetails(n)}</div>}
                        <Fold title={n + 'の詳細設定'}>
                          <Fields
                            rows={fields(n).filter(([k]) => k !== 'access')}
                            form={filled}
                            patch={patch}
                          />
                        </Fold>
                        <small>
                          演習用の固定例です。患者の状態に合わせて変更し、開始後は再評価してください。
                        </small>
                      </>
                    ) : (
                      <Fields rows={fields(n)} form={filled} patch={patch} />
                    )}
                    {n === '輸液' && <ProductReferences items={[filled.ivType]} />}
                    {n === '透析' && <ProductReferences items={fields(n).map(([id]) => filled[id])} />}
                  </Fold>
                ),
              )}
            </Section>
          </div>
        )}
        {!locked && !!draft.length && (
          <div className="ec-orderbar">
            <b>{draft.length}件選択中</b>
            {!!selectedExtra.length && (
              <button onClick={() => details.current?.scrollIntoView({ block: 'start' })}>詳細設定</button>
            )}
            <button className="ec-main" onClick={() => review.current?.scrollIntoView({ block: 'start' })}>
              確認へ
              <ArrowDown size={14} />
            </button>
          </div>
        )}
      </div>
      <div className="ec-target ec-review" ref={review}>
        <Section
          title={
            <>
              <Check size={16} />
              選択中　{draft.length}件
            </>
          }
          action={
            !!draft.length && (
              <button className="ec-link" onClick={() => setItems([], draft)}>
                選択解除
              </button>
            )
          }
        >
          <div className="ec-panel">
            <b>
              {p.id} ・ {p.c.age}歳 {p.c.sex}性
            </b>
            <p>{draft.join('、') || '依頼する項目を選択してください。'}</p>
            {draft
              .filter((n) => quick[n] || n === 'NPPV')
              .map((n) => (
                <p key={n}>{orderDetails(n)}</p>
              ))}
            {draft
              .filter((n) => medicines.includes(n))
              .map((n) => {
                const rx = medication(n)
                return (
                  rx.drug && (
                    <p key={n}>
                      <strong>
                        {rx.drug.label}　{rx.dose || '用量未選択'}
                      </strong>
                      <br />
                      {rx.drug.route} ・ {rx.drug.indication}
                    </p>
                  )
                )
              })}
            {!!selectedExtra.length && (
              <button
                className="ec-link ec-wide"
                onClick={() => details.current?.scrollIntoView({ block: 'start' })}
              >
                詳細設定へ
                <ChevronRight size={14} />
              </button>
            )}
          </div>
          {!!done.length && (
            <div className="ec-panel ec-warn">
              前回の実施　
              {done
                .map(
                  (n) => n + ' ' + stamp(tasks.filter((t) => t.name === n && t.state === '完了').at(-1)!.at),
                )
                .join('、')}
            </div>
          )}
          {!!repeating.length && (
            <div className="ec-panel ec-warn">
              進行中の依頼があります。{repeating.join('、')}。同じ条件の依頼は重複登録されません。
            </div>
          )}
          <Field
            title="開始予定"
            value={later}
            options={['5分後', '15分後', '30分後', '60分後', '120分後', '240分後']}
            placeholder="今すぐ"
            change={(v) => patch({ [base + 'later']: v })}
          />
          <div className="ec-switch">
            <button aria-pressed={!urgent} onClick={() => patch({ [base + 'urgent']: '' })}>
              通常
            </button>
            <button aria-pressed={urgent} onClick={() => patch({ [base + 'urgent']: '1' })}>
              至急
            </button>
          </div>
          {firstIssue && <div className="ec-panel ec-warn">{firstIssue}</div>}
          <button
            className="ec-main ec-block"
            onClick={submit}
            disabled={locked || !draft.length || !!firstIssue}
          >
            <Check size={16} />
            {draft.length}件の{isTreat ? '指示' : '検査'}を確定
          </button>
        </Section>
      </div>
    </div>
  )
}
