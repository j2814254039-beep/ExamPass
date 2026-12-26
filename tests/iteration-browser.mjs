import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { initialData } from '../src/features/banks/example.ts'
import { newRun } from '../src/features/practice/progress.ts'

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
    window.chapterCalls = []
    window.ExamPass = {
      send(raw) {
        const { action, id, value } = JSON.parse(raw)
        let body = action === 'has' ? 'true' : ''
        if (action === 'request') {
          const request = JSON.parse(value)
          window.chapterCalls.push(JSON.parse(request.messages[1].content).章节)
          const note = {
            summary: '请检查**自动标注**。',
            topics: [{ title: '测试要点', content: '正文说明' }],
          }
          body = JSON.stringify({
            choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(note) } }],
          })
        }
        queueMicrotask(() => window.examReply(id, 200, body))
      },
    }
    window.readStudy = async () => {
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
  const click = (name, scope = page) => scope.getByRole('button', { name, exact: true }).click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  const data = initialData()
  data.introDismissed = true
  const first = data.banks[0]
  const bank = newRun(
    { ...structuredClone(first), id: 'second', name: '续练题库', entries: {} },
    [0, 1, 2],
    '续练测试',
  )
  bank.run.cursor = 1
  bank.entries[0].result = { values: ['A'], correct: true }
  bank.entries[0].saved = true
  bank.entries[1].draft = ['B']
  bank.rounds = Array.from({ length: 22 }, (_, i) => {
    const at = Date.now() - i * 1000
    return {
      id: 'r' + i,
      label: '场次' + i,
      section: 'all',
      at,
      ended: at,
      total: 2,
      uids: [bank.entries[2].uid, bank.entries[1].uid],
      items: [
        {
          uid: bank.entries[2].uid,
          stem: bank.questions[2].stem,
          at,
          ms: 300,
          attempt: { values: ['A'], correct: true },
        },
      ],
    }
  })
  data.banks.push(bank)
  first.pages.push({
    id: 'P900',
    label: '段落900',
    file: 'test.txt',
    text: '1. Language ____\nAnswer: Dart\nExplanation: Source text',
  })
  await page.evaluate(async (data) => {
    const db = await new Promise((resolve) => {
      const r = indexedDB.open('exampass')
      r.onsuccess = () => resolve(r.result)
    })
    await new Promise((resolve) => {
      const tx = db.transaction('study', 'readwrite')
      tx.oncomplete = resolve
      tx.objectStore('study').put(data, 'state')
    })
    db.close()
  }, data)
  await page.reload()
  await click('管理题库', page.locator('.study-bank').first())
  await click('检查漏题')
  await click('确认追加 1 道题')
  await page.waitForFunction(
    async (n) => (await window.readStudy()).banks[0].questions.length === n,
    first.questions.length + 1,
  )
  await click('检查漏题')
  assert.equal(await page.locator('.repair-item').count(), 0)
  await click('暂不追加')
  await click('记录')
  await page.locator('.unfinished-sessions .session-main').waitFor()
  await page.screenshot({ path: 'build/session-mobile.png', animations: 'disabled' })
  await page.locator('.unfinished-sessions .session-main').click()
  await page.locator('.paper .stem').waitFor()
  assert.match(await page.locator('.paper .stem').innerText(), new RegExp(bank.questions[1].stem.slice(0, 4)))
  await page.waitForFunction(async () => (await window.readStudy()).active === 'second')
  const resumed = await page.evaluate(async () => (await window.readStudy()).banks[1])
  assert.deepEqual(resumed.entries[1].draft, ['B'])
  assert.equal(resumed.run.cursor, 1)
  await click('记录')
  await click('重刷当前场次', page.locator('.unfinished-sessions'))
  await click('取消', page.locator('dialog'))
  const current = page.getByLabel('练习场次目标页码')
  await current.fill('2')
  await current.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('.session-history').length === 2)
  const row = page.locator('.session-history').first()
  assert.match(await row.innerText(), /场次20/)
  await click('重刷当前场次', row)
  await click('确认重刷')
  await page.waitForFunction(async () => (await window.readStudy()).banks[1].run.cursor === 2)
  const replay = await page.evaluate(async () => (await window.readStudy()).banks[1])
  assert.deepEqual(replay.run.ids, [2, 1])
  assert.deepEqual(replay.entries[1].draft, [])
  assert.equal(replay.entries[0].saved, true)
  assert.equal(replay.rounds.length, 22)
  await click('资料库')
  await page.locator('.note-generation-panel summary').click()
  await click('仅选择本章：栈的原理与操作')
  assert.equal(await page.locator('.note-scope-list input:checked').count(), 1)
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page
    .locator('.note-generation-panel')
    .screenshot({ path: 'build/chapter-mobile.png', animations: 'disabled' })
  await click('重新生成资料')
  await page.waitForFunction(async () =>
    (await window.readStudy()).banks[0].notes.some((n) => n.summary.includes('自动标注')),
  )
  assert.deepEqual(await page.evaluate(() => window.chapterCalls), ['栈的原理与操作'])
  await click('展开全部章节')
  await page.locator('mark[data-kind="focus"]').filter({ hasText: '自动标注' }).first().waitFor()
  const saved = await page.evaluate(async () => (await window.readStudy()).banks[0].notes)
  const other = (notes) => notes.filter((n) => n.section !== '栈的原理与操作')
  assert.deepEqual(other(saved), other(first.notes))
  assert.deepEqual(errors, [])
  console.log(
    'PASS: repair, resume, historical replay from second page, scoped generation and highlight rendering',
  )
} finally {
  await browser.close()
}
