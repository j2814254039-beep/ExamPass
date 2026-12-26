import { startOrdered } from './practice-helper.mjs'
import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { initialData } from '../src/features/banks/example.ts'

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await newOfflinePage(browser, { viewport: { width: 390, height: 850 }, locale: 'zh-CN' })
  const errors = []
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click()
  await page.addInitScript(() => {
    window.sends = []
    window.copies = []
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (s) => {
          window.copies.push(s)
        },
      },
      configurable: true,
    })
    window.ExamPass = {
      send(raw) {
        const m = JSON.parse(raw)
        queueMicrotask(() => {
          if (m.action === 'export_backup') {
            window.exported = m
          }
          if (m.action !== 'request') return window.examReply(m.id, 200, m.action === 'has' ? 'true' : '')
          const n = window.sends.push(JSON.parse(m.value))
          if (n === 3) return window.examReply(m.id, 413, 'service secret')
          const content =
            n === 1 ? '**部分回答**\n<EXAMPASS_MEMORY>不应展示' : n === 2 ? '续写的内容' : '精简完成'
          window.examReply(
            m.id,
            200,
            JSON.stringify({
              choices: [{ message: { content }, finish_reason: n === 1 ? 'length' : 'stop' }],
              usage: { prompt_tokens: 3000, completion_tokens: 1300 },
            }),
          )
        })
      },
    }
  })
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  const data = initialData()
  data.introDismissed = true
  data.banks[0].notes = [
    {
      section: '示例长章节',
      summary: '这是私有资料。'.repeat(3000),
      refs: [],
      topics: [{ title: '末尾概念', content: '后进先出是栈的特点。' }],
    },
  ]
  await page.evaluate(async (data) => {
    const db = await new Promise((resolve) => {
      const r = indexedDB.open('exampass')
      r.onsuccess = () => resolve(r.result)
    })
    await new Promise((resolve, reject) => {
      const tx = db.transaction('study', 'readwrite')
      tx.oncomplete = resolve
      tx.onerror = reject
      tx.objectStore('study').put(data, 'state')
    })
    db.close()
  }, data)
  await page.reload()
  await click('资料库')
  const panel = page.locator('.study-ai').first()
  const question = panel.getByLabel('资料提问')
  await question.fill('末尾概念的应用举例')
  await click('复制上下文', panel)
  const exported = await page.evaluate(() => window.copies.at(-1))
  assert.match(exported, /末尾概念的应用举例/)
  assert.match(exported, /后进先出是栈的特点/)
  assert.equal(await page.evaluate(() => window.sends.length), 0)
  await click('发送资料问题', panel)
  await panel.locator('.md-bold').filter({ hasText: '部分回答' }).first().waitFor()
  assert.doesNotMatch(await panel.innerText(), /不应展示|EXAMPASS/)
  assert.equal(await page.evaluate(() => window.sends.length), 1)
  assert.equal(await page.evaluate(() => window.sends[0].max_tokens), 4096)
  const partialLimit = panel.getByLabel('资料问答回复上限', { exact: true })
  await partialLimit.waitFor()
  assert.equal(await partialLimit.inputValue(), '4096')
  await partialLimit.selectOption('8192')
  await page.setViewportSize({ width: 320, height: 960 })
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 390, height: 1120 })
  await panel.locator('.study-ai-partial').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await panel
    .locator('.study-ai-partial')
    .screenshot({ path: 'release/material-reply-limit.png', animations: 'disabled' })
  assert.equal(await page.evaluate(() => window.sends.length), 1)
  await click('继续回答', panel)
  await panel.getByText('续写的内容', { exact: false }).first().waitFor()
  assert.equal(await page.evaluate(() => window.sends.length), 2)
  assert.equal(await page.evaluate(() => window.sends.at(-1).max_tokens), 8192)
  assert.equal(await panel.locator('.study-ai-turn').count(), 1)
  assert.equal(await panel.locator('.reply-cost').count(), 2)
  await click('复制完整回复', panel)
  assert.equal(await page.evaluate(() => window.copies.at(-1)), '**部分回答**\n\n续写的内容')
  await click('打开设置')
  const settingsLimit = page.getByLabel('资料问答回复上限', { exact: true })
  await settingsLimit.waitFor()
  assert.equal(await settingsLimit.inputValue(), '8192')
  await settingsLimit.selectOption('16384')
  await click('资料库')
  await question.waitFor()
  await question.fill('敏感的测试问题')
  await click('发送资料问题', panel)
  await panel.getByRole('alert').waitFor()
  assert.equal(await page.evaluate(() => window.sends.length), 3)
  assert.equal(await page.evaluate(() => window.sends.at(-1).max_tokens), 16384)
  assert.match(await panel.getByRole('alert').innerText(), /413.*诊断编号/)
  assert.equal(await question.inputValue(), '敏感的测试问题')
  await panel.locator('.study-ai-diagnostic summary').click()
  await page.setViewportSize({ width: 390, height: 1350 })
  await panel.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await panel.screenshot({ path: 'release/material-diagnostic-390.png', animations: 'disabled' })
  await click('复制本次诊断', panel)
  const json = await page.evaluate(() => window.copies.at(-1))
  assert.doesNotMatch(json, /私有资料|敏感的测试问题|secret|示例长章节|部分回答/)
  const log = JSON.parse(json)
  assert.equal(log.status, 413)
  assert.ok(log.contextChars > 16000 && log.sentContextChars <= 12000)
  const normalInputLength = await page.evaluate(() => window.sends[2].messages.at(-1).content.length)
  await click('用精简资料重试', panel)
  await panel.getByText('精简完成').waitFor()
  assert.equal(await page.evaluate(() => window.sends.length), 4)
  assert.equal(await page.evaluate(() => window.sends.at(-1).max_tokens), 16384)
  assert.ok(
    (await page.evaluate(() => window.sends.at(-1).messages.at(-1).content.length)) < normalInputLength,
  )
  await page.reload()
  await click('打开设置')
  const persistedLimit = page.getByLabel('资料问答回复上限', { exact: true })
  await persistedLimit.waitFor()
  assert.equal(await persistedLimit.inputValue(), '16384')
  const logs = page.locator('.diagnostics-panel')
  await logs.waitFor()
  await click('复制全部', logs)
  const records = await page.evaluate(() => window.copies.at(-1))
  assert.equal(JSON.parse(records).length, 4)
  assert.doesNotMatch(records, /私有资料|敏感的测试问题|secret|示例长章节|部分回答/)
  assert.equal(await logs.locator('.diagnostics-item').count(), 4)
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await click('导出 JSON', logs)
  const exportedLog = await page.evaluate(() => window.exported)
  assert.match(exportedLog.fileName, /^ExamPass-diagnostics-/)
  assert.equal(exportedLog.value, records)
  await click('清空日志', logs)
  await click('确认清空', logs)
  assert.equal(await logs.locator('.diagnostics-item').count(), 0)
  const noKey = await newOfflinePage(browser, { viewport: { width: 320, height: 790 }, locale: 'zh-CN' })
  noKey.setDefaultTimeout(12000)
  noKey.on('pageerror', (e) => errors.push(e.message))
  await noKey.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (s) => {
          window.lastCopy = s
        },
      },
      configurable: true,
    })
  })
  await noKey.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导', noKey)
  await startOrdered(noKey)
  await click('问 AI', noKey)
  await noKey.getByLabel('提问内容').fill('无密钥时的提问')
  await click('复制上下文', noKey.locator('.tutor-card'))
  assert.match(await noKey.evaluate(() => window.lastCopy), /无密钥时的提问/)
  assert.ok(await noKey.evaluate(() => document.body.scrollWidth <= innerWidth))
  await click('助手', noKey)
  await noKey.getByLabel('向站内 AI 助手提问').fill('独立会话')
  await click('复制上下文', noKey.locator('.assistant-chat'))
  assert.equal(await noKey.evaluate(() => window.lastCopy), '当前输入：独立会话')
  assert.ok(await noKey.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log(
    'PASS: long material Q&A, adjustable reply cap, manual continuation, safe local diagnostics and compact retry',
  )
} finally {
  await browser.close()
}
