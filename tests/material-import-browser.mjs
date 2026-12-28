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
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.calls = []
    window.ExamPass = {
      send(raw) {
        const { id, action, value } = JSON.parse(raw)
        let body = action === 'has' ? 'true' : ''
        if (action === 'request') {
          const payload = JSON.parse(value)
          const note = payload.messages[0].content.includes('只整理当前资料')
          window.calls.push(note ? 'notes' : 'questions')
          const result = note
            ? {
                chapterNotes: [
                  {
                    section: '独立讲义重点',
                    summary: '先进先出',
                    topics: [{ title: '队列结构', content: '按进入顺序移除', refs: ['P1', 'P99'] }],
                  },
                ],
              }
            : { questions: [], notice: '只有讲义', review: [] }
          body = JSON.stringify({
            choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }],
            usage: { prompt_tokens: 100, completion_tokens: 30 },
          })
        }
        queueMicrotask(() => window.examReply(id, 200, body))
      },
    }
    window.stored = async () => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open('exampass')
        r.onsuccess = () => resolve(r.result)
      })
      const data = await new Promise((resolve) => {
        const r = db.transaction('study').objectStore('study').get('state')
        r.onsuccess = () => resolve(r.result)
      })
      db.close()
      return data
    }
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('导入')
  await page
    .getByLabel('选择文件', { exact: true })
    .setInputFiles({
      name: '独立讲义.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('队列的特点是先进先出。'),
    })
  await page.getByText('独立讲义.txt', { exact: true }).first().waitFor()
  await page.waitForFunction(async () => !!(await window.stored())?.banks)
  const before = await page.evaluate(async () => (await window.stored()).banks.length)
  await click('只整理资料')
  await click('保存并用 AI 整理资料')
  await page.locator('.note-card').getByText('独立讲义重点', { exact: true }).first().waitFor()
  await page.waitForFunction(async () => (await window.stored()).materials?.[0]?.notes?.length)
  const data = await page.evaluate(() => window.stored())
  assert.equal(data.banks.length, before)
  assert.equal(data.materials[0].pages[0].text, '队列的特点是先进先出。')
  assert.deepEqual(data.materials[0].notes[0].topics[0].refs, ['P1'])
  assert.deepEqual(await page.evaluate(() => window.calls), ['notes'])
  await click('查看原文 · 1 页')
  await page.getByText('队列的特点是先进先出。', { exact: true }).first().waitFor()
  await page.reload()
  await click('资料库')
  await click('切换资料')
  await page.locator('.mat-item-btn').filter({ hasText: '独立讲义' }).first().click()
  await page.locator('.note-card').getByText('独立讲义重点', { exact: true }).first().waitFor()
  await click('导入')
  await page
    .getByLabel('选择文件', { exact: true })
    .setInputFiles({ name: '课件.txt', mimeType: 'text/plain', buffer: Buffer.from('进程有多种状态。') })
  await page.getByText('课件.txt', { exact: true }).first().waitFor()
  await click('使用 DeepSeek 提取原题')
  await click('转存到资料库')
  await page.waitForFunction(async () => (await window.stored()).materials?.length === 2)
  assert.equal(await page.evaluate(async () => (await window.stored()).banks.length), before)
  assert.deepEqual(await page.evaluate(() => window.calls), ['questions'])
  assert.deepEqual(errors, [])
  console.log('PASS independent notes, citations, original pages, reload, no-question conversion')
} finally {
  await browser.close()
}
