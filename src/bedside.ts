import { time, type Patient } from './model'

type Kind = 'ask' | 'exam'

// Only information already at the bedside can change the list of controls.
// Keep detailed authored prompts as labels on answers, never as diagnostic hints.
const core = {
  ask: [
    '発症・経過',
    '随伴症状',
    '最終健常時刻',
    '既往歴',
    '持参薬',
    'アレルギー',
    '生活・支援',
    '意思疎通',
    '本人の希望',
  ],
  exam: [
    '基本診察',
    '心肺診察',
    '腹部診察',
    '神経診察',
    '四肢診察',
    '皮膚診察',
    '咽頭診察',
    '両上肢血圧',
    'CVA叩打痛',
    'Murphy徴候',
    'McBurney点',
    '項部硬直',
  ],
}
const followUp = new Map([
  ['持参薬', '薬局への照会'],
  ['アレルギー', '過敏歴の詳細'],
])
const renal = ['体重と尿量', '透析条件']
const historyGroups: [string, RegExp][] = [
  ['服薬・注射・市販薬', /薬|服用|内服|処方|注射|吸入|サプリ|健康食品/],
  ['家族・目撃者・介護者', /家族|同居|介護|目撃|同席|友人|同行|介助|職員|動画|録画/],
  ['食事・飲水・嚥下', /食|飲水|飲料|補水|水分|嚥下|摂取|栄養|飲み物|調味/],
  ['排泄・体重変化', /尿|便|排液|体重|出納/],
  [
    '入院・手術・処置歴',
    /手術|術後|入院|退院|処置|器具|カテーテル|留置|治療|開腹|チューブ|デバイス|アクセス|機器|交換/,
  ],
  [
    '通院・健診・過去の検査',
    /医|通院|検査|診療|検診|健診|心エコー|心電図|画像|血算|血液ガス|採血|かかりつけ|紹介元|手帳|透析施設|数値|紹介状/,
  ],
  [
    '生活習慣・活動量・睡眠',
    /普段|活動|移動|日常|睡眠|飲酒|喫煙|生活|仕事|住環境|嗜好|支援|動作|運動|ADL|勤務|利用/,
  ],
  ['外傷・感染機会・環境', /外傷|接触|外出|受傷|渡航|感染|流行|接種|環境|屋外|動物|曝露|潜水|暖房|旅程/],
  ['既往と以前の症状', /既往|以前|類似|基礎疾患|過去|病歴|先行|再発|前回|リスク/],
  ['症状の詳細・経過・誘因', /.*/],
]
const examGroups: Record<string, string[]> = {
  循環と呼吸: ['頸静脈と末梢循環', '頸静脈', '呼吸様式'],
  胸壁診察: ['胸壁診察'],
  起立時の変化: ['起立試験', '起立時の変化'],
  眼瞼結膜: ['眼瞼結膜'],
  眼振: ['眼振'],
  頭位変換: ['頭位変換'],
  視力と眼球運動: ['視力と眼球運動', '視力', '眼球運動', '眼科診察', '眼の診察'],
  耳鏡・鼻鏡: ['耳鏡', '耳鏡・鼻鏡', '耳鏡診察', '鼻鏡', '鼻腔診察', '耳周囲の触診'],
  聴力と補聴器: ['音叉検査', '補聴器の確認'],
  口腔内: ['口腔内'],
  頸部診察: ['頸部診察', '頸部リンパ節', '喉頭所見'],
  '腰背部・脊椎診察': ['腰背部診察', '脊椎診察'],
  筋力と栄養: ['筋力と栄養'],
  Carnett徴候: ['Carnett徴候'],
  鼠径部診察: ['鼠径部診察'],
  膀胱触診: ['膀胱触診'],
  外陰部診察: ['外陰部診察'],
  直腸診: ['直腸診'],
  肛門周囲: ['肛門診察', '肛門周囲'],
  シャント診察: ['シャント診察'],
  カテーテルの確認: ['カテーテルの確認', 'カテーテルの観察'],
}
// Surface likely follow-ups only after a related clue is known. All remain
// reachable in the expanded menu, including in patients without that diagnosis.
const links: [RegExp, string][] = [
  [/透析|除水|シャント/, '透析条件'],
  [/透析|浮腫|むくみ|心不全|乏尿|無尿/, '体重と尿量'],
  [/インスリン|服薬|市販薬|休薬/, '服薬・注射・市販薬'],
  [/治療中|通院|入院|肺うっ血/, '通院・健診・過去の検査'],
  [/家族|同居|目撃|倒れ/, '家族・目撃者・介護者'],
  [/食事|飲水|食欲|嘔吐/, '食事・飲水・嚥下'],
  [/発症|症状|違和感|痛/, '症状の詳細・経過・誘因'],
]
export function bedsideChoices(p: Patient, kind: Kind) {
  if (kind === 'exam') return { main: core.exam, more: Object.keys(examGroups) }
  const clues = Object.values(p.known)
    .map((answer) => answer.text)
    .join(' ')
  const active = links
    .filter(([match]) => match.test(clues))
    .slice(0, 3)
    .map(([, name]) => name)
  return {
    main: [
      ...core.ask,
      ...Array.from(followUp)
        .filter(([k]) => p.known[k])
        .map(([, k]) => k),
      ...active,
    ],
    more: [...historyGroups.map(([name]) => name), ...renal].filter((name) => !active.includes(name)),
  }
}

function describeTime(text: string, arrival: number) {
  return text.replace(/来院(\d+)分前/g, (phrase, minutes: string) => {
    const t = arrival - Number(minutes) * 60
    const day = Math.floor(t / 86400) < Math.floor(arrival / 86400) ? '来院前日' : '来院当日'
    return phrase + '（' + day + ' ' + time(((t % 86400) + 86400) % 86400) + '）'
  })
}

function historyGroup(key: string) {
  if (core.ask.includes(key) || renal.includes(key) || Array.from(followUp.values()).includes(key)) return key
  return historyGroups.find(([, re]) => re.test(key))![0]
}

export function bedsideResult(p: Patient, kind: Kind, name: string): string {
  const data = p.c[kind]
  if (kind === 'ask' && name === '薬局への照会' && !data[name])
    return data.持参薬 + '　薬局からの追加情報は得られませんでした。'
  const keys =
    kind === 'exam'
      ? (examGroups[name] ?? [name]).filter((k) => data[k])
      : Object.keys(data).filter((k) => historyGroup(k) === name)
  // Orders saved by previous versions may use the exact authored question.
  if (!keys.length && data[name]) keys.push(name)
  if (!keys.length)
    return kind === 'ask'
      ? 'この項目の追加情報は未収載です。陰性とは判断できません。'
      : 'この診察の所見は未収載です。陰性とは判断できません。'
  return describeTime(keys.map((k) => (k === name ? '' : k + '　') + data[k]).join('　'), p.arrival)
}
