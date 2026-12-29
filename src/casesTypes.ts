/** 架空の症例原稿。値は画面と経過の検証用であり、臨床用の基準・治療ではない。 */
export interface Frame {
  consult?: string[]
  region?: Partial<Record<'CT' | 'MRI' | 'X線' | 'エコー', string[]>>
  problems?: string[]
  dx: string
  chief: string
  // 初期年齢、性別、来院経路、緊急度、選択重み、季節（1 春〜4 冬）
  profile: [number, '女' | '男', '徒歩' | '救急搬送' | '紹介', 1 | 2 | 3 | 4 | 5, number, (1 | 2 | 3 | 4)?]
  // 収縮期、拡張期、脈拍、呼吸数、SpO2、体温、GCS
  v: [number, number, number, number, number, number, number?]
  story: string
  course: string
  symptoms: string
  exam: string
  review: string
  effects: string[]
  time?: number
  history?: string
  kg?: number
  dryWeight?: number
  meds?: string[]
  allergy?: string
  social?: string
  ask?: Record<string, string>
  detail?: Record<string, string>
  labs?: Record<string, number>
  past?: Record<string, number>
  result?: Record<string, string>
}
