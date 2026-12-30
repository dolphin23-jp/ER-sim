import { cases, makeCase } from '../src/cases'
import { layersFor } from '../src/presentations'
import { initial, createShift, advance, act } from '../src/engine'
import { evaluate, sampleLabs } from '../src/trajectory'
import { presets, describeNiv, type NIV } from '../src/niv'
import { delivered } from '../src/physiology'
const seeds = [0, 1, 247, 672123, 7451721, 51775045]
for (const seed of seeds) {
  const rows = cases.flatMap((c, i) => layersFor(c).map((_, j) => makeCase(i, seed, j)))
  const low = rows.filter((c) => c.labs.Na - c.labs.Cl - c.labs['HCO₃⁻'] < -0.001)
  console.log(
    'seed',
    seed,
    low.length,
    [...new Set(low.map((c) => c.number))].join(','),
    rows.filter(
      (c) => Math.abs(c.labs.pH - 6.1 - Math.log10(c.labs['HCO₃⁻'] / (0.03 * c.labs['pCO₂']))) > 0.05,
    ).length,
  )
}
function run(id: number, mode: string, alt = false, until?: number) {
  const s = createShift({
    ...initial,
    scenario: '個別',
    caseIndex: id - 1,
    presentation: alt ? layersFor(cases[id - 1]).length - 1 : 0,
    stop: false,
    caseSeed: 0,
    hours: 8,
  })
  const p = s.patients[0]
  const order = (name: string, drugId?: string, detail?: string, niv?: NIV) => {
    act(s, { type: 'order', pid: p.id, items: [{ kind: 'treat', name, drugId, detail, niv }] })
    const t = s.tasks.at(-1)!
    advance(s, t.end! - s.now)
    if (t.state !== '完了') throw Error(name)
  }
  if (mode === 'CTRX') order('抗菌薬', 'ceftriaxone', '点滴静注')
  if (mode === 'AZM') order('抗菌薬', 'azithromycin', '経口')
  if (mode === 'oxygen') order('酸素投与', undefined, 'デバイス リザーバーマスク ／ 流量 12 L/分')
  if (mode === 'niv') order('NPPV', undefined, describeNiv(presets.換気補助重視), presets.換気補助重視)
  if (mode === 'insulin') order('糖補正', 'insulin', '判断のみ記録')
  if (mode === 'GI') order('電解質補正', 'potassium-shift', '判断のみ記録')
  if (mode === 'glucose') order('糖補正', 'glucose')
  if (mode === 'Ca' || mode === 'Ca+GI' || mode === 'Ca+GI+HD')
    order('電解質補正', 'calcium-protection', '実施・心筋保護')
  if (mode.startsWith('Ca+GI')) order('電解質補正', 'potassium-shift', '実施・GI療法')
  if (mode === 'Ca+GI+HD')
    order('透析', undefined, '方式 HD ／ アクセス 新規カテーテル ／ 時間 4時間 ／ 目標除水量 除水なし')
  if (mode === '胸腔減圧+ドレーン' || mode === '胸腔減圧') order('緊急胸腔減圧')
  if (mode === '胸腔減圧+ドレーン') order('胸腔ドレナージ')
  if (mode === '髄膜炎初期治療') order('専門科連携・髄膜炎初期抗菌薬')
  if (mode === 'LVFX静注+酸素') {
    order('酸素投与', undefined, 'マスク 6 L/分')
    order('専門科連携・レボフロキサシン静注')
  }
  if (mode.startsWith('補液')) {
    order('輸液', undefined, '輸液製剤 乳酸リンゲル液 ／ 量 1000 mL ／ 速度 500 mL/h')
    if (mode.includes('CTRX')) order('抗菌薬', 'ceftriaxone', '点滴静注')
    if (mode.includes('減圧')) order(id === 31 ? '胆道ドレナージ' : '緊急尿路減圧')
    if (mode.includes('持続'))
      order('糖補正', 'insulin', mode.includes('糖調整') ? '持続開始・糖併用を調整' : '持続開始・糖併用なし')
  }
  if (mode.includes('K補充')) order('専門科連携・DKAのK補充管理')
  const min = until ?? ([150, 163, 732].includes(id) ? 60 : id === 729 ? 15 : 180)
  advance(s, p.arrival + min * 60 - s.now)
  const now = p.closedAt ?? s.now
  const v = delivered(p, now)
  const r = evaluate(p, now, s.tasks, v)
  const l = sampleLabs(
    p,
    now,
    s.tasks,
    ['血糖', 'K', 'pH', 'pCO₂', 'WBC', '乳酸', 'Na', 'Cl', 'HCO₃⁻', 'AG', 'βヒドロキシ酪酸'],
    v,
  )
  console.log(
    id,
    alt ? '複合' : '標準',
    mode,
    (now - p.arrival) / 60,
    p.status,
    p.v.sbp,
    p.v.hr,
    p.v.rr,
    p.v.spo2,
    p.v.gcs,
    p.v.temp,
    l.血糖,
    l.K,
    l.pH,
    l['pCO₂'],
    l.WBC,
    l.乳酸,
    r.antibiotic.toFixed(2),
    l.Na,
    l.Cl,
    l['HCO₃⁻'],
    l.AG,
    l['βヒドロキシ酪酸'] ?? '-',
  )
}
for (const id of [1, 23, 31, 156, 178, 736])
  for (const mode of ['none', 'CTRX', ...(id === 156 ? ['AZM'] : [])]) run(id, mode)
for (const id of [150, 163, 732])
  for (const mode of ['none', 'oxygen', 'niv']) {
    run(id, mode)
    if (id !== 163) run(id, mode, true)
  }
for (const id of [17, 27, 729])
  for (const mode of ['none', id === 17 ? 'GI' : id === 27 ? 'insulin' : 'glucose']) run(id, mode)

for (const min of [10, 60, 120, 240])
  for (const mode of ['Ca', 'Ca+GI', 'Ca+GI+HD']) run(17, mode, false, min)
for (const id of [27, 99, 562, 564])
  for (const min of [60, 180, 300])
    for (const mode of ['補液', '補液+持続+糖調整', '補液+持続']) run(id, mode, false, min)
for (const id of [23, 31, 736]) for (const mode of ['補液+CTRX', '補液+CTRX+減圧']) run(id, mode)
for (const mode of ['胸腔減圧', '胸腔減圧+ドレーン']) run(163, mode)
run(178, '髄膜炎初期治療')
run(156, 'LVFX静注+酸素')
for (const mode of ['補液+持続+糖調整', '補液+持続+糖調整+K補充']) run(27, mode, false, 460)
