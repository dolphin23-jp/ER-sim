import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const site = await preview({ base: '/ER-sim/', preview: { host: '127.0.0.1', port: 4187, open: false } })
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  p.setDefaultTimeout(8500)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (!r.url().startsWith(url) || r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const url = new URL('/ER-sim/', site.resolvedUrls.local[0]).href
  const tap = async (name) => p.getByRole('button', { name, exact: true }).first().click()
  const shot = async (name) => {
    if (process.env.ER_SCREENSHOTS) {
      await p.waitForTimeout(240)
      await p.screenshot({ path: process.env.ER_SCREENSHOTS + '/' + name + '.png', fullPage: true })
    }
  }
  await p.goto(url)
  await p.getByText('当直の設定').waitFor()
  await shot('setup')
  await tap('症例集')
  const focus = p.getByLabel('鑑別テーマ', { exact: true })
  await focus.selectOption('new')
  assert.equal(await p.locator('.library .librows button').count(), 12)
  await focus.selectOption('v4')
  const visible = p.locator('.library .librows button')
  assert.equal(await visible.count(), 168)
  assert.match(await visible.first().innerText(), /^557/)
  await focus.selectOption('v3')
  assert.equal(await visible.count(), 246)
  assert.match(await visible.first().innerText(), /^311/)
  await focus.selectOption('Na異常・水分出納')
  assert.equal(await visible.count(), 14)
  assert.doesNotMatch(await p.locator('.librows').innerText(), /サイアザイド関連/)
  await tap('診断名を表示')
  await p.locator('.librows button').filter({ hasText: 'サイアザイド関連' }).click()
  for (const width of [320, 768, 390]) {
    await p.setViewportSize({ width, height: 844 })
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('.library').scrollWidth <=
            document.querySelector('.library').clientWidth + 1,
      ),
      '症例集 ' + width,
    )
  }
  await shot('library')
  await tap('診断名を隠す')
  await tap('この症例を開始')
  await tap('一時停止')
  await tap('カルテ')
  await tap('オーダー')
  await tap('低Naセット')
  await tap('5件の検査を確定')
  await tap('当直メニュー')
  await tap('当直を終了・振り返り')
  await tap('終了して振り返る')
  const related = p.locator('details.compare').filter({ hasText: 'Na異常・水分出納' })
  await related.locator('summary').click()
  await related.locator('button').filter({ hasText: '327' }).click()
  assert.match(await p.locator('.librows button[aria-pressed=true]').innerText(), /327/)
  await tap('この症例を開始')
  await tap('新しい当直を開始')
  await tap('一時停止')
  await tap('カルテ')
  await tap('オーダー')
  await tap('関節液検査')
  assert.match(await p.locator('.ec-orders').innerText(), /禁忌・出血リスク/)
  const scope = await p.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  assert.equal(scope, url)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.context().setOffline(true)
  await p.reload()
  await p.getByText('当直を再開', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('GitHub Pages配下の相対パス、鑑別テーマ、関連症例、追加検査、オフライン再起動 OK')
} finally {
  await browser.close()
  await site.close()
}
