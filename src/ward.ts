import { outputProfile } from './balance'
import type { Patient, Task, Plan, Sim, Reading } from './model'
import { time } from './model'
import { oxygenSettings } from './interactions'

export function recipient(to: Plan['to'], f: Plan['fields']) {
  if (to === '転送') return '三次救急へ転送相談'
  if (to === 'ICU' || to === 'HCU') return '集中治療部'
  if (to === '手術')
    return f.受入先 === 'カテーテル室'
      ? '循環器内科'
      : f.受入先 === '内視鏡室'
        ? '消化器内科'
        : !f.担当科 || f.担当科 === '外科'
          ? '外科当直'
          : f.担当科
  return f.担当科 === '外科' ? '外科当直' : f.担当科 || '一般内科'
}
export function reception(to: Plan['to'], f: Plan['fields'], tasks: Task[]) {
  const name = recipient(to, f)
  const consults = tasks.filter((t) => t.name === name && t.kind === 'consult' && t.state !== '取消')
  const accepted = consults.some((t) => t.state === '完了')
  const need = to === '転送' || to === '手術'
  return { name, accepted, need, waiting: !accepted && consults.length > 0 }
}
export function wardMessage(p: Patient, f: Plan['fields']) {
  if (f.コール基準 === '尿量の変化') {
    if (!outputProfile(p))
      return 'この症例では時間尿量未収載のため記録のみ。尿量による自動コールはできません。'
    if (!p.balance && f.尿量 !== '時間尿')
      return '時間尿の記録がありません。「観察・尿量・出納」で時間尿を選ぶか、治療で尿量測定を開始してください。'
  }
  if (f.コール基準 === '血糖変動')
    return '報告された血糖で判定します。再測定は別途予約してください。持続判定には指定時間以降の新しい報告が必要です。'
  if (f.コール基準 === '尿量の変化' && f.持続時間 && f.持続時間 !== '直ちに')
    return '時間尿は1時間ごとに記録し、持続判定には指定時間以降の新しい測定値を使います。'
  if (['疼痛増悪', '個別の条件'].includes(f.コール基準) || ['不穏出現'].includes(f.閾値))
    return 'この基準は申し送り専用です。自動コールはありません。再評価を予約してください。'
  if (f.コール基準 && !f.閾値 && f.コール基準 !== '状態変化時')
    return '閾値の指定がないため、この基準は自動コールされません。'
  if (f.コール基準 && f.持続時間 === '再測定後') return '基準を満たした5分後にバイタルを再測定します。'
  return ''
}
export function openItems(p: Patient, tasks: Task[], now: number) {
  const f = p.plans.at(-1)?.fields ?? {}
  const todo = tasks.filter((t) => t.pid === p.id && t.state !== '取消' && t.kind !== 'transfer')
  const due = todo.filter((t) => t.kind === 'treat' && t.state !== '完了')
  const labs = todo.filter((t) => t.kind === 'test' && (t.state !== '完了' || !t.read))
  const items = []
  if (p.recheck) items.push('再評価 ' + time(p.recheck))
  if (p.morning) items.push('翌朝検査 ' + time(p.morning) + ' ' + (f.翌朝検査 ?? ''))
  if (labs.length)
    items.push(
      '結果確認　' + labs.map((t) => t.name + (t.state === '完了' ? '（未読）' : '（未報告）')).join('、'),
    )
  if (due.length)
    items.push(
      '処置・投薬待ち　' + due.map((t) => t.name + (t.delay ? ' ' + time(t.at + t.delay) : '')).join('、'),
    )
  if (f.新規内服 && !['なし', '別途指示', '翌朝に再評価'].includes(f.新規内服)) {
    const product = f.新規内服.split(' ／ ')[0]
    if (
      !todo.some(
        (t) =>
          t.kind === 'treat' &&
          t.at >= (p.plans.at(-1)?.at ?? now) &&
          t.detail?.includes(product) &&
          !t.detail.includes('判断のみ'),
      )
    )
      items.push('別途投薬指示が必要　' + product)
  }
  if (f.持参薬 === '照会中' || Object.values(f).includes('照会中')) items.push('持参薬照会の確認')
  if (p.dialysisAt) items.push('血液浄化準備中　' + time(p.dialysisAt) + '開始予定')
  else if (p.dialysisEnd && p.dialysisEnd > now) items.push('血液浄化中　' + time(p.dialysisEnd) + '終了予定')
  if (p.iv && p.iv.stopped == null) items.push('輸液中　' + p.iv.product + ' ' + p.iv.rate + ' mL/h')
  if (p.oxygen !== '室内気') items.push('呼吸補助　' + p.oxygen)
  const last = (re: RegExp) =>
    todo
      .filter((t) => t.state === '完了' && re.test(t.name) && !t.detail?.includes('判断のみ'))
      .sort((a, b) => b.end! - a.end!)[0]
  if (last(/^昇圧薬(終了)?$/)?.name === '昇圧薬') items.push('昇圧薬持続中')
  const insulin = todo
    .filter((t) => t.drugId === 'insulin' && t.state === '完了' && !t.detail?.includes('判断のみ'))
    .sort((a, b) => b.end! - a.end!)[0]
  if (insulin?.detail?.includes('持続開始') && now - insulin.end! < 43200)
    items.push('インスリン持続指示あり ・ 保留の有無と再検を確認')
  return items
}
const fio = (r: Reading) =>
  r.oxygen === '室内気' ? 21 : Number(r.oxygen.match(/FiO₂\s*(\d+)/)?.[1]) || oxygenSettings(r.oxygen).fio
export function observeCriterion(s: Sim, p: Patient, f: Plan['fields']) {
  const limit = Number(f.閾値?.match(/[0-9]+/)?.[0])
  const compare = (n: number) => (f.閾値?.includes('未満') ? n < limit : n >= limit)
  const start = p.wardCallStart ?? p.arrival
  const observed = p.readings[0]
  const initial = p.wardBaseline ?? p.readings.at(-1)!
  if (f.コール基準 === '尿量の変化') {
    const hours = p.balance?.hours
    const entry = hours?.at(-1)
    if (!entry || entry.at < start) return
    const n = entry.urine - (hours?.at(-2)?.urine ?? 0)
    return { hit: f.閾値 === '無尿' ? n === 0 : compare(n), at: entry.at, detail: n + ' mL/h' }
  }
  if (f.コール基準 === '血糖変動') {
    const t = s.tasks
      .filter(
        (t) =>
          t.pid === p.id &&
          t.state === '完了' &&
          t.kind === 'test' &&
          t.values?.血糖 != null &&
          (t.report ?? 0) >= start,
      )
      .sort((a, b) => (b.sample ?? 0) - (a.sample ?? 0))[0]
    if (!t) return
    const n = t.values!.血糖
    return { hit: compare(n), at: t.report!, detail: n + ' mg/dL（採取 ' + time(t.sample ?? t.at) + '）' }
  }
  if (!observed || observed.at < start) return
  const at = observed.at
  const v = observed.v
  let n: number | undefined
  if (f.コール基準 === '血圧変動') n = v.sbp
  if (f.コール基準 === '脈拍変動') n = v.hr
  if (f.コール基準 === '発熱') n = v.temp
  if (f.コール基準 === '呼吸状態の変化') {
    if (f.閾値 === '酸素需要の増加') return { hit: fio(observed) > fio(initial), at, detail: observed.oxygen }
    n = v.spo2
  }
  if (f.コール基準 === '意識状態の変化' && f.閾値 !== '不穏出現') {
    const hit =
      f.閾値 === '覚醒困難'
        ? v.gcs <= 8
        : f.閾値 === '新たな意識障害'
          ? initial.v.gcs === 15 && v.gcs < 15
          : f.閾値 === 'GCS低下' && v.gcs < initial.v.gcs
    return { hit, at, detail: 'GCS ' + v.gcs }
  }
  if (f.コール基準 === '状態変化時')
    return {
      hit: v.gcs < initial.v.gcs || v.sbp <= initial.v.sbp - 20 || v.spo2 <= initial.v.spo2 - 4,
      at,
      detail: '収縮期 ' + v.sbp + '、SpO₂ ' + v.spo2 + '%、GCS ' + v.gcs,
    }
  if (n == null || !limit) return
  return { hit: compare(n), at, detail: String(n) }
}
