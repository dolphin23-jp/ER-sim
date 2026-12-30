// 学習用の単一施設を想定した参考表示範囲。実測値の判定や診断には使用しない。
const measures: Record<string, [string, number, number, number]> = {
  WBC: ['/µL', 3300, 8600, 6400],
  Hb: ['g/dL', 11.5, 16.5, 13.6],
  Plt: ['万/µL', 15, 35, 23.7],
  MCV: ['fL', 83, 100, 91],
  CRP: ['mg/dL', 0, 0.3, 0.08],
  Na: ['mEq/L', 138, 145, 141],
  K: ['mEq/L', 3.6, 4.8, 4.1],
  Cl: ['mEq/L', 101, 108, 104],
  BUN: ['mg/dL', 8, 20, 14],
  尿酸: ['mg/dL', 2.5, 7, 5.2],
  Cr: ['mg/dL', 0.45, 1.1, 0.78],
  血糖: ['mg/dL', 70, 140, 106],
  AST: ['U/L', 13, 30, 21],
  ALT: ['U/L', 7, 42, 18],
  LDH: ['U/L', 124, 222, 185],
  γGTP: ['U/L', 9, 64, 29],
  ALP: ['U/L', 38, 113, 76],
  'T-Bil': ['mg/dL', 0.4, 1.5, 0.7],
  Alb: ['g/dL', 4.1, 5.1, 4.2],
  Ca: ['mg/dL', 8.8, 10.1, 9.2],
  P: ['mg/dL', 2.7, 4.6, 3.4],
  Mg: ['mg/dL', 1.8, 2.4, 2.1],
  CK: ['U/L', 41, 248, 96],
  リパーゼ: ['U/L', 13, 55, 29],
  pH: ['', 7.31, 7.41, 7.37],
  'HCO₃⁻': ['mEq/L', 22, 28, 25],
  'pCO₂': ['mmHg', 41, 51, 45],
  乳酸: ['mmol/L', 0.5, 2.2, 1.2],
  'PT-INR': ['', 0.85, 1.15, 1.01],
  APTT: ['秒', 25, 39, 31],
  Dダイマー: ['µg/mL', 0, 1, 0.4],
  トロポニン: ['ng/L', 0, 14, 5],
  BNP: ['pg/mL', 0, 18.4, 14],
}
export const labUnits: Record<string, string> = {}
labUnits.COHb = '%'
labUnits.血清浸透圧 = 'mOsm/kg'
labUnits.有効浸透圧 = 'mOsm/kg'
labUnits.AG = 'mEq/L'
labUnits['βヒドロキシ酪酸'] = 'mmol/L'
export const labRanges: Record<string, [number, number]> = {}
labRanges.AG = [8, 12]
labRanges['βヒドロキシ酪酸'] = [0, 0.6]
export const labBaseline: Record<string, number> = {}
for (const [key, [units, min, max, baseline]] of Object.entries(measures)) {
  labUnits[key] = units
  labRanges[key] = [min, max]
  labBaseline[key] = baseline
}
