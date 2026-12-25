import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  for (const width of [390, 1280]) {
    const p = await newOfflinePage(browser, { viewport: { width, height: 844 }, locale: 'zh-CN' })
    p.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||2300))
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
      return p.screenshot({ animations: 'disabled', path: 'release/flow-' + width + '-' + name + '.png' })
    }
    const click = (selector) => p.locator(selector).first().click()
    const text = (name) => p.getByRole('button', { name, exact: true }).click()
    const checkTab = async (name) => {
      assert.deepEqual(await p.locator('.rail-nav button[aria-current="page"] span').allTextContents(), [name])
    }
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
      await checkTab('首页')
      await text('练习')
      await p.locator('.chapter-card').first().waitFor()
      await checkTab('练习')
      await text('首页')
      await checkTab('首页')
      await click('.bank-link')
      await shot('chapters')
      await checkTab('练习')
      await click('.chapter-card')
      await checkTab('练习')
      await p.selectOption('[aria-label="单次刷题数"]', '1')
      await p.selectOption('[aria-label="刷法"]', 'ordered')
      await shot('config')
      await click('.setup-foot .solid')
      await checkTab('练习')
      await text('首页')
      await text('练习')
      await p.locator('.options button').first().waitFor()
      await checkTab('练习')
      await click('.options button')
      await p.locator('.feedback').waitFor()
      await click('[aria-label="查看题目出处"]')
      await p.locator('.extract.cited').waitFor()
      assert.equal(await p.locator('.extract').count(), 1)
      await shot('source')
      await checkTab('资料库')
      await p.evaluate(() => window.examBack())
      await p.locator('.feedback').waitFor()
      await checkTab('练习')
      const checkNavigation = async () => {
        const controls = p.locator('.foot .prev-question, .foot-right .solid')
        const sizes = await controls.evaluateAll(buttons => buttons.map(b => [b.offsetWidth, b.offsetHeight]))
        assert.equal(sizes.length, 2)
        assert.deepEqual(sizes[0], sizes[1])
        assert.ok(sizes[0][1] >= 44)
        assert.ok(await p.locator('.prev-question span').isVisible())
        assert.ok(await controls.evaluateAll(buttons => buttons.every(b => b.scrollWidth <= b.clientWidth)))
      }
      await checkNavigation()
      await shot('question')
      await click('.foot-right .solid')
      await p.getByText('恭喜，完成本轮练习！').waitFor()
      await shot('report')
      await checkTab('记录')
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
      await checkNavigation()
      if (width === 390) {
        await p.setViewportSize({ width: 320, height: 660 })
        await checkNavigation()
        await p.setViewportSize({ width, height: 844 })
      }
      // Recreate the phone feedback in a disposable browser profile, including the long chapter title.
      if (width === 390) {
        await p.evaluate(async () => {
          const db = await new Promise((resolve) => {
            const open = indexedDB.open('exampass')
            open.onsuccess = () => resolve(open.result)
          })
          const tx = db.transaction('study', 'readwrite'),
            store = tx.objectStore('study'),
            get = store.get('state')
          get.onsuccess = () => {
            const state = get.result,
              bank = state.banks[0],
              template = bank.questions[0]
            bank.run = bank.practice = undefined
            bank.rounds = []
            bank.entries = {}
            bank.name = 'Flutter Study material 等 17 份资料'
            bank.questions = Array.from({ length: 450 }, (_, i) => {
              if (i < 37) bank.entries[i] = { result: { correct: i >= 3, values: ['A'] }, wrong: i < 3 }
              const section =
                i < 39
                  ? '第1章 Dart 与 Flutter 简介'
                  : '第' + (2 + Math.floor((i - 39) / 46)) + '章 Flutter Widget'
              return {
                ...template,
                section,
                stem: '测试题 ' + i,
                type: i < 21 || (i >= 39 && i < 298) ? 'single_choice' : 'true_false',
              }
            })
            store.put(state, 'state')
          }
          await new Promise((resolve, reject) => {
            tx.oncomplete = resolve
            tx.onabort = reject
          })
          db.close()
        })
        await p.reload()
        await click('.study-bank .bank-link')
        assert.equal(await p.locator('.chapter-card').count(), 10)
        await shot('450')
        await click('.chapter-card')
        for (const [mode, n] of [
          ['unseen', 2],
          ['skip_correct', 5],
          ['wrong_only', 3],
          ['all', 20],
        ]) {
          await p.selectOption('[aria-label="已做题目过滤"]', mode)
          assert.match(await p.locator('.setup-foot .solid').innerText(), new RegExp('（' + n + ' 题）'))
        }
        await text('管理本题库')
        await checkTab('练习')
        assert.equal(await p.locator('.q-row').count(), 20)
        await text('下一页')
        assert.equal(await p.locator('.q-row').count(), 20)
        await p.getByRole('tab', { name: /题型与结构/ }).click()
        const row = p.locator('.type-stat-row').first()
        assert.match(await row.innerText(), /62%/)
        assert.equal(await row.locator('progress').getAttribute('value'), '21')
        assert.match(await row.innerText(), /7.5%/)
        await shot('manage')
      }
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
