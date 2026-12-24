import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  for (const width of [390, 1280]) {
    const p = await browser.newPage({ viewport: { width, height: 844 }, locale: 'zh-CN' })
    p.setDefaultTimeout(2300)
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    const shot = async (name) => {
      if (name !== 'error') assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth), name)
      return p.screenshot({ path: 'release/flow-' + width + '-' + name + '.png' })
    }
    const click = (selector) => p.locator(selector).first().click()
    const text = (name) => p.getByRole('button', { name, exact: true }).click()
    const intro = p.locator('.quick-start')
    try {
      await p.goto(pathToFileURL('dist/ExamPass.html').href)
      await intro.waitFor()
      await shot('intro')
      await p
        .locator('.brand')
        .first()
        .evaluate((el) => el.click())
      const actions = [
        '.bank-link',
        '.chapter-card',
        '.setup-foot .solid',
        '.options button',
        null,
        null,
        null,
        '[aria-label="查看题目出处"]',
        '.source-back button',
        '.foot-right .solid',
        null,
        null,
        null,
        null,
        null,
      ]
      for (const [step, s] of actions.entries()) {
        await p.locator('[data-step="' + step + '"]').waitFor()
        console.log(width, step, await intro.locator('h2').innerText())
        assert.ok(await p.locator('.tour-ring').evaluate((el) => el.offsetWidth > 6))
        if (step === 1) {
          await text('引导上一步')
          await p.locator('[data-step="0"]').waitFor()
          await click('.bank-link')
          await p.locator('[data-step="1"]').waitFor()
        }
        if (step === 8) assert.equal(await p.locator('.mat-sidebar').count(), 0)
        if (step === 12) await shot('api')
        if (s) await click(s)
        else await intro.locator('button.solid').click()
      }
      await intro.waitFor({ state: 'hidden' })
      assert.equal(await p.locator('.study-stats dd').nth(2).innerText(), '0')
      await shot('home')
      await click('.bank-link')
      await shot('chapters')
      await click('.chapter-card')
      await p.selectOption('[aria-label="单次刷题数"]', '1')
      await p.selectOption('[aria-label="刷法"]', 'ordered')
      await shot('config')
      await click('.setup-foot .solid')
      await click('.options button')
      await p.locator('.feedback').waitFor()
      await click('[aria-label="查看题目出处"]')
      await p.locator('.extract.cited').waitFor()
      assert.equal(await p.locator('.extract').count(), 1)
      await shot('source')
      await p.evaluate(() => window.examBack())
      await p.locator('.feedback').waitFor()
      await shot('question')
      await click('.foot-right .solid')
      await p.getByText('恭喜，完成本轮练习！').waitFor()
      await shot('report')
      await text('学习记录')
      await text('今日')
      assert.equal(await p.locator('.study-stats dd').first().innerText(), '1')
      await p.reload()
      await click('.study-bank .bank-link')
      await text('跨章节综合练习')
      await p.selectOption('[aria-label="已做题目过滤"]', 'all')
      await p.locator('input[type=checkbox]').first().uncheck()
      await click('.setup-foot .solid')
      await click('.options button')
      assert.equal(await p.locator('.feedback').count(), 0)
      await click('.submit')
      await p.locator('.feedback').waitFor()
      assert.deepEqual(errors, [])
    } catch (e) {
      await shot('error')
      throw e
    }
    await p.close()
  }
} finally {
  await browser.close()
}
