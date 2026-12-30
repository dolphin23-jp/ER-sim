import { bedsideChoices } from './bedside'
import { extraProblems } from './geriatric'
import { renalCourse } from './dialysis'
import Trends from './Trends'
import { useLayoutEffect, useRef } from 'react'
import {
  Activity,
  ArrowRight,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileHeart,
  FlaskConical,
  History,
  Hourglass,
  ListChecks,
  MessageCircle,
  Pill,
  Plus,
  RotateCw,
  Siren,
  Stethoscope,
  Trash2,
  TriangleAlert,
  UserRound,
} from 'lucide-react'
import { cases, labRanges, labUnits } from './cases'
import { isClosed, places, type Request, type Task } from './model'
import {
  Field,
  Fold,
  Infusion,
  Pairs,
  Section,
  formatSpan,
  stamp,
  type ChartProps,
  type ChartView,
  type Patch,
} from './chartUi'
import ChartOrders from './chartOrders'
import { openItems } from './ward'
import ChartPlan, { Handoff } from './chartPlan'
import './chart.css'

const tabs = ['要約', '問診・診察', '検査', '経過', '診断']
const dock = ['オーダー', '治療', '方針']
const primarySymptoms = [
  '発熱',
  '腹痛',
  '胸痛',
  '腰痛',
  '咽頭痛',
  '嘔吐',
  '下痢',
  'めまい',
  '失神',
  '動悸',
  '呼吸困難',
  '意識障害',
  '頭痛',
  '浮腫',
  '外傷',
  '全身倦怠感',
  '原因不明',
]
const conditions = [
  ...new Set([
    ...cases.flatMap((c) => [c.dx, ...(c.problems ?? [])]),
    ...Object.values(extraProblems).flat(),
    '心不全',
    '気管支喘息',
    '慢性閉塞性肺疾患',
    '2型糖尿病',
    '脂質異常症',
    '高血圧症',
    '慢性腎臓病',
    '急性腎障害',
    '高カリウム血症',
    '低ナトリウム血症',
    '維持透析中',
    '虚血性心疾患',
    '心房細動',
    '脳梗塞',
    '脳出血',
    '認知症',
    '肝硬変',
    '貧血',
    '悪性腫瘍',
    '妊娠',
    'ショック',
    '敗血症',
    '脱水症',
  ]),
]
  .filter((c) => !primarySymptoms.includes(c))
  .sort((a, b) => a.localeCompare(b, 'ja'))

const taskLabel = (task: Task) => task.name + (task.detail ? ' ・ ' + task.detail : '')
function Work({ ctx, tasks }: { ctx: ChartView; tasks: Task[] }) {
  const { sim, patient: p, send, locked } = ctx
  return (
    <div>
      {tasks.map((t) => {
        const remaining =
          t.state === '予約' ? t.at + (t.delay || 0) : t.state === '結果待ち' ? t.report : t.end
        const action = (type: 'urgent' | 'cancel' | 'resume' | 'evacuate' | 'assist') =>
          send({ type, id: t.id, pid: p.id })
        return (
          <div className="ec-row" key={t.id}>
            <div className="ec-line">
              <b>{t.name}</b>
              <span className={'ec-badge ' + (['保留', '待機'].includes(t.state) ? 'ec-warn' : '')}>
                {t.urgent ? '至急 ・ ' : ''}
                {t.state}
              </span>
            </div>
            {t.detail && <p className="ec-note">{t.detail}</p>}
            <div className="ec-line">
              <small>
                {stamp(t.at)} 依頼
                {remaining && remaining > sim.now ? '　あと' + formatSpan(remaining - sim.now) : ''}
                {t.reason ? ' ・ ' + t.reason : ''}
              </small>
              {!locked && (
                <div className="ec-wrap">
                  {t.state === '実施中' && ['CT', 'MRI', 'X線'].includes(t.name) && !t.evacuating && (
                    <button className="ec-link ec-danger" onClick={() => action('evacuate')}>
                      撮影中止・退室
                    </button>
                  )}
                  {t.state === '待機' &&
                    t.reason === '医師待ち' &&
                    t.kind === 'treat' &&
                    !t.name.startsWith('透析') && (
                      <button className="ec-link" onClick={() => action('assist')}>
                        外科当直に応援依頼
                      </button>
                    )}
                  {t.state === '保留' && (
                    <button className="ec-link" onClick={() => action('resume')}>
                      再開
                    </button>
                  )}
                  {t.state === '待機' && !t.urgent && (
                    <button className="ec-link" onClick={() => action('urgent')}>
                      至急へ変更
                    </button>
                  )}
                  {!['結果待ち', '実施中'].includes(t.state) && t.kind !== 'transfer' && (
                    <button className="ec-link ec-danger" onClick={() => action('cancel')}>
                      取消
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function VitalPanel({ ctx }: { ctx: ChartView }) {
  const { patient: p, sim, order, locked, active } = ctx
  const latest = p.readings[0]
  const measuring = active.some((t) => t.name === 'バイタル再測定')
  if (!latest)
    return (
      <section className="ec-card">
        <h3>
          <Activity size={17} />
          バイタル
        </h3>
        <p>測定値がありません</p>
      </section>
    )
  const v = latest.v
  const measures = [
    ['血圧', v.sbp + '/' + v.dbp, 'mmHg'],
    ['脈拍', v.hr, '回/分'],
    ['呼吸数', v.rr, '回/分'],
    ['SpO₂', v.spo2, '%'],
    ['体温', v.temp.toFixed(1), '℃'],
  ]
  const since = sim.now - latest.at
  return (
    <Section
      title={
        <>
          <Activity size={17} />
          バイタル
        </>
      }
      action={
        <small>
          {latest.source}　{stamp(latest.at)}
          {since >= 60 ? ' ・ ' + formatSpan(since) + '前' : ''}
        </small>
      }
    >
      <div className="ec-vitals">
        {measures.map(([k, val, u]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{val}</b>
            <small>{u}</small>
          </div>
        ))}
      </div>
      <div className="ec-line">
        <small>
          {latest.oxygen}　GCS {v.gcs}
        </small>
        {!locked && (
          <button
            className="ec-link"
            disabled={measuring}
            onClick={() => order([{ kind: 'treat', name: 'バイタル再測定' }])}
          >
            <RotateCw size={14} />
            {measuring ? '再測定依頼済' : '再測定'}
          </button>
        )}
      </div>
    </Section>
  )
}

function Triage({ ctx }: { ctx: ChartView }) {
  const { patient: p, send, locked } = ctx
  const labels = ['蘇生', '緊急', '準緊急', '低緊急', '非緊急']
  return (
    <Section
      title="トリアージ"
      action={
        <span className="ec-note">
          {p.triage ? 'レベル' + p.triage + ' ・ ' + labels[p.triage - 1] : '未評価'}
        </span>
      }
    >
      <div className="ec-triage">
        {labels.map((name, n) => (
          <button
            key={name}
            disabled={locked}
            aria-pressed={p.triage === n + 1}
            onClick={() => send({ type: 'triage', pid: p.id, level: n + 1 })}
          >
            <span>{n + 1}</span>
            {name}
          </button>
        ))}
      </div>
    </Section>
  )
}

function Overview({ ctx }: { ctx: ChartView }) {
  const { sim, patient: p, send, order, go, active, locked } = ctx
  const unread = ctx.tasks.filter((t) => t.kind === 'test' && t.state === '完了' && !t.read)
  const lastPlan = p.plans.at(-1)
  const moving = p.status === '搬送中'
  const basic = '基本診察'
  return (
    <div className="ec-split ec-stack">
      <div className="ec-stack">
        <VitalPanel ctx={ctx} />
        <Infusion ctx={ctx} />
        {moving && (
          <div className="ec-panel ec-tip">
            <Siren size={16} />
            搬送中 ・ {stamp(p.arrival)} 到着予定（あと{formatSpan(p.arrival - sim.now)}）
          </div>
        )}
        {p.status === '引継待ち' && <Handoff ctx={ctx} />}
        {p.status === '入院中' && (
          <Section title="病棟の継続事項">
            {openItems(p, ctx.tasks, sim.now).map((x) => (
              <p key={x}>{x}</p>
            ))}
            {!openItems(p, ctx.tasks, sim.now).length && <p>現在の未完了指示はありません。</p>}
            <button onClick={() => go('方針')}>指示簿を確認</button>
          </Section>
        )}
        {!!unread.length && (
          <div className="ec-panel ec-warn ec-line">
            <strong>未確認の検査結果 {unread.length}件</strong>
            <button onClick={() => go('検査')}>
              結果を開く
              <ChevronRight size={15} />
            </button>
          </div>
        )}
        {p.wardAlert && !locked && (
          <div className="ec-panel ec-warn ec-stack">
            <b>病棟からの連絡</b>
            <span>{p.log.find((l) => l.text.includes('病棟'))?.text || '再評価してください。'}</span>
            <div className="ec-wrap">
              <button onClick={() => send({ type: 'respond', pid: p.id })}>応答する</button>
              <button onClick={() => go('方針')}>指示簿へ</button>
            </div>
          </div>
        )}
        <Section
          title={
            <>
              <UserRound size={17} />
              {p.c.route === '救急搬送' ? '救急隊からの情報' : '受付情報'}
            </>
          }
          action={
            <small>
              {stamp(p.arrival)} {moving ? '到着予定' : p.c.route}
            </small>
          }
        >
          <p>{p.c.story}</p>
          {!locked && (
            <div className="ec-wrap">
              <button className="ec-main" onClick={() => go('問診・診察')}>
                <Stethoscope size={16} />
                問診・診察
              </button>
              {p.c.exam[basic] && (
                <button
                  disabled={active.some((t) => t.name === basic)}
                  onClick={() => order([{ kind: 'exam', name: basic }])}
                >
                  {active.some((t) => t.name === basic)
                    ? '診察依頼済'
                    : p.known[basic]
                      ? '再診察する'
                      : '基本診察'}
                </button>
              )}
            </div>
          )}
        </Section>
      </div>
      <div className="ec-stack">
        {!!active.length && (
          <Section
            title={
              <>
                <Clock3 size={16} />
                進行中の指示
              </>
            }
            action={<small>{active.length}件</small>}
          >
            <Work ctx={ctx} tasks={active} />
          </Section>
        )}
        {!moving && !locked && p.status === '救急外来' && <Triage ctx={ctx} />}
      </div>
      <div className="ec-stack">
        <Section
          title="確認した情報"
          action={
            <button className="ec-link" onClick={() => go('問診・診察')}>
              問診・診察へ
              <ArrowRight size={14} />
            </button>
          }
        >
          <Pairs
            rows={[
              ...Object.entries(p.known).map(
                ([name, e]) =>
                  [
                    name,
                    <>
                      {e.text}
                      <br />
                      <small>{stamp(e.at)} 確認</small>
                    </>,
                  ] as [string, React.ReactNode],
              ),
              ...['アレルギー', '持参薬']
                .filter((name) => !p.known[name])
                .map((name) => [name, <small>未確認</small>] as [string, React.ReactNode]),
            ]}
          />
        </Section>
        <Section
          title="再評価"
          action={
            p.recheck != null && p.recheck > sim.now ? (
              <span className="ec-badge">{stamp(p.recheck)} 予定</span>
            ) : (
              <small>予約なし</small>
            )
          }
        >
          {!locked && (
            <div className="ec-switch">
              {[5, 15, 30, 60].map((minutes) => (
                <button key={minutes} onClick={() => send({ type: 'recheck', pid: p.id, minutes })}>
                  {minutes}分後
                </button>
              ))}
            </div>
          )}
          {lastPlan && (
            <button onClick={() => go('方針')}>
              {lastPlan.to}の指示を確認
              <ChevronRight size={15} />
            </button>
          )}
        </Section>
      </div>
      <Section
        title="直近の経過"
        action={
          <button className="ec-link" onClick={() => go('経過')}>
            すべて表示
          </button>
        }
      >
        <Timeline ctx={ctx} limit={4} />
      </Section>
    </div>
  )
}

function Exam({ ctx }: { ctx: ChartView }) {
  const { patient: p, active, locked, order } = ctx
  const pending = active.filter((t) => t.kind === 'ask' || t.kind === 'exam')
  const panel = (title: string, kind: 'ask' | 'exam') => {
    const { main, more } = bedsideChoices(p, kind)
    const choices = [...main, ...more]
    const request = (name: string): Request => ({ name, kind })
    const buttons = (items: string[]) => (
      <div className="ec-options">
        {items.map((name) => {
          const working = pending.find((t) => t.name === name)
          return (
            <button
              key={name}
              disabled={locked || !!working}
              onClick={() => order([request(name)])}
              className={p.known[name] ? 'ec-done' : ''}
            >
              {working ? <Hourglass size={13} /> : p.known[name] ? <Check size={15} /> : null}
              {name}
            </button>
          )
        })}
      </div>
    )
    return (
      <Section
        title={
          <>
            {kind === 'ask' ? <MessageCircle size={17} /> : <Stethoscope size={17} />}
            {title}
          </>
        }
      >
        {buttons(main)}
        <Fold title={kind === 'ask' ? '追加問診・情報照会' : 'さらに詳しく診察'}>{buttons(more)}</Fold>
        <Pairs
          rows={choices
            .filter((k) => p.known[k])
            .map((name) => [
              name,
              <>
                {p.known[name].text}
                <br />
                <small>{stamp(p.known[name].at)} 確認</small>
              </>,
            ])}
        />
      </Section>
    )
  }
  return (
    <>
      <p className="ec-note">
        項目を選ぶと医師が移動し、終了後に所見が届きます。確認済みの項目を選ぶと再評価します。持参薬やアレルギーの確認後は照会・詳細問診を追加できます。
      </p>
      {pending.length > 0 && (
        <Section title="医師の作業">
          <Work ctx={ctx} tasks={pending} />
        </Section>
      )}
      <div className="ec-split ec-stack">
        {panel('問診・情報収集', 'ask')}
        {panel('身体診察', 'exam')}
      </div>
    </>
  )
}

function Result({ ctx, task: t, all }: { ctx: ChartView; task: Task; all: Task[] }) {
  const { send, patient: p } = ctx
  const keys = Object.keys(t.values || {})
  const previous = (k: string) =>
    all
      .filter((q) => q.values?.[k] !== undefined && (q.sample ?? q.at) < (t.sample ?? t.at))
      .sort((a, b) => (b.sample ?? b.at) - (a.sample ?? a.at))[0]
  return (
    <Section
      title={t.name}
      action={
        <span className={'ec-badge ' + (t.read ? 'ec-ok' : 'ec-warn')}>{t.read ? '確認済み' : '未確認'}</span>
      }
    >
      <p className="ec-note">
        {stamp(t.at)} 指示{t.sample != null ? ' → ' + stamp(t.sample) + ' 取得' : ''}
        {t.report != null ? ' → ' + stamp(t.report) + ' 報告' : ''}
      </p>
      {t.detail && <p className="ec-note">{t.detail}</p>}
      {t.result && <p>{t.result}</p>}
      {!!keys.length && (
        <table className="ec-table">
          <thead>
            <tr>
              <th>検査</th>
              <th>今回</th>
              <th>前回</th>
              <th>参考範囲</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const value = t.values![k],
                last = previous(k),
                [lo, hi] = labRanges[k] || []
              const flag = value < lo ? 'L' : value > hi ? 'H' : ''
              return (
                <tr key={k}>
                  <td>
                    {k}
                    <small>{labUnits[k]}</small>
                  </td>
                  <td className={flag ? 'ec-abnormal' : ''}>
                    <b>
                      {value} {flag}
                    </b>
                  </td>
                  <td>
                    {last?.values?.[k] ?? p.c.past?.[k] ?? '—'}
                    {last && <small>{stamp(last.sample ?? last.at)}</small>}
                  </td>
                  <td>
                    <small>{lo != null ? lo + '–' + hi : '—'}</small>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {!t.read && (
        <button onClick={() => send({ type: 'read', pid: p.id, id: t.id })} disabled={ctx.sim.ended}>
          <Check size={16} />
          確認済みにする
        </button>
      )}
    </Section>
  )
}

function Results({ ctx }: { ctx: ChartView }) {
  const { active, tasks, go, patient: p } = ctx
  const waiting = active.filter((t) => t.kind === 'test')
  const all = tasks
    .filter((t) => t.state === '完了' && t.kind === 'test')
    .sort((a, b) => Number(!!a.read) - Number(!!b.read) || (b.report ?? b.at) - (a.report ?? a.at))
  return (
    <>
      {!!waiting.length && (
        <Section title="検査待ち">
          <Work ctx={ctx} tasks={waiting} />
        </Section>
      )}
      {all.map((t) => (
        <Result key={t.id} ctx={ctx} task={t} all={all} />
      ))}
      {!all.length && (
        <Section
          title={
            <>
              <FlaskConical size={17} />
              検査結果
            </>
          }
        >
          <p>まだ報告された結果はありません。</p>
          {!ctx.locked && (
            <button onClick={() => go('オーダー')}>
              検査を依頼
              <ChevronRight size={16} />
            </button>
          )}
        </Section>
      )}
      {p.c.past && (
        <Section title="過去の検査">
          <Pairs rows={Object.entries(p.c.past).map(([k, v]) => [k, v + ' ' + (labUnits[k] || '')])} />
        </Section>
      )}
    </>
  )
}

function Timeline({ ctx, limit }: { ctx: ChartView; limit?: number }) {
  return (
    <div className="ec-timeline">
      {ctx.patient.log.slice(0, limit).map((entry, n) => (
        <div key={n}>
          <small>{stamp(entry.at)}</small>
          <span>{entry.text}</span>
        </div>
      ))}
    </div>
  )
}

function BalanceLog({ ctx }: { ctx: ChartView }) {
  const record = ctx.patient.balance
  if (!record) return null
  const { hours, start } = record
  const last = hours.at(-1)
  return (
    <Section title="時間尿量・輸液・除水">
      {last ? (
        <>
          <p>
            {stamp(start.at)}〜{stamp(last.at)} の累計（mL）
          </p>
          <Pairs
            rows={[
              ['輸液', String(last.iv - start.iv)],
              ['尿量', String(last.urine)],
              ['除水', String(last.uf - start.uf)],
            ]}
          />
          <Fold title="1時間ごとの記録" badge={<small>{hours.length}件</small>}>
            <table className="ec-table">
              <thead>
                <tr>
                  <th>終了時刻</th>
                  <th>輸液</th>
                  <th>尿量</th>
                  <th>除水</th>
                </tr>
              </thead>
              <tbody>
                {hours
                  .map((h, i) => {
                    const prev = hours[i - 1] ?? start
                    return (
                      <tr key={h.at}>
                        <td>{stamp(h.at)}</td>
                        <td>{h.iv - prev.iv}</td>
                        <td>{h.urine - prev.urine}</td>
                        <td>{h.uf - prev.uf}</td>
                      </tr>
                    )
                  })
                  .reverse()}
              </tbody>
            </table>
          </Fold>
        </>
      ) : (
        <p>{stamp(start.at)} 測定開始 ・ 1時間分の記録はまだありません。</p>
      )}
      <small>測定開始後の完了した1時間ごとに集計。初回導尿時の貯留尿、飲水、不感蒸泄などは含みません。</small>
    </Section>
  )
}

function Course({ ctx }: { ctx: ChartView }) {
  const p = ctx.patient
  const done = ctx.tasks.filter((t) => t.state === '完了' && t.kind !== 'test' && t.kind !== 'move').reverse()
  return (
    <>
      <Infusion ctx={ctx} />
      {p.renalSession && (
        <Section title={'血液浄化 ・ ' + p.renalSession.mode}>
          <p>
            {p.dialysisAt != null
              ? '準備中　開始予定 ' + stamp(p.dialysisAt)
              : p.dialysisEnd && p.dialysisEnd <= ctx.sim.now
                ? '終了'
                : p.closedAt != null
                  ? '担当終了'
                  : '実施中'}
            　{p.renalSession.hours}時間指示
          </p>
          <p>
            累積除水量 {renalCourse(p, ctx.sim.now).removed} mL ／ 目標 {p.renalSession.goal} mL
          </p>
          <p className="ec-note">
            除水は指定速度、数値の指定がない場合は等速で推定します。終了後の再採血は別途依頼します。
          </p>
        </Section>
      )}
      <BalanceLog ctx={ctx} />
      <Trends patient={p} tasks={ctx.tasks} />
      {!!ctx.active.length && (
        <Section title="進行中の依頼">
          <Work ctx={ctx} tasks={ctx.active} />
        </Section>
      )}
      <Section
        title={
          <>
            <History size={17} />
            診療経過
          </>
        }
      >
        <Fold title="バイタル推移" badge={<small>{p.readings.length}件</small>}>
          <table className="ec-table">
            <thead>
              <tr>
                <th>時刻</th>
                <th>血圧</th>
                <th>脈拍</th>
                <th>呼吸</th>
                <th>SpO₂</th>
                <th>体温</th>
              </tr>
            </thead>
            <tbody>
              {p.readings.map(({ at, v, source, oxygen }, n) => (
                <tr key={n}>
                  <td>
                    {stamp(at)}
                    <small>{source}</small>
                  </td>
                  <td>
                    {v.sbp}/{v.dbp}
                  </td>
                  <td>{v.hr}</td>
                  <td>{v.rr}</td>
                  <td>
                    {v.spo2}
                    <small>{oxygen}</small>
                  </td>
                  <td>{v.temp.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Fold>
        {!!done.length && (
          <Fold title="診察・治療・相談の記録" badge={<small>{done.length}件</small>}>
            {done.map((t) => (
              <div key={t.id} className="ec-row">
                <p>
                  <b>{taskLabel(t)}</b>
                </p>
                <small>{stamp(t.end ?? t.at)} 完了</small>
                {t.result && <p>{t.result}</p>}
              </div>
            ))}
          </Fold>
        )}
        <Timeline ctx={ctx} />
      </Section>
    </>
  )
}

function Diagnoses({ ctx }: { ctx: ChartView }) {
  const { patient: p, send, patch, locked } = ctx
  const { dxName: name, dxRole: role = '主病', dxState: certainty = '疑い' } = p.draft
  const match = (text: string) =>
    text === name ||
    text
      .normalize('NFKC')
      .toLowerCase()
      .includes((p.draft.dxFilter || '').normalize('NFKC').toLowerCase().trim())
  const exists = p.diagnoses.some((d) => d.name === name)
  const save = () => {
    if (!name || !role || !certainty) return
    const diagnoses = p.diagnoses.filter((d) => d.name !== name)
    send({ type: 'diagnose', pid: p.id, diagnoses: [...diagnoses, { name, role, certainty }] })
    patch({ dxName: '', dxFilter: '' })
  }
  return (
    <div className="ec-split ec-stack">
      <Section
        title={
          <>
            <FileHeart size={17} />
            診断リスト
          </>
        }
      >
        {!p.diagnoses.length && <p className="ec-note">症候診断を含め、複数の診断を登録できます。</p>}
        <div>
          {p.diagnoses.map((d) => (
            <div key={d.name} className="ec-line ec-row">
              <div>
                <b>{d.name}</b>
                <div className="ec-wrap">
                  <span className="ec-badge">{d.role}</span>
                  <small>{d.certainty}</small>
                </div>
              </div>
              {!locked && (
                <div className="ec-wrap">
                  <button
                    className="ec-link"
                    onClick={() => patch({ dxName: d.name, dxRole: d.role, dxState: d.certainty })}
                  >
                    編集
                  </button>
                  <button
                    className="ec-link ec-danger"
                    aria-label={d.name + 'を削除'}
                    onClick={() =>
                      send({
                        type: 'diagnose',
                        pid: p.id,
                        diagnoses: p.diagnoses.filter((x) => x.name !== d.name),
                      })
                    }
                  >
                    <Trash2 size={16} />
                    削除
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Section>
      {!locked && (
        <Section title={exists ? '診断を変更' : '診断を追加'}>
          <label className="ec-field">
            <span>病名を絞り込む</span>
            <input
              type="search"
              placeholder="例　腎、低血糖"
              value={p.draft.dxFilter || ''}
              onChange={(e) => patch({ dxFilter: e.target.value })}
              style={{
                minWidth: 0,
                width: '100%',
                fontSize: 16,
                padding: 10,
                borderRadius: 9,
                border: '1px solid #cbdde8',
              }}
            />
          </label>
          <label className="ec-field">
            <span>病名</span>
            <span className="ec-picker">
              <select
                aria-label="病名"
                value={name || ''}
                onChange={(e) => patch({ dxName: e.target.value })}
              >
                <option value="">病名を選ぶ</option>
                <optgroup label="症候診断">
                  {primarySymptoms.filter(match).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </optgroup>
                <optgroup label="疾患名">
                  {conditions.filter(match).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </optgroup>
              </select>
              <ChevronDown aria-hidden size={15} />
            </span>
          </label>
          <Field
            title="区分"
            options={['主病', '副病', '鑑別', '併存']}
            value={role}
            change={(v) => patch({ dxRole: v })}
          />
          <Field
            title="状態"
            options={['確定', '疑い', 'R/O', '除外済み']}
            value={certainty}
            change={(v) => patch({ dxState: v })}
          />
          <p className="ec-note">R/O は除外が必要な状態です。除外を終えたら「除外済み」に変更します。</p>
          <button className="ec-main" disabled={!name || !role || !certainty} onClick={save}>
            {exists ? <Check size={16} /> : <Plus size={16} />}
            {exists ? '変更を保存' : '診断を追加'}
          </button>
        </Section>
      )}
    </div>
  )
}

export default function Chart(props: ChartProps) {
  const { sim, patient: p, send } = props
  const ref = useRef<HTMLDivElement>(null)
  const page = p.draft.page || '要約'
  const locked = sim.ended || isClosed(p) || p.status === '搬送中'
  const tasks = sim.tasks.filter((t) => t.pid === p.id)
  const active = tasks.filter((t) => !['完了', '取消'].includes(t.state))
  const patch: Patch = (patch) => send({ type: 'draft', pid: p.id, patch })
  const go = (page: string) => patch({ page })
  const order = (items: Request[]) => {
    if (!locked && items.length) send({ type: 'order', pid: p.id, items })
  }
  const ctx: ChartView = { ...props, tasks, active, patch, go, order, locked }
  const unseen = tasks.filter((t) => t.kind === 'test' && t.state === '完了' && !t.read).length
  const reading = p.readings[0]
  useLayoutEffect(() => {
    let parent = ref.current?.parentElement
    while (parent && parent !== document.body) {
      if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowY)) {
        parent.scrollTop = 0
        return
      }
      parent = parent.parentElement
    }
  }, [p.id, page])
  return (
    <div className="ec-chart" ref={ref}>
      <div className="ec-head">
        <div className="ec-id">
          <span className="ec-badge">{p.id}</span>
          <b>
            {p.c.age}歳 {p.c.sex}性　{p.c.chief}
          </b>
          <span>{isClosed(p) ? p.status : places[p.place]}</span>
        </div>
        {reading && page !== '要約' && (
          <div className="ec-brief">
            <span title={reading.oxygen}>
              測定 {stamp(reading.at)} ・ {reading.oxygen}
            </span>
            <span>アレルギー　{p.known['アレルギー']?.text || '未確認'}</span>
          </div>
        )}
        <div className="ec-tabs" role="group" aria-label="カルテの表示">
          {tabs.map((tab) => (
            <button key={tab} aria-label={tab} aria-pressed={page === tab} onClick={() => go(tab)}>
              {tab}
              {tab === '検査' && !!unseen && (
                <span className="ec-unread" title={unseen + '件が未確認'}>
                  {unseen}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="ec-body ec-stack" key={p.id + page}>
        {locked && p.status !== '搬送中' && (
          <div className="ec-panel ec-tip">
            <BookOpenCheck size={17} />
            {p.status} ・ 記録を閲覧しています
          </div>
        )}
        {p.status === '搬送中' && page !== '要約' && (
          <div className="ec-panel ec-warn ec-tip">
            <TriangleAlert size={16} />
            搬送中です。到着後に診療できます。
          </div>
        )}
        {page === '問診・診察' ? (
          <Exam ctx={ctx} />
        ) : page === '検査' ? (
          <Results ctx={ctx} />
        ) : page === '経過' ? (
          <Course ctx={ctx} />
        ) : page === '診断' ? (
          <Diagnoses ctx={ctx} />
        ) : page === 'オーダー' || page === '治療' ? (
          <ChartOrders ctx={ctx} />
        ) : page === '方針' ? (
          <ChartPlan ctx={ctx} />
        ) : (
          <Overview ctx={ctx} />
        )}
      </div>
      <div className="ec-dock" role="group" aria-label="指示・方針">
        {dock.map((d, n) => {
          const Icon = [ListChecks, Pill, ClipboardCheck][n]
          return (
            <button key={d} aria-pressed={page === d} onClick={() => go(d)}>
              <Icon size={16} />
              {d}
            </button>
          )
        })}
      </div>
    </div>
  )
}
