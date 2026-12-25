import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { startOrdered } from './practice-helper.mjs'

const b = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await newOfflinePage(b, { viewport: { width: 390, height: 850 }, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS || 12000))
  await page.addInitScript(() => {
    window.copyLog = []
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text) => window.copyLog.push(text) },
      configurable: true,
    })
    window.ExamPass = {
      send(raw) {
        const m = JSON.parse(raw)
        const content = '## 先理解\n选择结构。\n```cpp\nint x = 1;\n```\n**总结**：记住访问顺序。'
        if (m.action === 'request')
          window.finishPending = () =>
            window.examReply(
              m.id,
              200,
              JSON.stringify({
                choices: [{ message: { content } }],
                usage: { prompt_tokens: 10, completion_tokens: 10 },
              }),
            )
        else queueMicrotask(() => window.examReply(m.id, 200, m.action === 'has' ? 'true' : ''))
      },
    }
  })
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await page.getByRole('button', { name: '跳过引导', exact: true }).click()
  await startOrdered(page)
  await page.locator('.options button').first().click()
  await page.getByRole('button', { name: '提交答案', exact: true }).click()
  await page.locator('.grade-chip').waitFor()
  await page.locator('.answer-comparison .answer-pane').first().waitFor()
  assert.equal(await page.locator('.answer-comparison .answer-pane').count(), 2)
  assert.equal(await page.getByLabel('本轮答题进度', { exact: true }).evaluate((el) => el.value), 1)
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    if (width === 390)
      await page.screenshot({ path: 'release/polished-practice-390.png', animations: 'disabled' })
  }
  await page.setViewportSize({ width: 390, height: 850 })
  await page.getByRole('button', { name: '问 AI', exact: true }).click()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '提问内容')
  await page.getByLabel('提问内容').fill('给一个代码例子')
  await page.getByRole('button', { name: '发送问题' }).click()
  await page.locator('.pending-message').waitFor()
  await page.waitForFunction(() => typeof window.finishPending === 'function')
  await page.evaluate(() => window.finishPending())
  await page.locator('.md-codebox').waitFor()
  await page.getByRole('button', { name: '复制代码', exact: true }).click()
  assert.equal(await page.evaluate(() => window.copyLog.at(-1)), 'int x = 1;\n')
  await page.getByRole('button', { name: '复制回复', exact: true }).click()
  assert.match(await page.evaluate(() => window.copyLog.at(-1)), /## 先理解/)
  await page.screenshot({ path: 'release/polished-tutor-390.png', animations: 'disabled' })
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    document.execCommand = (action) => {
      if (action !== 'copy') return false
      window.copyLog.push(document.activeElement.value)
      return true
    }
  })
  await page.getByRole('button', { name: '复制代码', exact: true }).click()
  assert.equal(await page.evaluate(() => window.copyLog.at(-1)), 'int x = 1;\n')
  assert.deepEqual(errors, [])
  console.log(
    'PASS: progress, answer comparison, mobile widths, immediate pending message, code & reply copy',
  )
} finally {
  await b.close()
}
