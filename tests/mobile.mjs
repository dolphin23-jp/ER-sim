import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const site = await preview({ preview: { port: 4193, host: '127.0.0.1', open: false } })
const url = site.resolvedUrls.local[0]
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(10000)
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const tap = async (name) => button(name).click()
  const choice = async (key, value) => p.getByLabel(key, { exact: true }).selectOption({ label: value })
  const selectPatient = async (id) => {
    await tap('患者一覧')
    await p.locator('.tabcontent .patientrow').filter({ hasText: id }).click()
  }
  await p.goto(url)
  await button('当直を開始').waitFor()
  for (const width of [320, 390, 768, 1024, 1360]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '当直設定 ' + width)
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await tap('2人の演習')
  await tap('演習を開始')
  await tap('一時停止')
  await tap('診察する')
  await tap('次へ')
  assert.match(await p.locator('.ec-body').innerText(), /右側腹部に圧痛/)
  await tap('診断')
  await choice('病名', '急性腎盂腎炎')
  await tap('診断を追加')
  await tap('オーダー')
  await tap('腹痛セット')
  await selectPatient('ER-002')
  await tap('オーダー')
  assert.match(await p.locator('.ec-body').innerText(), /選択中\s*0件/)
  await tap('方針')
  await tap('帰宅')
  await tap('入力内容を確認')
  await tap('帰宅を確定')
  await selectPatient('ER-001')
  await tap('5件の検査を確定')
  await tap('方針')
  await tap('一般病棟')
  await p.getByText('安静・食事・飲水', { exact: true }).click()
  await choice('食事', '絶食')
  await tap('当直メニュー')
  await tap('保存して勤務設定へ')
  await button('当直を開始').waitFor()
  await p.reload()
  await p.getByText('当直を再開', { exact: true }).click()
  await tap('カルテ')
  await p.getByText('安静・食事・飲水', { exact: true }).click()
  assert.equal(await p.getByLabel('食事', { exact: true }).inputValue(), '絶食')
  await tap('入力内容を確認')
  await tap('一般病棟を確定')
  for (let n = 0; n < 15; n++) {
    await tap('次へ')
    await tap('病棟')
    if (await p.locator('.tabcontent .patientrow').count()) break
  }
  await p.locator('.tabcontent .patientrow').first().click()
  console.log('検査依頼、患者の切替、下書き復元、帰宅と入院 OK')
  for (const width of [320, 390, 768, 1024, 1360]) {
    await p.setViewportSize({ width, height: 800 })
    for (const tab of ['要約', '問診・診察', '検査', '経過', '診断', 'オーダー', '治療', '方針']) {
      await tap(tab)
      const check = await p.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth,
        ...Array.from(document.querySelectorAll('.tabcontent,.ec-chart,.ec-body')).map(
          (el) => el.scrollWidth - el.clientWidth,
        ),
      ])
      assert.ok(
        check.every((v) => v <= 2),
        [tab, width, ...check].join(' '),
      )
    }
  }
  console.log('5画面幅×カルテ8画面 OK')
  await tap('当直メニュー')
  await tap('当直を終了・振り返り')
  await tap('終了して振り返る')
  await p.getByText('当直の振り返り', { exact: true }).waitFor()
  assert.match(await p.locator('.review').innerText(), /急性腎盂腎炎/)
  await p.getByLabel('振り返る時点').selectOption('0')
  await p.locator('.decision summary').last().click()
  assert.match(await p.locator('.decision').innerText(), /未報告/)
  assert.match(await p.locator('.decision').innerText(), /Cr 1.84 mg\/dL/)
  await tap('勤務設定へ')
  await p.evaluate(() => navigator.serviceWorker.ready)
  await p.reload()
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.context().setOffline(true)
  await p.reload()
  await p.getByText('前回の振り返り', { exact: true }).waitFor()
  console.log('振り返り、端末の保存、オフライン再起動 OK')
  // Verify the standalone bundle without relying on the PWA cache or other files.
  const standalone = await browser.newPage({ serviceWorkers: 'block' })
  standalone.setDefaultTimeout(10000)
  standalone.on('pageerror', (e) => errors.push(e.message))
  const entry = url + 'ER-sim.html'
  await standalone.route('**/*', (route) => {
    if (route.request().url() === entry) return route.continue()
    errors.push('Unexpected dependency ' + route.request().url())
    return route.abort()
  })
  await standalone.goto(entry)
  await standalone.context().setOffline(true)
  await standalone.getByRole('button', { name: '当直を開始', exact: true }).click()
  await standalone.locator('.mapPane').waitFor()
  await standalone.getByRole('button', { name: '次へ', exact: true }).click()
  assert.deepEqual(errors, [])
  console.log('単体HTML、通常当直 OK')
} finally {
  await browser.close()
  await site.close()
}
