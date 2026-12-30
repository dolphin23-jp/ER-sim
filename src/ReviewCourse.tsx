import type { Patient, Task, Sim } from './model'
import { stamp } from './chartUi'
import { consultMatches } from './cases'
import { timeConcern } from './longitudinal'
import { openItems } from './ward'
import { labUnits } from './casesLabs'
import './reviewCourse.css'

const elapsed = (p: Patient, at: number) => Math.round((at - p.arrival) / 60) + '分'
const observed = (tasks: Task[]) =>
  tasks
    .filter((t) => t.kind === 'test' && t.state === '完了')
    .sort((a, b) => (a.sample ?? a.at) - (b.sample ?? b.at))
const relevant = ['K', '血糖', 'pH', 'pCO₂', '乳酸', 'βヒドロキシ酪酸', 'COHb', '血清浸透圧']
function values(t: Task) {
  return relevant
    .filter((key) => t.values?.[key] != null)
    .map((key) => key + ' ' + t.values![key] + ' ' + (labUnits[key] ?? ''))
    .join('、')
}
function administered(tasks: Task[]) {
  return tasks
    .filter((t) => t.state === '完了' && t.kind === 'treat' && !t.detail?.includes('判断のみ'))
    .sort((a, b) => a.end! - b.end!)
}
export function replaySummary(p: Patient, tasks: Task[]) {
  const rows: Record<string, string> = {}
  const firstExam = p.log.filter((x) => x.text.startsWith('基本診察 ・')).at(-1)
  if (firstExam) rows.基本診察 = elapsed(p, firstExam.at)
  for (const t of administered(tasks)) {
    if (['バイタル再測定', 'モニター'].includes(t.name)) continue
    const key =
      t.drugId === 'potassium-shift'
        ? 'GI療法'
        : t.drugId === 'calcium-protection'
          ? '心筋保護'
          : t.drugId === 'insulin'
            ? 'インスリン'
            : t.name
    rows[key] ??= elapsed(p, t.end!)
  }
  const firstConsult = tasks
    .filter((t) => t.kind === 'consult' && t.state === '完了')
    .sort((a, b) => a.end! - b.end!)[0]
  if (firstConsult) rows.初回相談 = elapsed(p, firstConsult.end!) + ' ' + firstConsult.name
  if (timeConcern(p)) {
    const relevantConsult = tasks
      .filter((t) => t.kind === 'consult' && t.state === '完了' && consultMatches(p.c, t.name))
      .sort((a, b) => a.end! - b.end!)[0]
    if (relevantConsult) rows.関連科の回答 = elapsed(p, relevantConsult.end!) + ' ' + relevantConsult.name
    const move = tasks
      .filter((t) => t.kind === 'transfer' && t.state === '完了' && /手術|転送/.test(t.name))
      .at(-1)
    if (move) rows.手術室等への移送または転送 = elapsed(p, move.end!) + ' ' + move.name
  }
  if (p.plans[0]) rows.初回方針 = elapsed(p, p.plans[0].at) + ' ' + p.plans[0].to
  for (const key of relevant) {
    const series = observed(tasks).filter((t) => t.values?.[key] != null)
    if (series.length) {
      const t = series.at(-1)!
      rows[key + ' 最終報告値'] =
        t.values![key] + ' ' + (labUnits[key] ?? '') + '（採取 ' + elapsed(p, t.sample ?? t.at) + '）'
    }
  }
  if (p.readings[0]) {
    const { v, at } = p.readings[0]
    rows.最終測定 = elapsed(p, at) + '　血圧 ' + v.sbp + '/' + v.dbp + '・SpO₂ ' + v.spo2 + '%'
  }
  rows.担当終了時 = p.status
  return { index: p.index, presentation: p.c.presentation, seed: p.caseSeed, rows }
}
function courseEvents(p: Patient, tasks: Task[]) {
  const events: { at: number; text: string }[] = []
  const add = (at: number | undefined, text: string) => {
    if (at != null) events.push({ at, text })
  }
  for (const t of administered(tasks)) {
    if (['バイタル再測定', 'モニター'].includes(t.name)) continue
    add(t.end, t.name + ' 実施' + (t.detail ? ' ・ ' + t.detail : ''))
  }
  for (const t of tasks) {
    if (t.kind === 'consult' && t.state === '完了') add(t.end, t.name + ' 回答')
    if (t.kind === 'transfer' && t.state === '完了') add(t.end, t.name + ' 完了')
  }
  for (const plan of p.plans) add(plan.at, '方針決定 ・ ' + plan.to)
  for (const note of p.log)
    if (/血液浄化開始の連絡|血液浄化終了の連絡|来院から\d+分|病棟コール|申し送り完了/.test(note.text))
      add(note.at, note.text)
  for (const t of observed(tasks)) {
    if (!values(t) && t.name !== '心電図') continue
    add(t.sample ?? t.at, t.name + ' 採取・測定')
    add(t.report ?? t.end, t.name + ' 報告 ・ ' + (values(t) || t.result) + (t.read ? '' : '（未確認）'))
    if (t.readAt != null) add(t.readAt, t.name + ' 確認')
  }
  return events.sort((a, b) => a.at - b.at)
}
export default function ReviewCourse({ p, tasks, s }: { p: Patient; tasks: Task[]; s: Sim }) {
  const summary = replaySummary(p, tasks)
  const old = s.config.comparison
  const compare =
    old && old.index === p.index && old.seed === p.caseSeed && old.presentation === p.c.presentation
      ? old.rows
      : undefined
  const events = courseEvents(p, tasks)
  const labs = observed(tasks)
  const first = p.plans[0]
  const prior = first?.snapshot?.tests ?? []
  const known = prior
    .filter((t) => t.status === '確認済み')
    .map((t) => tasks.find((q) => q.id === t.id)?.name)
  const later = labs.filter((t) => !prior.some((row) => row.id === t.id && row.status === '確認済み'))
  const remaining = p.handoffItems ?? openItems(p, tasks, p.closedAt ?? s.now)
  const gi = administered(tasks).find((t) => t.drugId === 'potassium-shift')
  const kSeries = labs.filter((t) => t.values?.K != null)
  const k = kSeries.at(-1)?.values?.K
  const oxygen = p.readings[0]
  const concern = timeConcern(p)
  const recheck = (key: string) => {
    const t = labs.find((t) => t.sample != null && t.sample > gi!.end! && t.values?.[key] != null)
    return t
      ? '採取 ' +
          stamp(t.sample!) +
          ' ・ ' +
          t.values![key] +
          ' ' +
          labUnits[key] +
          ' ・ ' +
          (t.readAt != null ? stamp(t.readAt) + '確認' : t.read ? '確認済み' : '未確認')
      : '再検結果なし'
  }
  return (
    <section className="courseReview">
      <h3>判断とその後の経過</h3>
      {first ? (
        <>
          <h4>
            初回方針　{stamp(first.at)} ・ {first.to}
          </h4>
          <p>確認済みの検査　{known.join('、') || 'なし'}</p>
          <p>
            その後に判明・確認、または未読　
            {later.map((t) => t.name + '（' + (t.read ? '確認済み' : '未読') + '）').join('、') || 'なし'}
          </p>
        </>
      ) : (
        <p>初回方針の記録なし</p>
      )}
      {concern && (
        <p className="courseTip">
          {concern}を振り返る。
          <br />
          来院から関連科の回答まで　{summary.rows.関連科の回答 ?? '回答記録なし'}
          <br />
          手術室等への移送・転送　{summary.rows.手術室等への移送または転送 ?? '完了記録なし'}
          <br />
          記録は担当終了時までです。専門治療の開始や最終的な臓器機能は判定していません。
        </p>
      )}
      {(p.c.labs.K >= 6 || gi) && (
        <div className="coursePair">
          <div>
            <h4>呼吸・循環の最終測定</h4>
            {oxygen ? (
              <p>
                {stamp(oxygen.at)}　SpO₂ {oxygen.v.spo2}% ・ RR {oxygen.v.rr} ・ HR {oxygen.v.hr}
                <br />
                {oxygen.oxygen}
              </p>
            ) : (
              '未測定'
            )}
          </div>
          <div>
            <h4>血清Kの報告値</h4>
            <p>{kSeries.length ? kSeries.map((t) => t.values!.K).join(' → ') + ' mEq/L' : '未報告'}</p>
            {k != null && k >= 6 && <b>最終報告でも高値</b>}
          </div>
        </div>
      )}
      {gi && (
        <>
          <h4>GI療法　{stamp(gi.end!)} 実施後の初回再検</h4>
          <p>
            血糖　{recheck('血糖')}
            <br />
            K　{recheck('K')}
          </p>
        </>
      )}
      <h4>{p.handoffItems ? '移管時に引き継いだ事項' : '担当終了時の確認事項'}</h4>
      <p>{remaining.join(' ／ ') || '未完了の依頼・継続指示なし'}</p>
      {events.length > 0 && (
        <details>
          <summary>治療・再検・結果確認の時系列　{events.length}件</summary>
          {events.map((e, i) => (
            <div className="courseEvent" key={i}>
              <time>{stamp(e.at)}</time>
              <span>{e.text}</span>
            </div>
          ))}
        </details>
      )}
      {compare && (
        <>
          <h4>同じ患者の前回との比較</h4>
          <p>来院からの経過時間を表示します。採取・測定のタイミングも合わせて確認してください。</p>
          <div className="courseCompare">
            <b>項目</b>
            <b>前回</b>
            <b>今回</b>
            {[...new Set([...Object.keys(compare), ...Object.keys(summary.rows)])].flatMap((k) =>
              [k, compare[k] || '記録なし', summary.rows[k] || '記録なし'].map((v, j) => (
                <span key={k + j}>{v}</span>
              )),
            )}
          </div>
        </>
      )}
    </section>
  )
}
