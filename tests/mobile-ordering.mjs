// Touch the visible controls in the same order as an ER shift.
// Use ER_LIVE for the deployed Pages URL or run after npm run build.
import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'

const site = process.env.ER_LIVE
  ? null
  : await preview({ base: '/ER-sim/', preview: { host: '127.0.0.1', port: 4203, open: false } })
const url = process.env.ER_LIVE || new URL('/ER-sim/', site.resolvedUrls.local[0]).href
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const errors = []
async function page() {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  p.setDefaultTimeout(6800)
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name) => p.getByRole('button', { name, exact: true }).first()
  const tap = (name) => btn(name).tap()
  const field = (name) => p.getByLabel(name, { exact: true })
  const choose = (name, label) => field(name).selectOption({ label })
  await p.goto(url)
  return { p, btn, tap, field, choose }
}
async function hit(locator) {
  const point = await locator.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2
    return { x, y, visible: e.contains(document.elementFromPoint(x, y)) }
  })
  assert.ok(point.visible, '操作部が重なっています ' + JSON.stringify(point))
}
try {
  {
    const { p, tap, btn, field, choose } = await page()
    await tap('2人の演習')
    await tap('演習を開始')
    await tap('一時停止')
    await tap('患者一覧')
    await p.locator('.tabcontent .patientrow').filter({ hasText: 'ER-002' }).tap()
    await tap('オーダー')
    await tap('腹痛セット')
    const chart = p.locator('.tabcontent.chart')
    for (const [width, height] of [
      [844, 390],
      [740, 360],
      [568, 320],
      [320, 568],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height })
      const labs = btn('電解質')
      await labs.evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await hit(labs)
      await tap('電解質')
      assert.equal(await labs.getAttribute('aria-pressed'), 'false')
      await tap('電解質')
      const last = p.locator('.ec-options button').last()
      await last.evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await hit(last)
      await last.tap()
      assert.equal(await last.getAttribute('aria-pressed'), 'true')
      await last.tap()
      assert.equal(await last.getAttribute('aria-pressed'), 'false')
      await hit(btn('確認へ'))
      assert.ok(await chart.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    }
    await tap('確認へ')
    await tap('選択解除')
    await tap('CT')
    await tap('詳細設定')
    await choose('対象', '胸部')
    await choose('撮影条件', '造影')
    await choose('移動手段', '歩行')
    await choose('看護師同伴', 'なし')
    await tap('確認へ')
    await choose('開始予定', '240分後')
    await tap('至急')
    const review = p.locator('.ec-review')
    assert.match(await review.innerText(), /対象 胸部.*撮影条件 造影.*移動手段 歩行.*看護師同伴 なし/)
    await tap('選択解除')
    await tap('CT')
    await tap('確認へ')
    assert.equal(await field('開始予定').inputValue(), '')
    assert.equal(await btn('通常').getAttribute('aria-pressed'), 'true')
    assert.match(await review.innerText(), /撮影条件 単純/)
    assert.doesNotMatch(await review.innerText(), /歩行|造影/)
    await tap('1件の検査を確定')
    assert.match(await chart.innerText(), /撮影条件 単純/)
    assert.doesNotMatch(await chart.innerText(), /240分後|撮影条件 造影/)
    await tap('治療')
    await tap('電解質補正')
    await choose('薬剤・適応', 'グルコース・インスリン療法｜高K血症の一時的補正・適応外')
    await choose('シミュレーション上の選択', '実施・GI療法')
    await tap('選択解除')
    await tap('電解質補正')
    assert.equal(await field('薬剤・適応').inputValue(), '')
    assert.ok(await btn('1件の指示を確定').isDisabled())
    await tap('電解質補正')
    await tap('NPPV')
    await hit(btn('詳細設定'))
    await tap('換気補助重視')
    await tap('確認へ')
    assert.match(await review.innerText(), /換気補助重視\s+NPPV S\/T 14\/5/)
    await tap('NPPVの設定変更')
    await hit(btn('酸素化重視'))
    const clock = p.locator('.clock b')
    const paused = await clock.innerText()
    await field('時間の速さ').selectOption('300')
    await p.waitForTimeout(450)
    assert.equal(await clock.innerText(), paused)
    assert.ok(await btn('再生').isVisible())
    await tap('選択解除')
    await p.setViewportSize({ width: 1024, height: 768 })
    await tap('NPPV')
    await hit(btn('換気補助重視'))
    assert.match(await review.innerText(), /標準\s+NPPV S\/T 10\/5/)
    await tap('選択解除')
    await tap('透析')
    await tap('HD・溶質除去')
    await choose('アクセス', '新規カテーテル')
    for (const [preset, condition] of [
      ['HDF・透析濾過', /方式 HDF .*後希釈.*補液量 8 L/],
      ['SLED・低効率透析', /方式 SLED .*時間 6時間.*透析液流量 300 mL\/min/],
      ['CHD・持続透析', /方式 CHD .*透析液流量 1000 mL\/h/],
      ['CHF・持続濾過', /方式 CHF .*補液量 1000 mL\/h.*濾過流量 1000 mL\/h/],
      ['CHDF・持続透析濾過', /方式 CHDF .*透析液流量 500 mL\/h.*濾過流量 500 mL\/h/],
      ['ECUM・除水のみ', /方式 ECUM .*目標除水量 1000 mL/],
      ['HD・溶質除去', /方式 HD .*透析液流量 500 mL\/min/],
    ]) {
      await tap(preset)
      assert.match(await review.innerText(), condition)
      assert.ok(await btn('1件の指示を確定').isEnabled())
    }
    for (const [width, height] of [
      [1180, 768],
      [1194, 834],
      [1366, 1024],
    ]) {
      await p.setViewportSize({ width, height })
      await chart.evaluate((e) => (e.scrollTop = e.scrollHeight))
      await hit(btn('1件の指示を確定'))
      await hit(btn('選択解除'))
      await p.locator('.ec-schedule').tap()
      await hit(field('開始予定'))
      await choose('開始予定', '15分後')
      await hit(btn('1件の指示を確定'))
      assert.ok(await chart.evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    }
    await p.close()
  }
  {
    const { p, tap, btn, field, choose } = await page()
    await tap('症例集')
    await p.locator('.librows button').filter({ hasText: '017' }).first().tap()
    await tap('この症例を開始')
    await tap('一時停止')
    await tap('カルテ')
    const commit = async () => {
      await tap('1件の指示を確定')
      await tap('次へ')
      await tap('治療')
    }
    await tap('治療')
    await tap('昇圧薬')
    await choose('薬剤・適応', 'ノルアドレナリン注｜急性低血圧の応急処置')
    await choose('希釈方法', '1 mgを生食250 mLに溶解')
    assert.equal(await field('投与速度').inputValue(), '0.5 mL/分')
    await choose('投与速度', '0.75 mL/分')
    assert.match(await p.locator('.ec-review').innerText(), /投与速度 0.75 mL\/分/)
    await commit()
    await btn('昇圧薬終了').waitFor()
    await tap('昇圧薬')
    await choose('薬剤・適応', 'ドパミン塩酸塩注｜急性循環不全')
    await choose('投与速度', '3 μg/kg/分')
    assert.match(await p.locator('.ec-review').innerText(), /持続変更/)
    await commit()
    const advanceUntil = async (name, visible) => {
      for (let i = 0; i < 12 && (await btn(name).isVisible()) !== visible; i++) await tap('次へ')
      assert.equal(await btn(name).isVisible(), visible, name)
    }
    await tap('昇圧薬終了')
    for (let i = 0; i < 10 && (await btn('1件の指示を確定').isDisabled()); i++) await tap('次へ')
    await commit()
    await advanceUntil('昇圧薬終了', false)
    await tap('透析')
    await tap('HD・溶質除去')
    await choose('アクセス', '新規カテーテル')
    await commit()
    await advanceUntil('透析終了', true)
    await tap('透析終了')
    await commit()
    await advanceUntil('透析終了', false)
    await tap('透析')
    await tap('ECUM・除水のみ')
    await choose('アクセス', '新規カテーテル')
    assert.ok(await btn('1件の指示を確定').isEnabled())
    await commit()
    await advanceUntil('透析終了', true)
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log('画面の向き・指示の解除と確認・停止中の倍率・NPPV・昇圧薬と血液浄化の再指示 OK')
} finally {
  await browser.close()
  await site?.close()
}
