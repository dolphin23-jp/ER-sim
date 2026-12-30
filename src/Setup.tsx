import { useState } from 'react'
import {
  Activity,
  ArrowRight,
  BookOpen,
  ChevronDown,
  CircleHelp,
  Clock3,
  Hospital,
  Play,
  Settings2,
  Stethoscope,
  Sunrise,
  X,
} from 'lucide-react'
import MapView from './Map'
import { initial } from './engine'
import { time, type Config, type Sim } from './model'
import { Library } from './Library'
import { cases } from './cases'

export function Logo() {
  return (
    <span className="brandmark">
      <Activity size={30} strokeWidth={2.7} />
      ER-sim
    </span>
  )
}
export const seasons = ['春', '夏', '秋', '冬']
export const days = ['日', '月', '火', '水', '木', '金', '土']
export function Help({ close }: { close: () => void }) {
  return (
    <div className="scrim" onClick={close}>
      <section
        className="dialog guidance"
        role="dialog"
        aria-modal="true"
        aria-label="当直ガイド"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="spread">
          <h2>
            <BookOpen /> 当直ガイド
          </h2>
          <button className="iconbtn" onClick={close} aria-label="閉じる">
            <X />
          </button>
        </div>
        <p>
          二次救急の総合病院で内科系当直を担当します。最初は「2人の演習」で、CT待ちと軽症の患者を並行して診る手順を試せます。
        </p>
        {[
          [
            '来院と診察',
            '搬送は自動で受け入れます。患者を選びカルテを開き、緊急度を判断します。問診・診察の依頼で医師が移動し、完了後に所見が開示されます。',
          ],
          [
            '時間を進める',
            '等速から300倍まで変更できます。「次へ」で次の通知や作業完了まで進めて一時停止します。停止中も依頼できますが、実施には時間が必要です。',
          ],
          [
            '中断と再開',
            '院内マップで部屋を選び、医師の行き先を指定できます。問診・診察を中断したときは、保留中の依頼を再開してください。',
          ],
          [
            '症例集',
            '「鑑別テーマ」で新着症例や練習したい領域を選び、主訴・来院経路・症例番号で絞り込めます。振り返りから関連症例を選んで比較できます。「診断名を表示」は病名を指定して練習したいときに使います。',
          ],
          [
            '緊急処置と再検',
            '「治療」の「緊急処置・専門科連携」で減圧やドレナージを依頼します。高Kは「電解質補正」、DKAは「糖補正」で実施方法を選びます。判断のみ記録では薬効は発生しません。オーダーの高K・DKAセットから再検できます。',
          ],
          [
            '薬剤と再評価',
            '「治療」で薬剤名や適応を検索するか、薬効分類から選択します。出典は国内の電子添文です。初期表示は一部の成人用量例です。未確認事項・個別判断がある場合は選択が必要です。「経過」の「治療前後を比較」で測定時刻と値を確認できます。',
          ],
          [
            '検査と治療',
            '採取と報告には時間差があります。仕事の待ち理由はカルテと稼働状況で確認できます。優先依頼でも進行中の他患者の検査は中断されません。',
          ],
          [
            '方針と申し送り',
            '複数の診断を登録し、方針を選びます。一般病棟では自分の入院患者を引き続き担当します。ICU・HCUは入室と受諾がそろった時点で担当を移します。',
          ],
          [
            '急変と継続治療',
            '経過から撮影中止や外科当直への応援を依頼できます。撮影中の緊急処置を至急で依頼すると、対象の処置では安全に退室してから実施します。昇圧薬は再指示で変更し、終了も選択できます。血液浄化は終了後に再度指示できます。',
          ],
          [
            '保存と振り返り',
            '現在の当直1件をこのブラウザに自動保存します。画面を離れると時間が停止します。当直の終了後は症例別の経過と振り返りを確認できます。',
          ],
        ].map(([k, v], i) => (
          <section key={k}>
            <strong>
              {i + 1}. {k}
            </strong>
            <p>{v}</p>
          </section>
        ))}
        <p className="caution">
          全例架空の教材試作版です。薬剤は成人用電子添文の一部を参考にしています。病態・治療反応、転帰や来院頻度は教育用の仮定で、専門家による検証前です。実際の診療判断には使えません。
        </p>
        <button className="primary" onClick={close}>
          閉じる
        </button>
      </section>
    </div>
  )
}
type Props = {
  replay?: Partial<Config>
  last: Sim | null
  start: (c: Config) => void
  resume: () => void
  help: () => void
  warning: string
}
export default function Setup({ replay, last, start, resume, help, warning }: Props) {
  const [c, set] = useState<Config>({
    ...initial,
    ...(last?.config ?? {}),
    scenario: '当直',
    caseIndex: 0,
    presentation: 0,
    caseSeed: 0,
    start: initial.start,
    hours: initial.hours,
    comparison: undefined,
    ...replay,
  })
  const [confirm, ask] = useState(false)
  function patch(row: Partial<Config>) {
    set({ ...c, ...row })
  }
  const demo = c.scenario === '演習'
  const single = c.scenario === '個別'
  const run = () => start({ ...c, seed: crypto.getRandomValues(new Uint32Array(1))[0] })
  function field(
    title: string,
    value: string | number,
    options: [string | number, string][],
    select: (v: string) => void,
  ) {
    return (
      <label className="startfield">
        <span>{title}</span>
        <div>
          <select value={value} onChange={(e) => select(e.target.value)}>
            {options.map(([val, text]) => (
              <option key={val} value={val}>
                {text}
              </option>
            ))}
          </select>
          <ChevronDown size={17} />
        </div>
      </label>
    )
  }
  return (
    <div className="setup">
      <header className="landingbar">
        <Logo />
        <button className="ghost" onClick={help}>
          <CircleHelp size={18} />
          当直ガイド
        </button>
      </header>
      <main className="launch">
        <section className="welcome">
          <div className="kicker">
            <span /> EMERGENCY DEPARTMENT
          </div>
          <h1>
            救急外来<span>当直シミュレーター</span>
          </h1>
          <div className="art">
            <MapView hero />
          </div>
          <div className="hospital-info">
            <Hospital size={18} />
            二次救急指定病院
            <i />
            成人救急
            <i />
            基本症例 {cases.length}種類
          </div>
        </section>
        <section className="setup-card">
          <div className="spread">
            <h2>
              <Settings2 size={21} />
              当直の設定
            </h2>
            <span className="pilot">学習用 v0.8</span>
          </div>
          {last && (
            <button className="resume" onClick={resume}>
              <Play size={18} fill="currentColor" />
              <span>
                <strong>{last.ended ? '前回の振り返り' : '当直を再開'}</strong>
                <small>
                  {time(last.now)} ・ {last.config.specialty} ・ {last.patients.length}名
                </small>
              </span>
              <ArrowRight size={20} />
            </button>
          )}
          <div className="seg" role="group" aria-label="当直モード">
            {(['当直', '演習', '腎臓', '個別'] as const).map((s, i) => (
              <button
                key={s}
                aria-pressed={c.scenario === s}
                onClick={() => patch({ scenario: s, ...(c.caseIndex === -1 ? { caseIndex: 0 } : {}) })}
              >
                {['通常当直', '2人の演習', '腎疾患中心', '症例集'][i]}
              </button>
            ))}
          </div>
          {single ? (
            <Library config={c} patch={patch} />
          ) : demo ? (
            <div className="explain">
              <b>冬の土曜日　22:36 〜 翌 9:00</b>
              <p>放射線技師はMRIに対応中。CTを待つ患者と、歩いて来院した患者の診療を引き継ぎます。</p>
              <div>
                <Stethoscope size={18} />
                処置室2　76歳女性　発熱・腹痛
              </div>
              <div>
                <Stethoscope size={18} />
                診察室1　34歳男性　発熱・咽頭痛
              </div>
              <small>この演習では新規の患者は来院しません。</small>
            </div>
          ) : (
            <div className="setup-grid">
              {field(
                '専門科',
                c.specialty,
                [
                  ['一般内科', '一般内科'],
                  ['腎臓内科', '腎臓内科'],
                ],
                (specialty) => patch({ specialty }),
              )}
              {c.scenario === '当直' &&
                field(
                  '重点演習',
                  c.focusTraining ?? '通常',
                  ['通常', '高齢者の複数問題', '非典型の時間依存疾患', '入院後の再悪化'].map((v) => [v, v]),
                  (v) => patch({ focusTraining: v as Config['focusTraining'] }),
                )}
              {field(
                '来院頻度',
                c.pace,
                ['ゆったり', '標準', '多忙'].map((v) => [v, v]),
                (v) => patch({ pace: v as Config['pace'] }),
              )}
              {field(
                '季節',
                c.season,
                seasons.map((x, i) => [i + 1, x]),
                (v) => patch({ season: +v }),
              )}
              {field(
                '曜日',
                c.day,
                days.map((x, i) => [i, x + '曜日']),
                (v) => patch({ day: +v }),
              )}
              {field(
                '開始時刻',
                c.start,
                Array.from({ length: 24 }, (_, i) => [i, time(i * 3600)]),
                (v) => patch({ start: +v }),
              )}
              {field(
                '勤務時間',
                c.hours,
                [1, 2, 4, 6, 8, 12, 16, 24].map((h) => [h, h + '時間']),
                (v) => patch({ hours: +v }),
              )}
            </div>
          )}
          {c.scenario === '当直' && c.focusTraining && c.focusTraining !== '通常' && (
            <p className="caution">
              約3人に1人を選択したテーマから抽選します。診療中は該当患者を表示しません。入院後の再悪化は経過と治療によって変わります。
            </p>
          )}
          {single && replay && c.caseIndex === replay.caseIndex && c.caseSeed === replay.caseSeed && (
            <p className="caution">
              前回と同じ患者を来院時から診療します。前回の処置や他の患者は引き継ぎません。
            </p>
          )}
          <label className="switchrow">
            <input type="checkbox" checked={c.stop} onChange={(e) => patch({ stop: e.target.checked })} />
            <span className="toggle" />
            搬送予告・急変時に自動停止
          </label>
          <button
            className="primary launchbtn"
            disabled={single && !cases[c.caseIndex ?? 0]}
            onClick={() => (last && (!last.ended || replay) ? ask(true) : run())}
          >
            <span>{single ? 'この症例を開始' : demo ? '演習を開始' : '当直を開始'}</span>
            <ArrowRight size={20} />
          </button>
          <div className="footnote">
            {demo ? (
              <>
                <Clock3 size={15} />
                2人を並行して診療
              </>
            ) : (
              <>
                <Sunrise size={16} />
                終了予定　{c.start + c.hours >= 24 ? '翌日 ' : ''}
                {time((c.start + c.hours) * 3600)}
              </>
            )}
          </div>
          {warning && <p className="caution">{warning}</p>}
        </section>
      </main>
      <footer>架空症例を用いた教育用シミュレーターです。実際の診療には使用できません。</footer>
      {confirm && (
        <div className="scrim">
          <section className="dialog" role="dialog" aria-label="新しい当直の開始">
            <h2>前回の当直を上書きしますか？</h2>
            <p>開始すると、このブラウザに保存された前回の当直には戻れません。</p>
            <div className="btnrow">
              <button className="outline" onClick={() => ask(false)}>
                戻る
              </button>
              <button className="primary" onClick={run}>
                新しい当直を開始
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
