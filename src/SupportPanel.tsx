import { Field, type ChartView } from './chartUi'
import { presets, asFields, describeNiv, nivDraft } from './niv'
export function SupportWarning({ ctx }: { ctx: ChartView }) {
  const latest = ctx.patient.readings[0]?.v
  if (!latest || (latest.gcs >= 14 && latest.sbp >= 90)) return null
  return (
    <p className="ec-panel ec-warn">
      直近の意識または血圧に注意。気道確保の必要性、陽圧による循環への影響を再評価してください。
    </p>
  )
}

export function SupportPanel({ ctx }: { ctx: ChartView }) {
  const { patient: p, patch, locked } = ctx
  const n = nivDraft(p.draft)
  const select = (title: string, key: string, options: number[], v: number) => (
    <Field
      title={title}
      value={String(v)}
      options={options.map(String)}
      disabled={locked}
      change={(value) => {
        if (value) patch(asFields(nivDraft({ ...asFields(n), [key]: value })))
      }}
    />
  )
  return (
    <div className="ec-stack">
      <b>NPPV ・ {p.niv ? '設定変更' : '開始'}</b>
      {p.niv && <small>現在　{p.oxygen}</small>}
      <SupportWarning ctx={ctx} />
      <div className="ec-wrap">
        {Object.entries(presets).map(([label, a]) => (
          <button
            key={label}
            disabled={locked}
            aria-pressed={describeNiv(n) === describeNiv(a)}
            onClick={() => patch(asFields(a))}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="ec-panel">
        {describeNiv(n)}
        {n.mode === 'S/T' && <p>圧補助　{n.ipap - n.epap} cmH₂O</p>}
      </div>
      <details className="ec-fold">
        <summary>換気設定を調整</summary>
        <Field
          title="換気モード"
          options={['CPAP', 'S/T']}
          value={n.mode}
          disabled={locked}
          change={(v) => {
            if (v)
              patch(
                asFields({ ...n, mode: v === 'CPAP' ? 'CPAP' : 'S/T', ipap: Math.max(n.epap + 2, n.ipap) }),
              )
          }}
        />
        {select(
          n.mode === 'CPAP' ? 'CPAP圧（cmH₂O）' : 'EPAP（cmH₂O）',
          'nivE',
          [4, 5, 6, 7, 8, 9, 10, 11, 12],
          n.epap,
        )}
        {n.mode === 'S/T' && (
          <>
            {select(
              'IPAP（cmH₂O）',
              'nivI',
              Array.from({ length: 19 - n.epap }, (_, i) => n.epap + i + 2),
              n.ipap,
            )}
            {select('バックアップ（回/分）', 'nivR', [8, 10, 12, 14, 16, 18, 20], n.rate)}
          </>
        )}
        {select('FiO₂（%）', 'nivO', [21, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100], n.fio)}
        <small>S/TではIPAPとEPAPの差が2以上になるよう調整します。</small>
      </details>
      <small>
        演習用の初期値です。気道保護・嘔吐・循環動態を確認し、開始後は呼吸仕事量、血液ガス、意識を再評価してください。中止は「酸素終了」、切り替えは「酸素投与」で指示します。
      </small>
    </div>
  )
}
