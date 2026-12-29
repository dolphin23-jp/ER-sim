import { alternative, variantKey, extraProblems } from './geriatric'
import { useState, useLayoutEffect, useRef } from 'react'
import { Search, Eye, EyeOff, Shuffle, Check } from 'lucide-react'
import { topics, priorCaseCount } from './topics'
import { cases } from './cases'
import { layersFor } from './presentations'
import type { Config } from './model'
const records = cases.map((c, id) => ({
  c,
  id,
  layers: layersFor(c),
  alt: variantKey(c) ? alternative(c) : undefined,
}))
export const variantCount = records.reduce((n, r) => n + r.layers.length, 0)
const simplify = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s/g, '')
export function Library({ config, patch }: { config: Config; patch: (row: Partial<Config>) => void }) {
  const [query, search] = useState(''),
    [route, filter] = useState('全経路'),
    [answers, show] = useState(false),
    [focus, selectTopic] = useState('')
  const filtered = (query: string, route: string, answers: boolean, theme = focus) => {
    const topic = topics.find((t) => t.name === theme)
    const text = simplify(query)
    return records.filter(
      ({ c, id, alt }) =>
        (theme === 'complex'
          ? !!alt
          : theme === 'new'
            ? id >= priorCaseCount
            : theme === 'v4'
              ? id >= 556 && id < 724
              : theme === 'v3'
                ? id >= 310 && id < 556
                : !topic || topic.ids.includes(id + 1)) &&
        (route === '全経路' || c.route === route) &&
        simplify(
          String(id + 1).padStart(3, '0') +
            (theme === 'complex' && alt
              ? alt.chief + (answers ? extraProblems[alt.key].join(' ') : '')
              : c.chief) +
            (answers ? c.dx + (c.problems ?? []).join(' ') : ''),
        ).includes(text),
    )
  }
  const matches = filtered(query, route, answers)
  const item = records[config.caseIndex ?? 0]
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = list.current
    const chosen = el?.querySelector<HTMLElement>('button[aria-pressed=true]')
    if (!item && matches.length) {
      choose(matches[0].id)
      return
    }
    if (!el || !chosen) return
    const top = chosen.offsetTop,
      bottom = top + chosen.offsetHeight
    if (top < el.scrollTop || bottom > el.scrollTop + el.clientHeight)
      el.scrollTop = Math.max(0, top - (el.clientHeight - chosen.offsetHeight) / 2)
  }, [item, query, route, answers, focus])
  const choose = (i: number, theme = focus) =>
    patch({
      caseIndex: i,
      presentation: theme === 'complex' && records[i] ? records[i].layers.length - 1 : 0,
      caseSeed: 0,
    })
  function refresh(text: string, source: string, reveal: boolean, theme = focus) {
    const next = filtered(text, source, reveal, theme)
    selectTopic(theme)
    const selected = next.find((r) => r.id === item?.id)
    if (!selected || theme !== focus) choose(selected?.id ?? next[0]?.id ?? -1, theme)
    search(text)
    filter(source)
    show(reveal)
  }
  return (
    <section className="library">
      <div className="spread">
        <strong>症例集　{cases.length}例</strong>
        <small>経過・背景別 {variantCount}通り</small>
      </div>
      <div className="spread">
        <button className="textbtn" aria-pressed={answers} onClick={() => refresh('', route, !answers)}>
          {answers ? <EyeOff size={16} /> : <Eye size={16} />}
          {answers ? '診断名を隠す' : '診断名を表示'}
        </button>
        <button
          className="textbtn"
          disabled={!matches.length}
          onClick={() => {
            const group = matches.filter((m) => m.id !== item.id)
            choose((group.length ? group[Math.floor(Math.random() * group.length)] : matches[0]).id)
          }}
        >
          <Shuffle size={16} />
          おまかせ
        </button>
      </div>
      <label className="startfield libtopic">
        <span>鑑別テーマ</span>
        <select
          aria-label="鑑別テーマ"
          value={focus}
          onChange={(e) => refresh('', '全経路', answers, e.target.value)}
        >
          <option value="">すべての症例</option>
          <option value="complex">高齢者の複合経過（{records.filter((r) => r.alt).length}例）</option>
          <option value="new">
            新着症例（{priorCaseCount + 1}〜{cases.length}）
          </option>
          <option value="v4">v0.4 追加分（557〜724）</option>
          <option value="v3">v0.3 追加分（311〜556）</option>
          {topics.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name}（{t.ids.length}例）
            </option>
          ))}
        </select>
      </label>
      <div className="libsearch">
        <label>
          <Search size={17} />
          <input
            type="search"
            aria-label="症例検索"
            placeholder={answers ? '病名・主訴・番号' : '主訴・番号'}
            value={query}
            onChange={(e) => refresh(e.target.value, route, answers)}
          />
        </label>
        <select value={route} aria-label="来院経路" onChange={(e) => refresh(query, e.target.value, answers)}>
          {['全経路', '徒歩', '救急搬送', '紹介'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="librows" ref={list} key={focus + query + route}>
        {!matches.length && (
          <p>
            一致する症例がありません。
            <button className="textbtn" onClick={() => refresh('', '全経路', answers, '')}>
              絞り込みを解除
            </button>
          </p>
        )}
        {matches.map(({ c, id, alt }) => (
          <button key={id} aria-pressed={item.id === id} onClick={() => choose(id)}>
            <small>{String(id + 1).padStart(3, '0')}</small>
            <span>
              {answers ? c.dx : focus === 'complex' && alt ? alt.chief : c.chief}
              <small>
                {c.age}歳 {c.sex}性　{c.route}
                {answers ? '　' + (focus === 'complex' && alt ? alt.chief : c.chief) : ''}
              </small>
            </span>
            {item.id === id && <Check size={16} />}
          </button>
        ))}
      </div>
      {item && (
        <>
          <div className="spread">
            <b>
              {String(item.id + 1).padStart(3, '0')}　
              {item.alt && config.presentation === item.layers.length - 1 ? item.alt.chief : item.c.chief}
            </b>
            <small>{matches.length}例該当</small>
          </div>
          <label className="startfield">
            <span>経過・背景を選択</span>
            <select
              aria-label="経過・背景"
              value={config.presentation ?? 0}
              onChange={(e) => patch({ presentation: +e.target.value })}
            >
              {item.layers.map((l, i) => (
                <option key={i} value={i}>
                  {i + 1}　{l.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <p>選んだ1名を担当します。新しい来院はありません。</p>
    </section>
  )
}
