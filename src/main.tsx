import { replaySummary } from './ReviewCourse'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Setup, { Help } from './Setup'
import Shift, { Review } from './Shift'
import { act, advance, createShift, replayConfig } from './engine'
import { load, save } from './store'
import type { Action, Sim, Config } from './model'
import './style.css'

function App() {
  const [replay, setReplay] = useState<Partial<Config>>()
  const [session, setSession] = useState<Sim | null>(null),
    [ready, setReady] = useState(false),
    [inside, enter] = useState(false)
  const [warning, warn] = useState(''),
    [showHelp, help] = useState(false),
    [message, toast] = useState('')
  const [, update] = useState(0)
  const lastTick = useRef(0),
    toastHandle = useRef(0)
  const refresh = () => update((i) => i + 1)
  const persist = (sim: Sim) =>
    save(sim).catch(() => warn('端末に保存できません。ブラウザの保存設定を確認してください。'))
  function change() {
    lastTick.current = performance.now()
    if (session) void persist(session)
    refresh()
  }
  function send(a: Action) {
    if (!session) return
    const text = act(session, a)
    if (text) {
      toast(text)
      window.clearTimeout(toastHandle.current)
      toastHandle.current = window.setTimeout(() => toast(''), 2200)
    }
    change()
  }
  useEffect(() => {
    void load()
      .then(setSession)
      .catch(() => warn('端末のセーブデータを読み込めませんでした。'))
      .finally(() => setReady(true))
  }, [])
  useEffect(() => {
    if (!session || !inside) return
    let partial = 0,
      lastSave = performance.now()
    lastTick.current = performance.now()
    const tick = () => {
      const now = performance.now(),
        passed = Math.min(2, (now - lastTick.current) / 1000)
      lastTick.current = now
      if (!session.speed || document.hidden || session.ended) return
      partial += passed * session.speed
      if (partial >= 1) {
        const sec = Math.floor(partial)
        partial -= sec
        const seq = session.seq
        advance(session, sec)
        if (!session.speed || seq !== session.seq || now - lastSave > 4000) {
          void persist(session)
          lastSave = now
        }
        refresh()
      }
    }
    const timer = window.setInterval(tick, 150)
    const suspend = () => {
      if (document.hidden) {
        session.speed = 0
        change()
      }
    }
    document.addEventListener('visibilitychange', suspend)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', suspend)
    }
  }, [session, inside])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') help(false)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  if (!ready) return <p className="boot">当直の準備中…</p>
  const home = () => {
    setReplay(undefined)
    if (session) {
      session.speed = 0
      void persist(session)
    }
    toast('')
    enter(false)
    window.scrollTo(0, 0)
  }
  const guide = () => help(true)
  return (
    <>
      {!session || !inside ? (
        <Setup
          replay={replay}
          last={session}
          start={(config) => {
            const next = createShift(config)
            setSession(next)
            void persist(next)
            enter(true)
            window.scrollTo(0, 0)
          }}
          resume={() => enter(true)}
          help={guide}
          warning={warning}
        />
      ) : session.ended ? (
        <Review
          s={session}
          home={home}
          compare={(caseIndex) => {
            home()
            setReplay({ caseIndex, scenario: '個別', presentation: 0 })
          }}
          retry={(p) => {
            home()
            setReplay({
              ...replayConfig(p),
              comparison: replaySummary(
                p,
                session.tasks.filter((t) => t.pid === p.id),
              ),
            })
          }}
        />
      ) : (
        <Shift sim={session} update={change} send={send} home={home} help={guide} warning={warning} />
      )}
      {showHelp && <Help close={() => help(false)} />}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  location.protocol !== 'file:' &&
  document.querySelector('link[rel=manifest]')
) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
