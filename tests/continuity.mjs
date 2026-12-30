import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

const site = process.env.ER_LIVE
  ? null
  : await preview({ base: '/ER-sim/', preview: { host: '127.0.0.1', port: 4218, open: false } })
const url = process.env.ER_LIVE || new URL('/ER-sim/', site.resolvedUrls.local[0]).href
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const errors = []
const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
p.on('pageerror', (e) => errors.push(e))
p.setDefaultTimeout(6500)
const button = (name) => p.getByRole('button', { name, exact: true }).first()
const tap = async (name) => button(name).tap()
const end = async () => {
  await tap('当直メニュー')
  await tap('当直を終了・振り返り')
  await tap('終了して振り返る')
}
try {
  await p.goto(url)
  await p.getByText('学習用 v0.8').waitFor()
  await p.getByLabel('重点演習').selectOption({ label: '高齢者の複数問題' })
  await p.getByText(/約3人に1人/).waitFor()
  await tap('症例集')
  await p.getByLabel('症例検索').fill('120')
  await tap('この症例を開始')
  await tap('一時停止')
  await tap('カルテ')
  await tap('オーダー')
  await tap('血液ガス')
  await tap('1件の検査を確定')
  await tap('次へ')
  await tap('検査')
  assert.match(await p.locator('.ec-body').innerText(), /COHb 24%/)
  await tap('確認済みにする')
  await tap('方針')
  await tap('転送')
  await tap('受け入れを相談')
  await tap('次へ')
  await tap('入力内容を確認')
  await tap('転送を確定')
  await tap('次へ')
  await end()
  const course = p.locator('.courseReview')
  assert.match(await course.innerText(), /確認済みの検査\s*血液ガス/)
  await course.locator('summary').click()
  assert.match(await course.innerText(), /血液ガス 確認/)
  await tap('この患者で再演習')
  await tap('この症例を開始')
  await tap('新しい当直を開始')
  await tap('一時停止')
  await end()
  await p.locator('.courseCompare').waitFor()
  assert.match(await p.locator('.courseCompare').innerText(), /COHb/)
  for (const width of [320, 390, 768, 1024]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  if (process.env.ER_SCREENSHOTS) {
    await p.setViewportSize({ width: 390, height: 1250 })
    await course.screenshot({ path: process.env.ER_SCREENSHOTS + '/compare.png' })
  }
  assert.deepEqual(errors, [])
  console.log('重点演習・COHbの採取と確認・転送相談・同一患者の再演習比較 OK')
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(-1150))
  throw e
} finally {
  await browser.close()
  if (site) await site.close()
}
