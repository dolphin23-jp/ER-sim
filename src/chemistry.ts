import type { CaseData } from './model'
const round = (value: number, digits = 1) => Number(value.toFixed(digits))
// Keep authored abnormal gas data. For unspecified gas panels use a
// venous teaching profile with compensation and correlated chloride.
export function chemistry(c: CaseData, seed: number, authored: Record<string, number> = {}) {
  const l = c.labs,
    v = c.vitals
  const n = (c.number ?? 1) * 37 + (seed % 101)
  const h = 'HCO₃⁻',
    gas = 'pCO₂'
  const excess = Math.max(0, l.乳酸 - 1.8)
  const ventilation = Math.max(-4, Math.min(16, v.rr - 17))
  const typical = l[h] === 25 && l[gas] === 45 && l.pH === 7.37
  if (typical && !(h in authored || gas in authored || 'pH' in authored)) {
    const metabolic = excess * 0.88 + Math.min(3, Math.max(0, l.Cr - 1.6) * 0.65)
    const co = 44 + ((n % 7) - 3) * 0.65 - ventilation * 0.65 - metabolic * 0.6
    l[gas] = round(co)
    l[h] = round(25 + (co - 44) * (co > 44 ? 0.11 : 0.19) - metabolic + ((n % 5) - 2) * 0.28)
    l.pH = round(6.1 + Math.log10(l[h] / (0.03 * l[gas])), 2)
  }
  const gap = l.Na - l.Cl - l[h]
  if (!('Cl' in authored)) {
    const target = 11 + ((n % 5) - 2) * 0.45 + 2.5 * (l.Alb - 4) + excess
    // Preserve elevated gaps when a metabolic acid load was explicitly supplied.
    if (typical || gap < 6 || l[h] > 27 || l.Na < 134) {
      l.Cl = Math.round(l.Na - l[h] - Math.max(5, target))
    }
  }
  l.AG = round(l.Na - l.Cl - l[h], 2)
  return c
}
