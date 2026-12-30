import type { Patient, Vitals } from './model'

// The ceiling of the discrete stage model is not a steady state. Track
// persistent organ compromise only while physiology remains dangerous.
export function sustainedRisk(p: Patient, now: number, v: Vitals, progress: number, notes: string[]) {
  const lowPerfusion = v.sbp < 82,
    hypoxia = v.spo2 < 85
  const airway = v.gcs <= 7 && !p.oxygen.includes('気道管理')
  if (p.course < 5 || progress < 0 || (!lowPerfusion && !hypoxia && !airway)) {
    delete p.unresolvedSince
    return
  }
  p.unresolvedSince ??= now
  const mins = Math.max(0, now - p.unresolvedSince) / 60
  const burden = Math.min(1, mins / 150)
  if (lowPerfusion) {
    v.sbp -= burden * 15
    v.dbp -= burden * 8
    if (v.hr > 80) v.hr += burden * 8
    v.gcs -= Math.floor(burden * 3)
  }
  if (airway) {
    v.rr -= burden * 6
    v.spo2 -= burden * 9
  }
  if (hypoxia) {
    v.spo2 -= burden * 9
    v.rr += burden * (mins < 60 ? 2 : -5)
    v.gcs -= Math.floor(burden * 4)
  }
  if (mins >= 15)
    notes.push(
      (lowPerfusion ? '低灌流' : hypoxia ? '低酸素' : '意識低下') +
        'が遷延。気道・呼吸・循環と治療反応の再確認が必要です',
    )
}
export function timeConcern(p: Patient) {
  const d = p.c.dx
  if (/精巣捻転/.test(d)) return '局所痛と血流の再評価、泌尿器科の緊急対応'
  if (/網膜中心動脈閉塞|網膜剥離|閉塞隅角/.test(d)) return '視機能の推移と眼科の緊急対応'
  if (/脊髄圧迫|馬尾症候群|頸髄硬膜外/.test(d)) return '筋力、感覚、排尿の推移と脊椎専門医への連絡'
  if (/脳梗塞|脳出血|一過性脳虚血発作|くも膜下出血|小脳出血/.test(d))
    return '最終健常時刻、神経所見の推移と脳卒中対応'
  if (/大動脈解離|心筋梗塞|腸間膜動脈閉塞|下肢虚血/.test(d)) return '臓器灌流と根治治療に対応する施設への連絡'
  return ''
}

// Status reports supplied by the patient on repeat assessment. Persisting
// symptoms are distinct from an irreversible outcome or a diagnosis.
export function localCourse(p: Patient, now: number) {
  if (now - p.arrival < 1800) return ''
  const late = now - p.arrival >= 7200
  if (p.c.number === 87) return late ? '左の陰嚢に腫れが出てきました。' : '左の鼠径部の違和感が続いています。'
  if (p.c.number === 413)
    return late ? '右眼は光を感じますが、指の本数は分かりません。' : '右眼の見えにくさが続いています。'
  return ''
}
