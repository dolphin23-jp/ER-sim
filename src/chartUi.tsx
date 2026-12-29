import type { ReactNode } from 'react'
import { Check, ChevronDown, Droplet } from 'lucide-react'
import { time, type Action, type Patient, type Request, type Sim, type Task } from './model'
import { ivVolume } from './engine'

export type Choice = [string, string, readonly string[]]
export type Values = Record<string, string>
export type Patch = (values: Values) => void

export function Section({
  title,
  action,
  children,
  style = '',
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
  style?: string
}) {
  return (
    <section className={'ec-card ' + style}>
      <div className="ec-title">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Fold({
  title,
  badge,
  children,
  initial = false,
}: {
  title: ReactNode
  badge?: ReactNode
  children: ReactNode
  initial?: boolean
}) {
  return (
    <details className="ec-fold" open={initial || undefined}>
      <summary>
        <strong>{title}</strong>
        {badge}
        <ChevronDown aria-hidden size={17} />
      </summary>
      <div className="ec-stack">{children}</div>
    </details>
  )
}

export function Field({
  title,
  value,
  options,
  change,
  placeholder = '未選択',
  disabled,
}: {
  title: string
  value?: string
  options: readonly string[]
  change: (v: string) => void
  placeholder?: string
  disabled?: boolean
}) {
  return (
    <label className="ec-field">
      <span>{title}</span>
      <span className="ec-picker">
        <select
          aria-label={title}
          value={value || ''}
          onChange={(e) => change(e.currentTarget.value)}
          data-empty={!value}
          disabled={disabled}
        >
          <option value="">{placeholder}</option>
          {options.map((opt) => (
            <option key={opt}>{opt}</option>
          ))}
        </select>
        <ChevronDown aria-hidden size={15} />
      </span>
    </label>
  )
}

export function Fields({ rows, form, patch }: { rows: Choice[]; form: Values; patch: Patch }) {
  return (
    <div className="ec-fields">
      {rows.map(([name, label, options]) => (
        <Field
          key={name}
          title={label}
          value={form[name]}
          options={options}
          change={(v) => patch({ [name]: v })}
        />
      ))}
    </div>
  )
}

export function Toggle({
  name,
  selected,
  onToggle,
  disabled,
}: {
  name: string
  selected: boolean
  onToggle: () => void
  disabled?: boolean
}) {
  return (
    <button className="ec-check" type="button" aria-pressed={selected} onClick={onToggle} disabled={disabled}>
      <span>{selected && <Check aria-hidden size={15} strokeWidth={3} />}</span>
      {name}
    </button>
  )
}

export function Pairs({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="ec-pairs">
      {rows.map(([label, value], i) => (
        <div key={label + i}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function fieldsToRecord(rows: Choice[], form: Values) {
  return Object.fromEntries(rows.map(([k, label]) => [label, form[k]]).filter(([, v]) => v))
}

export type ChartProps = { sim: Sim; patient: Patient; send: (action: Action) => void }
export type ChartView = ChartProps & {
  patch: Patch
  go: (page: string) => void
  order: (items: Request[]) => void
  tasks: Task[]
  active: Task[]
  locked: boolean
}
export const stamp = (at: number) => (at >= 86400 ? '翌' : '') + time(at)
export const formatSpan = (seconds: number) =>
  seconds >= 60 ? Math.ceil(seconds / 60) + '分' : Math.max(0, Math.ceil(seconds)) + '秒'
export const spanChoice = (value: string) => Number.parseInt(value || '0', 10) || 0

export function Infusion({ ctx }: { ctx: ChartView }) {
  const { patient: p, sim } = ctx
  const iv = p.iv
  if (!iv) return null
  const now = p.closedAt ?? sim.now
  const done = ivVolume(p, now)
  const left = iv.amount - done
  const finish = iv.started + Math.ceil((iv.amount / iv.rate) * 3600)
  const state = !left
    ? '終了'
    : iv.stopped != null
      ? '中止'
      : p.closedAt != null
        ? '担当終了時'
        : now < iv.started
          ? '開始前'
          : '投与中'
  return (
    <div className="ec-panel ec-iv">
      <div className="ec-line">
        <b>
          <Droplet size={15} />
          {iv.product}
        </b>
        <span>
          {state} ・ {iv.rate} mL/h
        </span>
      </div>
      <progress aria-label="輸液の投与量" value={done} max={iv.amount} />
      <div className="ec-line">
        <span>
          {done} / {iv.amount} mL
        </span>
        <strong>残り {left} mL</strong>
      </div>
      {p.ivTotal != null && p.ivTotal > 0 && <p>累積輸液量　{p.ivTotal + done} mL</p>}
      {p.deferredIV && <p>終了後に次の輸液を開始します。</p>}
      <small>
        {stamp(iv.started)} 開始　
        {state === '中止'
          ? stamp(iv.stopped!) + ' 中止'
          : state !== '担当終了時' && iv.rate > 0
            ? stamp(finish) + (left ? ' 終了予定' : ' 終了')
            : ''}
      </small>
    </div>
  )
}
