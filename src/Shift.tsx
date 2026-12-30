import ReviewCourse from './ReviewCourse'
import { topics } from './topics'
import { cases } from './cases'
import Trends from './Trends'
import { useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  Bell,
  BedDouble,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Clock3,
  FileText,
  Footprints,
  Home,
  Hospital,
  Map as MapIcon,
  Menu,
  Pause,
  Play,
  SkipForward,
  Stethoscope,
  Users,
  X,
} from 'lucide-react'
import MapView from './Map'
import Chart from './Chart'
import { isClosed, places, time, type Sim, type Patient, type Action, type Place } from './model'
import { advance, available, pauseDoctor, pending } from './engine'
import { days, Logo, seasons } from './Setup'
import { stamp } from './chartUi'
import { openItems } from './ward'
import { labUnits } from './cases'
import type { Task } from './model'

function remaining(sec: number) {
  const mins = Math.max(0, Math.ceil(sec / 60))
  return mins >= 60 ? Math.floor(mins / 60) + '時間' + (mins % 60) + '分' : mins + '分'
}
function taskSummary(s: Sim, p: Patient) {
  const active = s.tasks.filter((t) => t.pid === p.id && pending(t))
  const t = active.find((t) => t.reason) ?? active[0]
  const unread = s.tasks.filter((t) => t.pid === p.id && t.kind === 'test' && t.state === '完了' && !t.read)
  if (p.status === '搬送中') return '到着予定 ' + time(p.arrival)
  if (p.wardAlert) return '病棟からの連絡あり'
  if (p.status === '引継待ち') return 'ユニット受諾待ち'
  if (t) return t.name + ' ・ ' + (t.reason ?? t.state)
  if (unread.length) return '未確認の検査 ' + unread.length + '件'
  if (p.dialysisAt) return '血液浄化 準備中 ・ ' + time(p.dialysisAt) + ' 予定'
  if (p.dialysisEnd && s.now < p.dialysisEnd) return '血液浄化中 ・ ' + time(p.dialysisEnd) + ' 終了予定'
  if (p.recheck) return '再評価予定 ' + time(p.recheck)
  return p.known['基本診察'] ? '診察済み' : p.status === '入院中' ? '入院中' : '診察待ち'
}
type Open = (id: string, page?: string) => void
function PatientList({ sim, list, open, title }: { sim: Sim; list: Patient[]; open: Open; title: string }) {
  return (
    <section className="roster">
      <div className="spread">
        <h3>{title}</h3>
        <small>{list.length}名</small>
      </div>
      {list.length === 0 && <p className="subtle">現在の担当患者はいません</p>}
      {list.map((p) => {
        const r = p.readings[0],
          v = r?.v
        return (
          <button
            className="patientrow"
            aria-pressed={sim.focus === p.id}
            key={p.id}
            onClick={() => open(p.id)}
          >
            <div className="spread">
              <b>{p.id}</b>
              <span>{p.status === '搬送中' ? '搬送中' : places[p.place]}</span>
              {!!p.triage && <i className={'level l' + p.triage}>L{p.triage}</i>}
            </div>
            <strong>
              {p.c.age}歳 {p.c.sex}性　{p.c.chief}
            </strong>
            {v && (
              <small>
                {v.sbp}/{v.dbp}　HR {v.hr}　SpO₂ {v.spo2}%　{time(r.at)}
              </small>
            )}
            <div className={'spread reason ' + (p.wardAlert ? 'hot' : '')}>
              {taskSummary(sim, p)}
              <ChevronRight size={15} />
            </div>
            {p.bed === 'ward' &&
              openItems(p, sim.tasks, sim.now).map((line) => (
                <small
                  key={line}
                  style={{ display: 'block', whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                >
                  {line}
                </small>
              ))}
          </button>
        )
      })}
    </section>
  )
}
function Resource({ s }: { s: Sim }) {
  return (
    <div className="resource pane">
      <div className="spread">
        <h2>人員と検査設備</h2>
        <span className="badge">院内 {time(s.now)}</span>
      </div>
      <section className="roomstatus">
        {(['ct', 'mri', 'xr'] as const).map((id, n) => {
          const label = ['CT', 'MRI', 'X線'][n],
            task = s.tasks.find((t) => t.name === label && ['移動中', '実施中'].includes(t.state))
          const q = s.tasks.filter((t) => t.name === label && t.state === '待機')
          const inUse = s.now < s.blockedUntil && id === 'mri'
          return (
            <div key={id}>
              <b>{places[id]}</b>
              <strong>{inUse ? '撮影中' : task ? task.state : '空室'}</strong>
              <small>{q.length ? '待ち ' + q.length + '名' : '待ちなし'}</small>
            </div>
          )
        })}
      </section>
      {s.staff.map((w) => {
        const task = s.tasks.find((t) => t.id === w.task),
          rt = w.id === 'RT' && s.blockedUntil > s.now
        return (
          <div key={w.id} className="staffline">
            <span>
              <b>
                {w.role} {w.role === '看護師' ? w.id.slice(-1) : ''}
              </b>
              <small>
                {places[w.place]}
                {w.arrive > s.now ? 'へ移動中' : ''}
              </small>
            </span>
            <span className={rt || task ? 'amber' : ''}>
              {rt ? 'MRI撮影中' : task ? task.pid + ' ' + task.name : w.id === 'CE' ? '呼出待機' : '対応可能'}
            </span>
            <small>
              {rt ? remaining(s.blockedUntil - s.now) : task?.end ? '約' + remaining(task.end - s.now) : ''}
            </small>
          </div>
        )
      })}
      <h3>待機している作業</h3>
      {s.tasks
        .filter((t) => t.state === '待機')
        .map((t) => (
          <div className="spread line" key={t.id}>
            <b>
              {t.pid}　{t.name}
            </b>
            <span>{t.reason || t.state}</span>
          </div>
        ))}
      {!s.tasks.some((t) => t.state === '待機') && <p className="subtle">待機中の作業はありません</p>}
    </div>
  )
}
function DecisionHistory({ p, tasks }: { p: Patient; tasks: Task[] }) {
  const [view, select] = useState('end')
  const point = p.plans[Number(view)]?.snapshot
  const reading = point ? point.reading : p.readings[0]
  const v = reading?.v
  const known = point?.known ?? p.known
  const diagnoses = point?.diagnoses ?? p.diagnoses
  const tests =
    point?.tests ??
    tasks
      .filter((t) => t.kind === 'test' && t.state !== '取消')
      .map((t) => ({ id: t.id, status: t.state !== '完了' ? '未報告' : t.read ? '確認済み' : '未確認' }))
  return (
    <section className="decision">
      <h3>判断時の情報</h3>
      <select aria-label="振り返る時点" value={view} onChange={(e) => select(e.target.value)}>
        <option value="end">当直終了時</option>
        {p.plans.map(
          (plan, i) =>
            plan.snapshot && (
              <option value={i} key={i}>
                {stamp(plan.at)}　{plan.to}　指示 {i + 1}
              </option>
            ),
        )}
      </select>
      <p>登録診断　{diagnoses.map((d) => d.name + '（' + d.certainty + '）').join('、') || '未登録'}</p>
      {reading && v && (
        <p>
          {stamp(reading.at)} の測定　血圧 {v.sbp}/{v.dbp}　HR {v.hr}　RR {v.rr}　SpO₂ {v.spo2}%　{v.temp}
          ℃　GCS {v.gcs}
        </p>
      )}
      <details key={'exam' + view}>
        <summary>問診・診察　{Object.keys(known).length}件</summary>
        {Object.entries(known).map(([name, entry]) => (
          <p key={name}>
            <b>
              {stamp(entry.at)}　{name}
            </b>
            <br />
            {entry.text}
          </p>
        ))}
      </details>
      <details key={'tests' + view}>
        <summary>依頼した検査　{tests.length}件</summary>
        {tests.map(({ id, status }) => {
          const t = tasks.find((item) => item.id === id)
          if (!t) return null
          const reported = status !== '未報告'
          return (
            <div className="line" key={id}>
              <b>
                {t.name}　{status}
              </b>
              <p>
                {stamp(t.at)} 依頼{reported && t.report != null ? '　' + stamp(t.report) + ' 報告' : ''}
              </p>
              {reported && (
                <p>
                  {t.values
                    ? Object.entries(t.values)
                        .map(([k, value]) => k + ' ' + value + ' ' + (labUnits[k] || ''))
                        .join('、')
                    : t.result}
                </p>
              )}
            </div>
          )
        })}
      </details>
    </section>
  )
}
export function Review({
  s,
  home,
  retry,
  compare,
}: {
  s: Sim
  home: () => void
  retry: (p: Patient) => void
  compare: (i: number) => void
}) {
  const [chosen, set] = useState(s.patients[0].id)
  const p = s.patients.find((x) => x.id === chosen)!,
    tasks = s.tasks.filter((t) => t.pid === p.id)
  const unresolved = tasks.filter((t) => pending(t) || (t.kind === 'test' && t.state === '完了' && !t.read))
  const result = p.plans.at(-1)
  return (
    <div className="reviewShell">
      <header className="landingbar">
        <Logo />
        <button className="outline" onClick={home}>
          <Home size={17} />
          勤務設定へ
        </button>
      </header>
      <main className="review">
        <div className="kicker">
          <span /> SHIFT REVIEW
        </div>
        <h1>当直の振り返り</h1>
        <p className="subtle">
          {s.config.specialty}　{time(s.config.scenario === '演習' ? 81360 : s.config.start * 3600)} 〜{' '}
          {s.now >= 86400 ? '翌 ' : ''}
          {time(s.now)}
        </p>
        <div className="summarygrid">
          {['診療対象', '帰宅', '入院・移管', '申し送り'].map((x, i) => (
            <section key={x}>
              <small>{x}</small>
              <strong>
                {
                  s.patients.filter(
                    (q) =>
                      [
                        true,
                        q.status === '帰宅',
                        ['入院中', '移管済', '引継待ち'].includes(q.status),
                        !isClosed(q),
                      ][i],
                  ).length
                }
                <small> 名</small>
              </strong>
            </section>
          ))}
        </div>
        <div className="reviewgrid">
          <aside>
            {s.patients.map((q) => (
              <button
                key={q.id}
                onClick={() => set(q.id)}
                className="patientrow"
                aria-pressed={chosen === q.id}
              >
                <div className="spread">
                  <b>{q.id}</b>
                  <span>{q.status}</span>
                </div>
                <strong>
                  {q.c.age}歳 {q.c.sex}性　{q.c.chief}
                </strong>
              </button>
            ))}
          </aside>
          <article className="pane" key={p.id}>
            <div className="spread">
              <h2>
                {p.id}　{p.c.chief}
              </h2>
              <span className="badge">{p.status}</span>
            </div>
            <h3>症例設定上の診断</h3>
            <p className="reviewDx">{p.c.dx}</p>
            {p.status === '死亡' && (
              <p>
                演習条件で危機的な状態が持続しました。時刻・転帰は実際の予後や診療の正誤を示すものではありません。
              </p>
            )}
            {p.c.problems && (
              <>
                <h3>併せて評価するプロブレム</h3>
                <ul>
                  {p.c.problems.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                <p className="subtle">処置後に改善した所見と残った所見を、問題ごとに振り返りましょう。</p>
              </>
            )}
            <p className="subtle">
              症例 {String(p.index + 1).padStart(3, '0')}　{p.c.presentation ?? '標準経過'}
            </p>
            {p.caseSeed != null && (
              <button className="outline" onClick={() => retry(p)}>
                <BookOpen size={17} />
                この患者で再演習
              </button>
            )}
            <h3>登録した診断</h3>
            <p>
              {p.diagnoses.map((d) => d.name + '（' + d.role + '・' + d.certainty + '）').join('、') ||
                '未登録'}
            </p>
            <h3>転帰と申し送り</h3>
            <p>{p.followup || p.status + ' ・ 次の担当へ継続診療を依頼'}</p>
            {result && (
              <details open>
                <summary>最終方針　{result.to}</summary>
                {Object.entries(result.fields)
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="line">
                      <b>{k}　</b>
                      {v}
                    </div>
                  ))}
              </details>
            )}
            {unresolved.length > 0 && (
              <p className="caution">
                未完了・未確認　
                {unresolved
                  .map((t) => t.name + '（' + (t.state === '完了' ? '結果未読' : t.state) + '）')
                  .join('、')}
              </p>
            )}
            <section className="teaching">
              <h3>振り返りの視点</h3>
              <p>{p.c.review}</p>
              {p.c.labs.K >= 6 && (
                <p>
                  心筋保護・細胞内移動・体外除去を区別し、心電図、K再上昇と遅発性低血糖の確認時刻を振り返ってください。
                </p>
              )}
              {/糖尿病性ケト|正常血糖ケト|劇症1型/.test(p.c.dx) && (
                <p>
                  血糖、血中ケトン、K、pHとHCO₃⁻を比較。血糖低下だけで治療終了を判断していないか確認してください。
                </p>
              )}
              {p.c.effects.includes('抗菌薬') && (
                <p>
                  疑った感染巣・病原体、抗菌薬の経路と実施時刻、感染源を制御する処置の必要性を確認してください。
                </p>
              )}
              {tasks.some((t) => t.name === '透析' && t.state === '完了') && (
                <p>
                  {p.dialysisStart != null
                    ? stamp(p.dialysisStart) + 'に担当部署で開始。'
                    : '条件指示後、担当中に開始確認なし。'}
                  開始までの待機中に何を再評価しましたか。
                </p>
              )}
              {tasks.some(
                (t) =>
                  t.drugId &&
                  t.state === '完了' &&
                  !t.detail?.includes('判断のみ記録') &&
                  !tasks.some(
                    (q) =>
                      q.kind === 'ask' && q.name === 'アレルギー' && q.state === '完了' && q.end! <= t.at,
                  ),
              ) && (
                <p>
                  薬剤依頼時に過敏歴が未確認の記録があります。緊急性を踏まえて、確認できた時点を振り返りましょう。
                </p>
              )}
              {tasks.some((t) => t.drugId && t.detail?.includes('判断のみ記録')) && (
                <p>「判断のみ記録」の指示では投与も薬効の計算も行いません。</p>
              )}
              {p.c.labs.血糖 < 60 &&
                tasks.some(
                  (t) =>
                    t.drugId === 'glucose' &&
                    t.state === '完了' &&
                    !tasks.some(
                      (test) =>
                        test.kind === 'test' &&
                        test.state === '完了' &&
                        test.values?.血糖 != null &&
                        test.sample! > t.end!,
                    ),
                ) && (
                  <p>
                    ブドウ糖の投与後、血糖の再検結果がありません。意識の改善と再発のリスクを分けて考えましょう。
                  </p>
                )}
              <p>生活背景　{p.c.social}</p>
              {!p.known['基本診察'] && (
                <p>基本診察の記録がありません。診察できた時点と優先した対応を確認しましょう。</p>
              )}
            </section>
            {topics
              .filter((t) => t.ids.includes(p.index + 1))
              .map((t) => (
                <details className="compare" key={t.name}>
                  <summary>関連症例と比較　{t.name}</summary>
                  <p>{t.question}</p>
                  <div className="librows">
                    {t.ids
                      .filter((n) => n !== p.index + 1)
                      .map((n) => {
                        const c = cases[n - 1]
                        return (
                          <button key={n} onClick={() => compare(n - 1)}>
                            <small>{String(n).padStart(3, '0')}</small>
                            <span>
                              {c.chief}
                              <small>
                                {c.age}歳 {c.sex}性　{c.route}
                              </small>
                            </span>
                            <ChevronRight size={15} />
                          </button>
                        )
                      })}
                  </div>
                </details>
              ))}
            <Trends patient={p} tasks={tasks} />
            <ReviewCourse p={p} tasks={tasks} s={s} />
            <DecisionHistory p={p} tasks={tasks} />
            <h3>診療時の記録</h3>
            {[...p.log].reverse().map((l, i) => (
              <div className="timeline" key={i}>
                <time>{time(l.at)}</time>
                <span>{l.text}</span>
              </div>
            ))}
          </article>
        </div>
      </main>
    </div>
  )
}
type ShiftProps = {
  sim: Sim
  update: () => void
  send: (a: Action) => void
  home: () => void
  help: () => void
  warning: string
}
const tabs = [
  ['map', 'マップ', MapIcon],
  ['patients', '患者一覧', Users],
  ['chart', 'カルテ', FileText],
  ['ward', '病棟', BedDouble],
  ['notice', '通知', Bell],
] as const
type Tab = (typeof tabs)[number][0]
export default function Shift({ sim: s, update, send, home, help, warning }: ShiftProps) {
  const [tab, tabTo] = useState<Tab>('map'),
    [overlay, popup] = useState<'menu' | 'end' | 'resources' | null>(null)
  const [selected, choose] = useState<Place | undefined>(),
    [resumeSpeed, rate] = useState(1)
  const active = s.patients.filter((p) => !isClosed(p))
  const er = active.filter((p) => p.bed !== 'ward'),
    ward = active.filter((p) => p.bed === 'ward')
  const p = s.patients.find((x) => x.id === s.focus) ?? s.patients[0]
  const place = selected ?? p.place
  const here = active.filter((q) => q.place === place)
  const q = here.find((a) => a.id === s.focus) ?? here[0]
  const unread = s.notices.filter((n) => !n.read)
  const doctor = s.staff[0],
    job = s.tasks.find((t) => t.id === doctor.task)
  const held = s.tasks.filter((t) => t.state === '保留')
  const onPause = () => {
    s.speed = 0
    s.stopReason = ''
    update()
  }
  const open: Open = (id, page) => {
    s.focus = id
    const target = s.patients.find((x) => x.id === id)!
    if (page) target.draft.page = page
    choose(undefined)
    tabTo('chart')
    popup(null)
    update()
  }
  function change(t: Tab) {
    tabTo(t)
    if (t === 'map') choose(undefined)
    update()
  }
  function myShift() {
    return (
      <div className="personnel">
        <div className="spread">
          <span>
            <Stethoscope size={18} />
            当直医
          </span>
          <span className="doctor">
            {job ? job.pid + ' ' + job.name + ' ・ ' + job.state : places[doctor.place] + 'で待機'}
          </span>
          {job && ['move', 'exam', 'ask'].includes(job.kind) && (
            <button
              className="textbtn"
              onClick={() => {
                pauseDoctor(s)
                update()
              }}
            >
              保留
            </button>
          )}
        </div>
        {held.map((t) => (
          <button key={t.id} className="held" onClick={() => send({ type: 'resume', id: t.id, pid: t.pid })}>
            {t.pid}　{t.name} を再開
            <Play size={14} />
          </button>
        ))}
      </div>
    )
  }
  const progress =
    (s.now - (s.config.scenario === '演習' ? 81360 : s.config.start * 3600)) /
    (s.end - (s.config.scenario === '演習' ? 81360 : s.config.start * 3600))
  function speed(v: number, selectOnly = false) {
    if (selectOnly && !s.speed) {
      // Changing the next playback rate must not release a manual or urgent pause.
      rate(v)
      return
    }
    s.speed = v
    s.stopReason = ''
    if (v) rate(v)
    update()
  }
  function menu() {
    onPause()
    popup('menu')
  }
  function map() {
    return (
      <div className="mapPane">
        <div className="maphead spread">
          <h2>
            <Hospital size={18} />
            救急外来
          </h2>
          <button className="outline compact" onClick={() => popup('resources')}>
            <Activity size={16} />
            稼働状況
          </button>
        </div>
        <MapView
          sim={s}
          selected={place}
          onPatient={open}
          onPlace={(loc) => {
            choose(loc)
            const patient = active.find((a) => a.place === loc)
            if (patient) s.focus = patient.id
            update()
          }}
        />
        <div className="selectedCard">
          <div className="spread">
            <b>{places[place]}</b>
            <button
              className="textbtn"
              disabled={!active.length || (doctor.place === place && !job)}
              onClick={() =>
                send({
                  type: 'order',
                  pid: (q ?? active[0] ?? p).id,
                  items: [{ kind: 'move', name: places[place] + 'へ移動', destination: place, urgent: true }],
                })
              }
            >
              <Footprints size={16} />
              {doctor.place === place && !job
                ? '現在地'
                : job && ['move', 'exam', 'ask'].includes(job.kind)
                  ? '保留して移動'
                  : 'ここへ移動'}
            </button>
          </div>
          {here.length > 1 && (
            <div className="btnrow">
              {here.map((a) => (
                <button
                  className={q.id === a.id ? 'primary' : 'outline'}
                  key={a.id}
                  onClick={() => {
                    s.focus = a.id
                    update()
                  }}
                >
                  {a.id}
                </button>
              ))}
            </div>
          )}
          {q ? (
            <>
              {q.readings[0] && (
                <div className="quickvitals">
                  <span>
                    血圧{' '}
                    <b>
                      {q.readings[0].v.sbp}/{q.readings[0].v.dbp}
                    </b>
                  </span>
                  <span>
                    HR <b>{q.readings[0].v.hr}</b>
                  </span>
                  <span>
                    SpO₂ <b>{q.readings[0].v.spo2}%</b>
                  </span>
                  <span>{time(q.readings[0].at)} 測定</span>
                </div>
              )}
              <div className="picked">
                <div>
                  <strong>
                    {q.id}　{q.c.age}歳 {q.c.sex}性　{q.c.chief}
                  </strong>
                  <small>{taskSummary(s, q)}</small>
                </div>
                <div className="btnrow">
                  {available(q) && (
                    <button
                      className="outline"
                      onClick={() => {
                        if (
                          !q.known['基本診察'] &&
                          !s.tasks.some((t) => t.pid === q.id && t.name === '基本診察' && pending(t))
                        )
                          send({ type: 'order', pid: q.id, items: [{ kind: 'exam', name: '基本診察' }] })
                        open(q.id, '問診・診察')
                      }}
                    >
                      <Stethoscope size={16} />
                      {q.known['基本診察'] ? '追加診察' : '診察する'}
                    </button>
                  )}
                  <button className="primary" onClick={() => open(q.id)}>
                    カルテ <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p className="subtle">
              {place === 'mri' && s.blockedUntil > s.now
                ? '放射線技師が撮影中'
                : s.staff
                    .filter((w) => w.place === place)
                    .map((w) => w.role)
                    .join(' ・ ') || '患者はいません'}
            </p>
          )}
        </div>
        {myShift()}
        <div className="equiprow">
          {['CT', 'MRI', 'X線'].map((test, j) => {
            const using = s.tasks.find((t) => t.name === test && ['移動中', '実施中'].includes(t.state))
            const waiting = s.tasks.filter((t) => t.name === test && t.state === '待機').length
            return (
              <button key={j} onClick={() => popup('resources')}>
                <b>{test}</b>
                <span className={using || (j === 1 && s.now < s.blockedUntil) ? 'amber' : ''}>
                  {using ? using.state : j === 1 && s.now < s.blockedUntil ? '撮影中' : '空き'}
                </span>
                {waiting > 0 && <small>{waiting}名待ち</small>}
              </button>
            )
          })}
        </div>
        <div className="mapRoster">
          <div className="spread">
            <h3>救急外来　{er.length}名</h3>
            <button className="textbtn" onClick={() => change('patients')}>
              一覧へ
              <ChevronRight size={15} />
            </button>
          </div>
          {er.slice(0, 5).map((x) => (
            <button className="onDeck" key={x.id} onClick={() => open(x.id)}>
              <strong>{x.id}</strong>
              <span>
                {x.c.age}歳 {x.c.sex}性　{x.c.chief}
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
          {!er.length && <small>待機中 ・ 「次へ」で時間を進められます</small>}
        </div>
      </div>
    )
  }
  function messages() {
    return (
      <section className="pane">
        <div className="spread">
          <h2>通知履歴</h2>
          <button
            className="textbtn"
            onClick={() => {
              s.notices.forEach((n) => (n.read = true))
              update()
            }}
          >
            すべて既読
          </button>
        </div>
        {s.notices.length === 0 && <p className="subtle">新しい通知はありません</p>}
        {s.notices.map((n) => (
          <button
            className={'noticeRow' + (n.read ? ' read' : '')}
            key={n.id}
            onClick={() => {
              n.read = true
              open(n.pid, n.text.includes('結果を受信') ? '検査' : '要約')
            }}
          >
            <time>{time(n.at)}</time>
            <span>
              <b>{n.pid}</b> {n.urgent && <b className="hot">要確認</b>}
              <br />
              {n.text}
            </span>
            <ChevronRight size={17} />
          </button>
        ))}
      </section>
    )
  }
  const content =
    tab === 'map' ? (
      map()
    ) : tab === 'chart' ? (
      <Chart sim={s} patient={p} send={send} />
    ) : tab === 'notice' ? (
      messages()
    ) : tab === 'ward' ? (
      <div className="pane">
        <PatientList sim={s} list={ward} title="担当病棟" open={open} />
        <p className="subtle">一般病棟と、まだ引き継ぎが完了していないユニットの患者を表示します。</p>
      </div>
    ) : (
      <div className="pane">
        <PatientList sim={s} list={er} title="救急外来" open={open} />
        <PatientList sim={s} list={ward} title="担当病棟" open={open} />
        {s.patients.some(isClosed) && (
          <details>
            <summary>担当終了</summary>
            {s.patients.filter(isClosed).map((t) => (
              <button key={t.id} className="noticeRow" onClick={() => open(t.id, '経過')}>
                {t.id}
                <b>{t.c.chief}</b>
                {t.status}
              </button>
            ))}
          </details>
        )}
      </div>
    )
  function modal(title: string, children: ReactNode) {
    return (
      <div className="scrim" onClick={() => popup(null)}>
        <section
          className="dialog"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="spread">
            <h2>{title}</h2>
            <button className="iconbtn" aria-label="閉じる" onClick={() => popup(null)}>
              <X />
            </button>
          </div>
          {children}
        </section>
      </div>
    )
  }
  const last = unread.find((n) => n.urgent) ?? unread[0]
  return (
    <div className="shift">
      <header className="shiftbar">
        <div className="shiftbrand">
          <Logo />
          <span>{s.config.specialty}</span>
        </div>
        <div className="clock">
          <span>
            {seasons[s.config.season - 1]}・{days[(s.config.day + Math.floor(s.now / 86400)) % 7]}
          </span>
          <b>
            {time(s.now)}
            <small>:{String(s.now % 60).padStart(2, '0')}</small>
          </b>
          <span className="lefttime">残り {remaining(s.end - s.now)}</span>
        </div>
        <div className="timeControls">
          <button
            className="iconbtn"
            aria-label={s.speed ? '一時停止' : '再生'}
            onClick={() => speed(s.speed ? 0 : resumeSpeed)}
          >
            {s.speed ? <Pause fill="currentColor" size={16} /> : <Play fill="currentColor" size={16} />}
          </button>
          <select
            aria-label="時間の速さ"
            value={s.speed || resumeSpeed}
            onChange={(e) => speed(+e.target.value, true)}
          >
            {[1, 2, 5, 10, 30, 60, 120, 300].map((n) => (
              <option key={n} value={n}>
                ×{n}
              </option>
            ))}
          </select>
          <button
            title="次のイベントまで進めて停止"
            onClick={() => {
              advance(s, s.end - s.now, true)
              update()
            }}
          >
            <SkipForward fill="currentColor" size={15} />
            次へ
          </button>
          <button className="iconbtn" aria-label="当直メニュー" onClick={menu}>
            <Menu size={21} />
          </button>
        </div>
        <i style={{ width: progress * 100 + '%' }} />
      </header>
      <div className="ribbon">
        <span className={!s.speed ? 'paused' : ''}>
          <Clock3 size={14} />
          {s.speed ? '進行中' : '停止中'}
        </span>
        {warning ? (
          <span className="hot">{warning}</span>
        ) : last ? (
          <button
            className={last.urgent ? 'hot' : ''}
            onClick={() => {
              last.read = true
              open(last.pid, last.text.includes('結果を受信') ? '検査' : '要約')
            }}
          >
            <Bell size={15} />
            <span>
              {time(last.at)}　{last.pid}　{last.text}
            </span>
            <ChevronRight size={15} />
          </button>
        ) : (
          <span>{s.stopReason || '次へ → 作業完了・通知まで進めて停止'}</span>
        )}
      </div>
      <div className="shiftMain">
        <aside className="mainrail">
          <PatientList sim={s} list={er} title="救急外来" open={open} />
          <PatientList sim={s} list={ward} title="担当病棟" open={open} />
          <button className="outline railbtn" onClick={() => popup('resources')}>
            <Activity size={16} />
            スタッフ・設備
          </button>
          {tab !== 'map' && myShift()}
        </aside>
        <div className={'tabcontent ' + tab} key={tab}>
          {content}
        </div>
      </div>
      <nav className="bottomnav" aria-label="当直画面">
        {tabs.map(([id, label, Icon]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => change(id)}>
            <Icon size={20} />
            {label}
            {id === 'notice' && unread.length > 0 && <i>{unread.length}</i>}
            {id === 'ward' && ward.some((q) => q.wardAlert) && <i>!</i>}
          </button>
        ))}
      </nav>
      {overlay === 'resources' && modal('稼働状況', <Resource s={s} />)}
      {overlay === 'menu' &&
        modal(
          '当直メニュー',
          <div className="menuopts">
            <small>
              {s.config.specialty}　{seasons[s.config.season - 1]}の{days[s.config.day]}曜日　勤務終了{' '}
              {time(s.end)}
            </small>
            <label className="switchrow">
              <input
                type="checkbox"
                checked={s.config.stop}
                onChange={() => {
                  s.config.stop = !s.config.stop
                  update()
                }}
              />
              <span className="toggle" />
              急変・搬送予告で自動停止
            </label>
            <button className="outline" onClick={() => popup('resources')}>
              <Activity />
              稼働状況
            </button>
            <button
              className="outline"
              onClick={() => {
                popup(null)
                help()
              }}
            >
              <CircleHelp />
              当直ガイド
            </button>
            <button className="outline" onClick={home}>
              <Home />
              保存して勤務設定へ
            </button>
            <button className="outline" onClick={() => popup('end')}>
              <BookOpen />
              当直を終了・振り返り
            </button>
          </div>,
        )}
      {overlay === 'end' &&
        modal(
          '当直を終了しますか？',
          <>
            <p>
              現在担当している{active.length}
              名と未完了の作業は、次の当直医への申し送りとして記録します。終了後は診療に戻れません。
            </p>
            <div className="btnrow">
              <button className="outline" onClick={() => popup(null)}>
                戻る
              </button>
              <button
                className="primary"
                onClick={() => {
                  s.ended = true
                  s.speed = 0
                  update()
                }}
              >
                終了して振り返る
              </button>
            </div>
          </>,
        )}
    </div>
  )
}
