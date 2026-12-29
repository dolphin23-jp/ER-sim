// Run after npm run build. This test only uses visible controls and text from the chart.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const errors = []
const site = await preview({ preview: { port: 4194, host: '127.0.0.1', open: false } })

async function checkMedicationWorkflow(standalone) {
  const p = await browser.newPage({
    viewport: standalone ? { width: 820, height: 1024 } : { width: 320, height: 680 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7000)
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const tap = (name) => button(name).click()
  const choice = (name, label) => p.getByLabel(name, { exact: true }).selectOption({ label })
  const body = p.locator('.ec-body')
  const rx = p.locator('.ec-drug')
  const dose = p.getByLabel('1回量', { exact: true })
  const order = button('1件の指示を確定')
  const expectFit = async () => {
    const overflow = await p
      .locator('.tabcontent,.ec-chart,.ec-drug,.ec-body')
      .evaluateAll((nodes) =>
        nodes.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
      )
    assert.deepEqual(overflow, [])
  }
  const base = site.resolvedUrls.local[0]
  const entry = standalone ? base + 'ER-sim.html' : base
  if (standalone)
    await p.route('**/*', (route) => {
      if (route.request().url() === entry) return route.continue()
      errors.push('単体HTMLの外部依存 ' + route.request().url())
      return route.abort()
    })
  try {
    await p.goto(entry)
    if (standalone) await p.context().setOffline(true)
    await tap('2人の演習')
    await tap('演習を開始')
    await tap('一時停止')
    await tap('カルテ')
    assert.match(await p.locator('.ec-id').innerText(), /ER-001/)
    await tap('治療')
    await tap('解熱鎮痛薬')
    await tap('詳細設定')
    await choice('薬剤・適応', 'アセトアミノフェン錠｜各種疾患の鎮痛')
    assert.match(await rx.innerText(), /薬剤アレルギー未確認/)
    assert.match(await rx.innerText(), /自動入力を保留/)
    assert.equal(await dose.inputValue(), '')
    assert.ok(await order.isDisabled())
    assert.match(
      await rx.locator('a').getAttribute('href'),
      /^https:\/\/www\.pmda\.go\.jp\/PmdaSearch\/iyakuDetail\/ResultDataSetPDF\/.+1141007/,
    )
    await expectFit()
    await tap('アレルギーを問診')
    for (let n = 0; n < 8 && !(await dose.inputValue()); ++n) await tap('次へ')
    assert.equal(await dose.inputValue(), '500 mg')
    assert.match(await rx.innerText(), /経口/)
    assert.match(await rx.innerText(), /4〜6時間以上/)
    assert.match(await rx.innerText(), /4,000 mg\/日/)
    // Switching to the IV presentation must invalidate the oral choice.
    await choice('1回量', '1,000 mg')
    await choice('薬剤・適応', 'アセトアミノフェン注｜内服・坐薬困難時の発熱')
    assert.match(await rx.innerText(), /点滴静注・15分/)
    assert.equal(await dose.inputValue(), '500 mg')
    assert.equal(await dose.locator('option[value="1,000 mg"]').count(), 0)
    await choice('薬剤・適応', 'アセトアミノフェン錠｜各種疾患の鎮痛')
    await choice('1回量', '300 mg')
    await tap('確認へ')
    assert.match(await p.locator('.ec-review').innerText(), /アセトアミノフェン錠\s*300 mg/)
    await order.click()
    assert.match(await body.innerText(), /アセトアミノフェン錠 ／ 300 mg ／ 経口/)
    await tap('治療')
    await tap('解熱鎮痛薬')
    await choice('薬剤・適応', 'アセトアミノフェン錠｜各種疾患の鎮痛')
    assert.match(await rx.innerText(), /同成分の指示あり/)
    assert.equal(await dose.inputValue(), '')
    await tap('解熱鎮痛薬')
    await tap('抗菌薬')
    await choice('薬剤・適応', 'セフトリアキソン｜肺炎・腎盂腎炎などの通常例')
    assert.match(await rx.innerText(), /腎機能・透析歴と用量を要確認/)
    assert.equal(await dose.inputValue(), '')
    assert.ok(await order.isDisabled())
    await choice('1回量', '1 g')
    assert.ok(await order.isEnabled())
    await tap('抗菌薬')
    await tap('電解質補正')
    await choice('薬剤・適応', 'グルコース・インスリン療法｜高K血症の一時的補正・適応外')
    assert.equal(await dose.count(), 0)
    assert.match(await rx.innerText(), /用量未収載/)
    assert.ok(await order.isDisabled())
    await choice('シミュレーション上の選択', '判断のみ記録')
    assert.ok(await order.isEnabled())
    await tap('選択解除')
    await tap('方針')
    await tap('一般病棟')
    await p.getByText('持参薬・内服・頓用', { exact: true }).click()
    await choice('持参薬', '個別指示')
    assert.equal(await p.getByLabel('アムロジピン', { exact: true }).count(), 0)
    await choice('持参薬', '休薬')
    await choice('新規内服', 'フェキソフェナジン塩酸塩錠｜蕁麻疹・アレルギー性鼻炎')
    assert.equal(await dose.inputValue(), '60 mg')
    await expectFit()
    await tap('入力内容を確認')
    assert.match(await body.innerText(), /フェキソフェナジン塩酸塩錠 ／ 60 mg ／ 経口/)
    await tap('一般病棟を確定')
    await tap('方針')
    assert.match(await body.innerText(), /フェキソフェナジン塩酸塩錠 ／ 60 mg ／ 経口/)
    console.log(
      (standalone ? '単体HTML（オフライン）' : 'スマホ') +
        ' ・ 問診、用量、経路変更、再投与、腎機能、判断記録、入院処方 OK',
    )
  } finally {
    await p.close()
  }
}
try {
  await checkMedicationWorkflow(false)
  await checkMedicationWorkflow(true)
  assert.deepEqual(errors, [])
} finally {
  await site.close()
  await browser.close()
}
