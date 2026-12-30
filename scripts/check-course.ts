// Numerical stress test for synthetic cases. This does not assess treatment indication.
import assert from 'node:assert/strict'
import { outputProfile } from '../src/balance'
import { cases } from '../src/cases'
import { act, advance, createShift, initial } from '../src/engine'
import { delivered } from '../src/physiology'
import { layersFor } from '../src/presentations'
import { sampleLabs } from '../src/trajectory'

const keys = ['Na', 'Cl', 'K', '血糖', '乳酸', 'pH', 'HCO₃⁻', 'pCO₂', 'AG']
const stats = {
  cases: cases.length,
  layers: 0,
  timedUrineCases: 0,
  timedUrineLayers: 0,
  fluidSamples: 0,
  untreatedSamples: 0,
}
for (const [caseIndex, c] of cases.entries()) {
  for (const presentation of layersFor(c).keys()) {
    stats.layers++
    for (const product of ['', '生理食塩液', '乳酸リンゲル液', '5%ブドウ糖液']) {
      const s = createShift({
        ...initial,
        caseIndex,
        presentation,
        caseSeed: 0,
        scenario: '個別',
        hours: 8,
        stop: false,
      })
      const p = s.patients[0]
      if (product) {
        const detail = '輸液製剤 ' + product + ' ／ 量 1000 mL ／ 速度 500 mL/h'
        act(s, { type: 'order', pid: p.id, items: [{ kind: 'treat', name: '輸液', detail }] })
      } else if (outputProfile(p)) {
        if (!presentation) stats.timedUrineCases++
        stats.timedUrineLayers++
      }
      for (const min of product ? [60, 180, 360] : [0, 60, 120, 240, 479]) {
        advance(s, p.arrival + min * 60 - s.now)
        const at = p.closedAt ?? s.now
        const v = sampleLabs(p, at, s.tasks, keys, delivered(p, at))
        const ph = 6.1 + Math.log10(v['HCO₃⁻'] / (0.03 * v['pCO₂']))
        const where = JSON.stringify({
          case: caseIndex + 1,
          presentation,
          product,
          min: (at - p.arrival) / 60,
          v,
        })
        assert.ok(
          keys.every((k) => Number.isFinite(v[k])),
          where,
        )
        assert.ok(v.AG >= 0 && Math.abs(ph - v.pH) <= 0.05, where)
        if (product) stats.fluidSamples++
        else stats.untreatedSamples++
        if (p.closedAt != null) break
      }
    }
  }
}
console.log(stats)
for (const focusTraining of ['通常', '高齢者の複数問題', '非典型の時間依存疾患', '入院後の再悪化'] as const) {
  let patients = 0,
    complex = 0,
    withoutComplex = 0,
    mild = 0
  for (let i = 1; i <= 100; i++) {
    const s = createShift({ ...initial, focusTraining, seed: Math.imul(i, 2654435761) >>> 0, stop: false })
    advance(s, s.end - s.now)
    const n = s.patients.filter((p) => p.c.vulnerability).length
    patients += s.patients.length
    complex += n
    if (!n) withoutComplex++
    mild += s.patients.filter((p) => p.c.severity >= 4).length
  }
  console.log({ focusTraining, shifts: 100, patients, complex, withoutComplex, mild })
}
