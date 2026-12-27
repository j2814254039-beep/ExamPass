import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await newOfflinePage(browser, { viewport: { width: 390, height: 850 }, locale: 'zh-CN' })
  page.setDefaultTimeout(13000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.calls = []
    window.ExamPass = {
      send(raw) {
        const { id, action, value } = JSON.parse(raw)
        let body = action === 'has' ? 'true' : ''
        let status = 200
        if (action === 'request') {
          const messages = JSON.parse(value).messages
          window.calls.push(messages)
          const questions = ['栈是____结构。', '队列是____结构。'].map((stem) => ({
            type: 'fill_blank',
            section: '数据结构',
            stem,
            options: [],
            rubric: null,
            source: { kind: 'original', refs: ['P1'] },
            answer: { origin: 'missing', refs: [], values: [] },
          }))
          const result =
            window.calls.length === 1
              ? { questions, review: [], notice: '' }
              : { answers: [{ id: 'Q2', values: ['先进先出'] }] }
          if (window.calls.length === 2) status = 429
          body = JSON.stringify({
            choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }],
            usage: { prompt_tokens: 100, completion_tokens: 30 },
          })
        }
        queueMicrotask(() => window.examReply(id, status, body))
      },
    }
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('导入')
  await page
    .getByLabel('选择文件', { exact: true })
    .setInputFiles({
      name: '试卷.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('1. 栈是____结构。\n2. 队列是____结构。\n参考答案\n1. 后进先出'),
    })
  const toggle = page.getByRole('checkbox', { name: '为无答案的原题自动生成 AI 参考答案' })
  assert.equal(await toggle.isChecked(), false)
  await toggle.check()
  await click('使用 DeepSeek 提取原题')
  const dock = page.locator('.task-dock')
  await dock.getByText(/仍有 1 题待补充/).waitFor()
  assert.equal(await dock.getByRole('button', { name: '保存到题库' }).isEnabled(), true)
  await click('仅重试补答（1 题）')
  await dock.getByText(/AI 已补答 1 题/).waitFor()
  const calls = await page.evaluate(() => window.calls)
  assert.equal(calls.length, 3)
  for (const call of calls.slice(1)) {
    assert.deepEqual(
      JSON.parse(call[1].content).questions.map((row) => row.stem),
      ['队列是____结构。'],
    )
  }
  await click('核对题目')
  await page.locator('.preview-q').first().waitFor()
  const rows = await page.locator('.preview-q').allInnerTexts()
  assert.equal(rows.length, 2)
  assert.match(rows[0], /后进先出/)
  assert.doesNotMatch(rows[0], /AI 参考答案/)
  assert.match(rows[1], /AI 参考答案[\s\S]*先进先出/)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: opt-in only, answer key first, HTTP 429 kept originals, supplement-only retry, source labels',
  )
} finally {
  await browser.close()
}
