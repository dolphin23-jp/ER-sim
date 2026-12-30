import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const site = process.env.ER_LIVE
  ? null
  : await preview({ base: '/ER-sim/', preview: { host: '127.0.0.1', port: 4200, open: false } })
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
  await p.getByText('学習用 v0.7').waitFor()
  await tap('症例集')
  const list = p.locator('.librows')
  await list.locator('button').filter({ hasText: '017' }).first().click()
  await tap('この症例を開始')
  await tap('一時停止')
  await tap('カルテ')
  await tap('オーダー')
  await tap('高Kセット')
  await tap('選択解除')
  await tap('DKAセット')
  await tap('選択解除')
  await tap('治療')
  await p.getByText('緊急処置・専門科連携', { exact: true }).click()
  await tap('緊急胸腔減圧')
  await tap('緊急尿路減圧')
  await tap('選択解除')
  await tap('糖補正')
  const drug = p.getByLabel('薬剤・適応', { exact: true })
  const method = p.getByLabel('シミュレーション上の選択')
  await drug.selectOption({ label: '速効型ヒトインスリン｜糖尿病性の重症高血糖・個別管理' })
  await method.selectOption('持続開始・糖併用を調整')
  await tap('選択解除')
  await tap('電解質補正')
  await drug.selectOption({ label: 'グルコース・インスリン療法｜高K血症の一時的補正・適応外' })
  await method.selectOption('実施・GI療法')
  for (const width of [320, 768, 390]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(await p.locator('.ec-orders').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  }
  await tap('1件の指示を確定')
  await tap('次へ')
  assert.match(await p.locator('body').innerText(), /実施・GI療法/)
  assert.deepEqual(errors, [])
  console.log('高K・DKAセット、緊急処置、インスリンとGI実施の選択・確定 OK')
} finally {
  await browser.close()
  await site?.close()
}
