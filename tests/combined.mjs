import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const site = process.env.ER_LIVE
  ? null
  : await preview({ base: '/ER-sim/', preview: { host: '127.0.0.1', port: 4199, open: false } })
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(6800)
  const tap = async (name) => p.getByRole('button', { name, exact: true }).first().click()
  await p.goto(process.env.ER_LIVE || new URL('/ER-sim/', site.resolvedUrls.local[0]).href)
  await p.getByText('学習用 v0.8').waitFor()
  await tap('症例集')
  await p.getByLabel('鑑別テーマ').selectOption('complex')
  const list = p.locator('.librows')
  assert.equal(await list.locator('button').count(), 226)
  await list.locator('button').filter({ hasText: '052' }).click()
  assert.match(await p.getByLabel('経過・背景').inputValue(), /^[1-9]/)
  assert.doesNotMatch(await list.innerText(), /肺炎/)
  await tap('この症例を開始')
  await tap('一時停止')
  await tap('カルテ')
  await p.getByText('食事に時間がかかる', { exact: false }).filter({ visible: true }).first().waitFor()
  await tap('治療')
  await tap('透析')
  await tap('HD・溶質除去')
  await p.getByLabel('アクセス', { exact: true }).selectOption('新規カテーテル')
  await tap('CHD・持続透析')
  await p.getByText('透析の詳細設定').click()
  assert.equal(await p.getByLabel('透析液流量', { exact: true }).inputValue(), '1000 mL/h')
  await tap('ECUM・除水のみ')
  assert.equal(await p.getByLabel('目標除水量').inputValue(), '1000 mL')
  assert.equal(await p.getByLabel('透析液流量', { exact: true }).count(), 0)
  await tap('透析')
  await tap('輸液')
  await tap('酢酸リンゲル 500 mL・1時間')
  await p.getByText('輸液の詳細設定').click()
  await p.getByLabel('速度', { exact: true }).selectOption('150 mL/h')
  await tap('輸液')
  await tap('酸素投与')
  await tap('HFNC 30 L/分・40%')
  await p.getByText('酸素投与の詳細設定').click()
  await p.getByLabel('FiO₂', { exact: true }).selectOption('50%')
  for (const width of [320, 768, 390]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.locator('.ec-orders').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  }
  if (process.env.ER_SCREENSHOTS) {
    await p.getByText('簡易設定', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: process.env.ER_SCREENSHOTS + '/oxygen.png' })
  }
  await tap('1件の指示を確定')
  await tap('次へ')
  await p
    .getByText(/高流量システム.*50%/)
    .filter({ visible: true })
    .first()
    .waitFor()
  assert.deepEqual(errors, [])
  console.log('高齢者の複合経過・透析・輸液・HFNC OK')
} finally {
  await browser.close()
  await site?.close()
}
