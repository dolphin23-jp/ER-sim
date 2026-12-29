import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { ChartSpline, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react'
import { time, type Patient, type Task, type Vitals } from './model'
import { labRanges, labUnits } from './casesLabs'
import './trends.css'

type Props = { patient: Patient; tasks: Task[] }
type Point = { at: number; value: number; lower?: number; source: string }
type Intervention = { id: string; at: number; name: string; detail?: string }
type Metric = { name: string; unit: string; span: number; key: keyof Vitals }
const vitals: Metric[] = [
  { name: '血圧', key: 'sbp', unit: 'mmHg', span: 40 },
  { name: '脈拍', key: 'hr', unit: '回/分', span: 30 },
  { name: '呼吸数', key: 'rr', unit: '回/分', span: 10 },
  { name: 'SpO₂', key: 'spo2', unit: '%', span: 8 },
  { name: '体温', key: 'temp', unit: '℃', span: 2 },
  { name: 'GCS', key: 'gcs', unit: '点', span: 6 },
]
const stamp = (at: number) => (at >= 86400 ? '翌' : '') + time(at)
const exactStamp = (at: number) => stamp(at) + ':' + String(Math.floor(at % 60)).padStart(2, '0')
const ordered = (a: { at: number }, b: { at: number }) => a.at - b.at
const primary = '#1465ae',
  lower = '#087c72',
  amber = '#ad650d'
const round = (n: number) => Number(n.toPrecision(6))
const decisionOnly = ['potassium-shift', 'insulin', 'calcium-protection']

function scale(min: number, max: number, span: number, metric: string) {
  // GCS and oxygen saturation have a natural ceiling. Keep a fixed GCS scale.
  if (metric === 'GCS') return { floor: 3, step: 3 }
  const extent = Math.max(span, (max - min) * 1.4, 0.001)
  const order = 10 ** Math.floor(Math.log10(extent / 4))
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * order >= extent / 4) ?? 10) * order
  const centered = (Math.round((min + max) / (2 * step)) - 2) * step
  const floor = Math.max(0, metric === 'SpO₂' ? Math.min(100 - 4 * step, centered) : centered)
  return { floor, step }
}

// The domain includes completed interventions even when no follow-up has been measured yet.
// A single reading has a single dot, never an extrapolated line.
function Plot({
  points,
  events,
  index,
  setIndex,
  span,
  range,
  metric,
}: {
  points: Point[]
  events: Intervention[]
  index: number
  setIndex: (i: number) => void
  span: number
  range?: [number, number]
  metric: string
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [width, resize] = useState(320)
  useLayoutEffect(() => {
    const svg = ref.current!
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) resize(entry.contentRect.width)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  const start = Math.min(points[0].at, events[0]?.at ?? Infinity)
  const end = Math.max(points.at(-1)!.at, events.at(-1)?.at ?? -Infinity)
  const values = points.flatMap((p) => (p.lower == null ? [p.value] : [p.lower, p.value]))
  const min = Math.min(...values),
    max = Math.max(...values)
  // Avoid magnifying tiny fluctuations. Keep units of the original measurement.
  const { floor, step } = scale(min, max, span, metric)
  const ticks = Array.from({ length: 5 }, (_, i) => round(floor + i * step))
  const left = Math.max(...ticks.map((n) => String(n).length)) * 7 + 12
  const right = width - 11,
    top = events.length ? 25 : 12,
    bottom = top + 105
  const x = (at: number) =>
    start === end ? (left + right) / 2 : left + ((right - left) * (at - start)) / (end - start)
  const y = (v: number) => bottom - ((bottom - top) * (v - floor)) / (4 * step)
  const selected = points[index]
  const tickCount =
    start === end
      ? 0
      : Math.max(1, Math.min(6, Math.floor((right - left) / 55) - 1, Math.floor((end - start) / 60)))
  const showSeconds = end - start < 120
  const textTime = showSeconds ? exactStamp : stamp
  const lines = selected.lower != null ? (['value', 'lower'] as const) : (['value'] as const)
  function locate(e: PointerEvent<SVGSVGElement>) {
    const pos = e.clientX - e.currentTarget.getBoundingClientRect().left
    let nearest = 0
    for (let i = 1; i < points.length; i++)
      if (Math.abs(x(points[i].at) - pos) <= Math.abs(x(points[nearest].at) - pos)) nearest = i
    setIndex(nearest)
  }
  // Text for overlapping treatment markers stays available in the list below.
  let lastLabel = 0
  const markers = events.map((event, i) => {
    const pos = x(event.at)
    const size = event.name.length * 11 + 6
    const labelStart = Math.max(0, Math.min(pos - size / 2, width - size))
    const visible = labelStart >= lastLabel && size <= width
    if (visible) lastLabel = labelStart + size + 5
    return (
      <g key={i}>
        <line
          x1={pos}
          x2={pos}
          y1={top - 4}
          y2={bottom}
          stroke={amber}
          strokeDasharray="4 3"
          strokeWidth="1.3"
        />
        <circle cx={pos} cy={top - 5} r="2.4" fill={amber} />
        {visible && (
          <text y="12" x={labelStart + 3} fill={amber}>
            {event.name}
          </text>
        )}
      </g>
    )
  })
  return (
    <svg
      ref={ref}
      className="trend-plot"
      width="100%"
      height={bottom + 27}
      aria-label={metric + 'の推移、' + points.length + '点。前後の測定値は矢印ボタンで確認できます。'}
      role="img"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        locate(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) locate(e)
      }}
    >
      {range && y(range[0]) > top && y(range[1]) < bottom && (
        <rect
          x={left}
          y={Math.max(top, y(range[1]))}
          width={Math.max(0, right - left)}
          height={Math.min(y(range[0]), bottom) - Math.max(top, y(range[1]))}
          fill="#e3f5ed"
        />
      )}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={right} y1={y(t)} y2={y(t)} stroke="#dce6ec" />
          <text x={left - 7} y={y(t) + 4} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {Array.from({ length: tickCount + 1 }, (_, i) => {
        const at = tickCount ? start + (i * (end - start)) / tickCount : start
        const anchor = !tickCount ? 'middle' : i === 0 ? 'start' : i === tickCount ? 'end' : 'middle'
        return (
          <text key={i} x={x(at)} y={bottom + 18} textAnchor={anchor}>
            {textTime(at)}
          </text>
        )
      })}
      <line x1={x(selected.at)} x2={x(selected.at)} y1={top} y2={bottom} stroke="#6487a7" opacity=".68" />
      {markers}
      {lines.map((key) => {
        const color = key === 'value' ? primary : lower
        const coords = points.map((p) => round(x(p.at)) + ',' + round(y(p[key]!)))
        return (
          <g key={key} fill="none" stroke={color} strokeLinejoin="round" strokeLinecap="round">
            <polyline points={coords.join(' ')} strokeWidth="2" />
            <path d={coords.map((xy) => 'M' + xy + 'h0').join('')} strokeWidth={points.length > 60 ? 3 : 5} />
            <circle
              cx={x(selected.at)}
              cy={y(selected[key]!)}
              r="5"
              fill={color}
              stroke="white"
              strokeWidth="2"
            />
          </g>
        )
      })}
    </svg>
  )
}

// A report can arrive after treatment even though the specimen was drawn before
// it. Compare observation times only, skipping ties whose order is ambiguous.
function sides<T extends { at: number }>(observations: T[], at: number) {
  let before: T | undefined, after: T | undefined
  for (const item of observations) {
    if (item.at < at && (!before || item.at > before.at)) before = item
    if (item.at > at && (!after || item.at > after.at)) after = item
  }
  return [before, after] as const
}

function Comparison({
  readings,
  labs,
  events,
  selectedLab,
}: {
  readings: Patient['readings']
  labs: Map<string, Point[]>
  events: Intervention[]
  selectedLab?: string
}) {
  const [chosen, select] = useState<string>()
  const latest = events.at(-1)!
  const event = events.find((e) => e.id === chosen) ?? latest
  const vitalsAt = sides(readings, event.at)
  const rows = Array.from(labs, ([name, samples]) => {
    const pair = sides(samples, event.at)
    const range = labRanges[name]
    const abnormal = range && pair.some((p) => p && (p.value < range[0] || p.value > range[1]))
    const changed = pair[0] && pair[1] && pair[0].value !== pair[1].value
    return {
      name,
      pair,
      show: pair.some(Boolean) && (samples.length > 1 || abnormal || name === selectedLab),
      changed,
    }
  })
    .filter((r) => r.show)
    .sort((a, b) => Number(!!b.changed) - Number(!!a.changed))
  return (
    <>
      <select
        aria-label="比較する治療"
        value={event.id}
        onChange={(e) => select(e.target.value === latest.id ? undefined : e.target.value)}
      >
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {exactStamp(e.at)}　{e.name}
          </option>
        ))}
      </select>
      {event.detail && (
        <p>
          <strong>{event.detail.split(' ／ ', 3).join(' ／ ')}</strong>
        </p>
      )}
      <p>実施前の最終値と実施後の最新値です。同時刻の記録は除きます。ほかの治療や病状の変化も影響します。</p>
      <table aria-label="治療前後の測定値">
        <thead>
          <tr>
            <th scope="col">バイタル</th>
            {vitalsAt.map((r, i) => (
              <th scope="col" key={i}>
                {i ? '実施後' : '実施前'}
                {r && <small>{exactStamp(r.at)}</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {vitals.map(({ key, name, unit }) => (
            <tr key={key}>
              <th scope="row">
                {name} <small>{unit}</small>
              </th>
              {vitalsAt.map((r, i) => (
                <td key={i}>
                  {r ? (
                    <>
                      {key === 'sbp'
                        ? r.v.sbp + '/' + r.v.dbp
                        : key === 'temp'
                          ? r.v.temp.toFixed(1)
                          : r.v[key]}
                      {key === 'spo2' && <small>{r.oxygen}</small>}
                    </>
                  ) : (
                    <small>未測定</small>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {rows.length > 0 && (
          <tbody>
            <tr>
              <th scope="col">採血</th>
              <th scope="col">実施前</th>
              <th scope="col">実施後</th>
            </tr>
            {rows.map(({ name, pair }) => (
              <tr key={name}>
                <th scope="row">
                  {name} <small>{labUnits[name]}</small>
                </th>
                {pair.map((p, i) => (
                  <td key={i}>
                    {p ? (
                      <>
                        {p.value}
                        <small>{exactStamp(p.at)}</small>
                      </>
                    ) : (
                      <small>報告なし</small>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )}
      </table>
      <p>
        採血は報告済みの再検項目・異常値・グラフで選択中の項目を採取時刻で表示します。
        {!rows.length && '該当する結果はありません。'}
      </p>
    </>
  )
}

export default function Trends(props: Props) {
  return <Series key={props.patient.id} {...props} />
}
function Series({ patient, tasks }: Props) {
  const [lab, showLab] = useState(false)
  const [comparing, setComparing] = useState(false)
  const [vital, selectVital] = useState(vitals[0])
  const [test, selectTest] = useState('')
  const [cursor, selectAt] = useState<{ at: number; offset: number }>()
  const events: Intervention[] = []
  // A completed dialysis task is an order. Plot it only once the treatment team
  // has actually started dialysis. The planned stop time is not an observation.
  if (patient.dialysisStart != null)
    events.push({ id: 'dialysis', at: patient.dialysisStart, name: '透析開始' })
  const labs = new Map<string, Point[]>()
  for (const t of tasks) {
    // Values are already in the task during processing. Only completed reports can
    // contribute even a test name, and the specimen time is always the x coordinate.
    if (t.pid !== patient.id || t.state !== '完了') continue
    if (
      t.kind === 'treat' &&
      t.end != null &&
      !decisionOnly.includes(t.drugId ?? '') &&
      !t.detail?.includes('判断のみ記録') &&
      !['バイタル再測定', 'モニター', '尿量測定', '透析'].includes(t.name)
    ) {
      events.push({ id: t.id, at: t.end, name: t.name, detail: t.detail })
    }
    if (t.kind !== 'test' || t.sample == null || t.report == null || !t.values) continue
    for (const [key, value] of Object.entries(t.values)) {
      if (!Number.isFinite(value)) continue
      const list = labs.get(key) ?? []
      list.push({ at: t.sample, value, source: t.name + ' ・ ' + stamp(t.report) + ' 報告' })
      labs.set(key, list)
    }
  }
  events.sort(ordered)
  const testNames = Array.from(labs.keys())
  const chosen = labs.has(test) ? test : testNames[0]
  const isLab = lab && labs.size > 0
  const name = isLab ? chosen : vital.name
  const unit = isLab ? (labUnits[name] ?? '') : vital.unit
  const range = isLab ? labRanges[name] : undefined
  const span = range ? (range[1] - range[0]) * 0.65 : isLab ? 1 : vital.span
  const points: Point[] = isLab
    ? labs.get(name)!
    : patient.readings
        .slice()
        .reverse()
        .map(({ at, v, source, oxygen }) => ({
          at,
          value: v[vital.key],
          lower: vital.key === 'sbp' ? v.dbp : undefined,
          source: source + ' ・ ' + oxygen,
        }))
  points.sort(ordered)
  // Separate measurements can have the same timestamp (e.g. monitor + nurse).
  const first = cursor == null ? -1 : points.findIndex((p) => p.at === cursor.at)
  const position = first + (cursor?.offset ?? 0)
  const index = first >= 0 && points[position]?.at === cursor?.at ? position : points.length - 1
  const point = points[index]
  const flag = range && point ? (point.value > range[1] ? '高値' : point.value < range[0] ? '低値' : '') : ''
  function setIndex(i: number) {
    const at = points[i].at
    selectAt(i === points.length - 1 ? undefined : { at, offset: i - points.findIndex((p) => p.at === at) })
  }
  const isBP = point?.lower != null
  return (
    <article className="trend-series" aria-label="測定値の推移">
      <header>
        <b>
          <ChartSpline size={17} />
          測定値の推移
        </b>
        <div className="trend-mode">
          <button
            type="button"
            aria-pressed={!isLab}
            onClick={() => {
              showLab(false)
              selectAt(undefined)
            }}
          >
            バイタル
          </button>
          <button
            type="button"
            aria-pressed={isLab}
            disabled={!labs.size}
            onClick={() => {
              showLab(true)
              selectAt(undefined)
            }}
          >
            採血
          </button>
        </div>
      </header>
      <div className="trend-value">
        <select
          aria-label="推移を表示する項目"
          value={name}
          onChange={(e) => {
            if (isLab) selectTest(e.target.value)
            else selectVital(vitals.find((m) => m.name === e.target.value)!)
            selectAt(undefined)
          }}
        >
          {(isLab ? testNames : vitals.map((v) => v.name)).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {point && (
          <output>
            <strong style={{ color: flag ? '#ae3730' : primary }}>
              {!isLab && vital.key === 'temp' ? point.value.toFixed(1) : point.value}
            </strong>
            {isBP && (
              <>
                <span>/</span>
                <strong style={{ color: lower }}>{point.lower}</strong>
              </>
            )}
            {unit}
            {flag && <em>{flag}</em>}
          </output>
        )}
      </div>
      {!point ? (
        <p>測定値がありません</p>
      ) : (
        <>
          <Plot
            points={points}
            events={events}
            index={index}
            setIndex={setIndex}
            range={range}
            span={span}
            metric={name}
          />
          <div className="trend-nav">
            <button
              aria-label="前の測定値"
              type="button"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <div>
              <b>
                {stamp(point.at)} {isLab ? '採取' : '測定'}
              </b>
              <span>
                {index + 1} / {points.length}
              </span>
              <div>{point.source}</div>
            </div>
            <button
              aria-label="次の測定値"
              type="button"
              disabled={index === points.length - 1}
              onClick={() => setIndex(index + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          {range && (
            <p className="trend-reference">
              参考範囲　{range[0]}〜{range[1]} {unit}
            </p>
          )}
          {events.length > 0 && (
            <details>
              <summary>
                <i />
                治療実施　{events.length}件<ChevronDown size={15} />
              </summary>
              <div className="trend-events">
                {events.map((e, i) => (
                  <div key={i}>
                    <b>{stamp(e.at)}</b>
                    <span>
                      {e.name} {e.detail}
                    </span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </>
      )}
      {events.length > 0 && (
        <details className="trend-comparison" onToggle={(e) => setComparing(e.currentTarget.open)}>
          <summary>
            治療前後を比較
            <ChevronDown size={15} />
          </summary>
          {comparing && (
            <Comparison
              readings={patient.readings}
              labs={labs}
              events={events}
              selectedLab={isLab ? chosen : undefined}
            />
          )}
        </details>
      )}
    </article>
  )
}
