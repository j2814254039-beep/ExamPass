import { startOrdered } from './practice-helper.mjs'
import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { initialData } from '../src/features/banks/example.ts'

const captureRelease = !process.argv.includes('--skip-release-screenshots')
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
  if (captureRelease) {
    await panel.locator('.study-ai-partial').screenshot({ path: 'release/material-reply-limit.png', animations: 'disabled' })
  }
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
  if (captureRelease) await panel.screenshot({ path: 'release/material-diagnostic-390.png', animations: 'disabled' })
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
  const heading = logs.locator('.diagnostics-heading')
  const rows = logs.locator('.diagnostics-item')
  const pager = logs.locator('.pager')
  const storageKey = 'exampass.ai.diagnostics.v1'
  const readLogs = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey)
  const writeLogs = (items) => page.evaluate(({ key, items }) => {
    localStorage.setItem(key, JSON.stringify(items))
  }, { key: storageKey, items })
  const checkWidth = async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.ok(await logs.evaluate(el => el.scrollWidth <= el.clientWidth))
  }

  await heading.waitFor()
  assert.match(await heading.innerText(), /本机 AI 诊断日志/)
  assert.match(await heading.innerText(), /共 4 条 · 异常 2 条/)
  assert.equal(await logs.evaluate(el => el.open), false)
  assert.equal(await logs.locator('.diagnostics-actions').isVisible(), false)
  assert.equal(await rows.first().isVisible(), false)
  await page.setViewportSize({ width: 320, height: 850 })
  await checkWidth()
  await heading.press('Enter')
  assert.equal(await rows.count(), 4)
  assert.equal(await pager.count(), 0)
  assert.equal(await rows.locator('details[open]').count(), 0)
  const original = await readLogs()
  assert.equal(original.length, 4)
  assert.equal(original[1].id, log.id)
  const failed = rows.nth(1)
  const summary = failed.locator('summary')
  const summaryText = await summary.innerText()
  assert.match(summaryText, /失败/)
  assert.ok(summaryText.includes(log.purpose) && summaryText.includes(log.id))
  assert.equal(await summary.locator('time').getAttribute('datetime'), new Date(log.at).toISOString())
  assert.equal(await failed.locator('dl').isVisible(), false)
  assert.equal(await failed.locator('button').isVisible(), false)
  await heading.click()
  assert.equal(await rows.first().isVisible(), false)

  // Add older records while collapsed, without sending more requests.
  const records = [...original]
  for (const id of ['a00001', 'a00002', 'a00003']) {
    records.push({ ...original[0], id, at: records.at(-1).at - 60000 })
  }
  await writeLogs(records)
  await page.evaluate(() => window.dispatchEvent(new Event('storage')))
  await heading.getByText('共 7 条 · 异常 2 条').waitFor()
  assert.equal(await logs.evaluate(el => el.open), false)
  await heading.click()
  assert.equal(await rows.count(), 5)
  assert.match(await pager.innerText(), /1 \/ 2/)
  await summary.press('Space')
  assert.equal(await rows.locator('details[open]').count(), 1)
  await summary.press('Enter')
  assert.equal(await failed.locator('dl').isVisible(), false)
  await page.keyboard.press('Tab')
  assert.ok(await rows.nth(2).locator('summary').evaluate(el => el === document.activeElement))
  await summary.click()
  assert.equal(await failed.locator('.diagnostics-reason').innerText(), log.reason)
  assert.equal(await failed.locator('button').isVisible(), true)
  const metrics = await failed.locator('dl').innerText()
  for (const value of [log.model, 'HTTP 状态码', 413, log.contextChars, log.sentContextChars, '回复上限', '耗时']) {
    assert.ok(metrics.includes(String(value)), String(value))
  }
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 1200 })
    await checkWidth()
    if (width === 390) {
      await logs.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await logs.screenshot({ path: 'build/logs-check.png', animations: 'disabled' })
    }
  }
  await click('复制此条', failed)
  assert.deepEqual(JSON.parse(await page.evaluate(() => window.copies.at(-1))), original[1])
  await summary.click()
  assert.equal(await failed.locator('dl').isVisible(), false)
  await rows.first().locator('summary').click()
  const successMetrics = await rows.first().locator('dl').innerText()
  assert.match(successMetrics, /结束原因\s*stop/)
  assert.match(successMetrics, /输入 token\s*3000/)
  assert.match(successMetrics, /输出 token\s*1300/)
  await click('下一页', pager)
  assert.match(await pager.innerText(), /2 \/ 2/)
  assert.equal(await rows.count(), 2)
  assert.match(await rows.first().innerText(), /a00002/)
  await click('上一页', pager)
  assert.equal(await rows.count(), 5)
  const jump = pager.getByLabel('诊断日志目标页码')
  await jump.fill('2')
  await jump.press('Enter')
  assert.equal(await rows.count(), 2)

  // Refresh and both bulk actions must read current storage, including off-page entries.
  records.push({ ...original[0], id: 'a00004', model: 'long-model-'.repeat(20) })
  await writeLogs(records)
  await click('刷新', logs)
  assert.equal(await rows.count(), 3)
  await page.setViewportSize({ width: 320, height: 850 })
  await rows.last().locator('summary').click()
  await checkWidth()
  records.push({ ...original[0], id: 'a00005' })
  await writeLogs(records)
  await click('复制全部', logs)
  const copied = await page.evaluate(() => window.copies.at(-1))
  assert.deepEqual(JSON.parse(copied), records)
  assert.doesNotMatch(copied, /私有资料|敏感的测试问题|secret|示例长章节|部分回答/)
  records.push({ ...original[0], id: 'a00006' })
  await writeLogs(records)
  await click('导出 JSON', logs)
  const exportedLog = await page.evaluate(() => window.exported)
  assert.match(exportedLog.fileName, /^ExamPass-diagnostics-/)
  assert.deepEqual(JSON.parse(exportedLog.value), records)
  await click('清空日志', logs)
  await checkWidth()
  await click('取消', logs)
  assert.deepEqual(await readLogs(), records)
  await click('清空日志', logs)
  await click('确认清空', logs)
  assert.equal(await readLogs(), null)
  assert.equal(await rows.count(), 0)
  assert.equal(await pager.count(), 0)
  assert.match(await heading.innerText(), /共 0 条 · 异常 0 条/)
  assert.equal(await logs.locator('.diagnostics-empty').isVisible(), true)
  for (const name of ['复制全部', '导出 JSON', '清空日志']) {
    assert.ok(await logs.getByRole('button', { name }).isDisabled())
  }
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
    'PASS: long material Q&A, adjustable reply cap, manual continuation, collapsible paged diagnostics, bulk actions and compact retry',
  )
} finally {
  await browser.close()
}
