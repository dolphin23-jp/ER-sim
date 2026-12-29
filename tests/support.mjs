import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const site = process.env.ER_LIVE
  ? null
  : await preview({ base: '/ER-sim/', preview: { host: '127.0.0.1', port: 4198, open: false } })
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
  await p.getByText('学習用 v0.5').waitFor()
  await tap('症例集')
  await p.getByLabel('鑑別テーマ').selectOption('new')
  const list = p.locator('.librows')
  assert.doesNotMatch(await list.innerText(), /大動脈解離/)
  assert.match(await list.innerText(), /なんとなく怠い/)
  await list.locator('button').filter({ hasText: '732' }).click()
  await tap('この症例を開始')
  await tap('一時停止')
  await tap('カルテ')
  await tap('治療')
  await tap('NPPV')
  await tap('酸素化重視')
  await p.getByText('換気設定を調整').click()
  await p.getByLabel('CPAP圧（cmH₂O）').selectOption('6')
  await tap('換気補助重視')
  await p.getByLabel('IPAP（cmH₂O）').selectOption('16')
  await p.getByLabel('FiO₂（%）').selectOption('40')
  for (const width of [320, 768, 390]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.locator('.ec-orders').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  }
  if (process.env.ER_SCREENSHOTS) {
    await p.getByText('NPPV ・ 開始', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await p.screenshot({ path: process.env.ER_SCREENSHOTS + '/niv.png' })
  }
  await tap('1件の指示を確定')
  await tap('次へ')
  await tap('治療')
  await tap('NPPV')
  await p.getByText(/現在　NPPV S\/T 16\/5.*40%/).waitFor()
  await tap('標準')
  await tap('1件の指示を確定')
  await tap('次へ')
  await tap('当直メニュー')
  await tap('当直を終了・振り返り')
  await tap('終了して振り返る')
  await p.getByText('併せて評価するプロブレム').waitFor()
  assert.deepEqual(errors, [])
  console.log('v0.5 伏せた病名、呼吸設定・再指示と複数問題レビュー OK')
} finally {
  await browser.close()
  await site?.close()
}
