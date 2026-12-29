import { useState } from 'react'
import { Search, ChevronRight } from 'lucide-react'
import { drugName, regimens, type Regimen } from './drugs'

const normalized = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s/g, '')
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96))
const items = regimens.map((rx) => ({
  rx,
  term: normalized([rx.label, rx.indication, rx.group, rx.route, rx.id].join(' ')),
}))

export function DrugSearch({ choose, disabled }: { choose: (rx: Regimen) => void; disabled: boolean }) {
  const [input, setInput] = useState('')
  const query = normalized(input)
  const results = query ? items.filter(({ term }) => term.includes(query)) : []
  return (
    <div className="drug-search">
      <label>
        <Search size={17} />
        <input
          type="search"
          disabled={disabled}
          value={input}
          aria-label="薬剤検索"
          placeholder="薬剤名・適応・投与経路で検索"
          onChange={(e) => setInput(e.target.value)}
        />
      </label>
      {query && (
        <>
          <small role="status">
            {results.length
              ? results.length + '件　選択すると指示の詳細に移動します'
              : '一致する薬剤がありません'}
          </small>
          {results.length > 0 && (
            <div className="drug-hits">
              {results.map(({ rx }) => (
                <button
                  type="button"
                  key={drugName(rx)}
                  disabled={disabled}
                  onClick={() => {
                    setInput('')
                    choose(rx)
                  }}
                >
                  <span>
                    <b>{rx.label}</b>
                    <small>
                      {rx.indication} ・ {rx.route}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
