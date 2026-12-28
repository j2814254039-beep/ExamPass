import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { initialData } from '../src/features/banks/example.ts'

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await newOfflinePage(browser, { viewport: { width: 390, height: 850 }, locale: 'zh-CN' })
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS || 8000))
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = (name, root = page) => root.getByRole('button', { name, exact: true }).first().click()
  const sidebar = page.locator('.mat-sidebar')
  const rows = sidebar.locator('.mat-item-btn')
  const fits = async () => assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  const data = initialData()
  data.introDismissed = true
  data.banks[0].name = '高性能 Web 应用构建技术与知识点精讲 等 2 份资料'
  const now = Date.now()
  data.materials = [
    { id: 'copy', name: '副本.pptx', pages: data.banks[0].pages, addedAt: now + 100 },
    ...Array.from({ length: 42 }, (_, i) => ({
      id: 'doc' + i,
      name: '课程' + Math.floor(i / 7) + '/章节' + i + '.txt',
      addedAt: now - 100 * Math.floor(i / 7) + i,
      pages: [{ id: 'P1', label: '正文', text: '独立讲义第' + i + '篇' }],
    })),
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
  await page.locator('.note-card').first().waitFor()
  await page.locator('.launch-emblem').waitFor({ state: 'hidden' })
  await page.screenshot({ path: 'build/catalog-mobile.png' })
  assert.equal(await rows.count(), 0)
  assert.ok((await page.locator('.note-card').first().boundingBox()).y < 800)
  const original = page.getByRole('tab', { name: /原始文件（43 份）/ })
  await original.click()
  const pageNumber = page.getByLabel('原文目标页码')
  await pageNumber.fill('3')
  await pageNumber.press('Enter')
  await page.getByRole('tab', { name: /AI 章节/ }).click()
  await original.click()
  assert.equal(await pageNumber.inputValue(), '3')
  await page.getByRole('tab', { name: /AI 章节/ }).click()
  await click('切换资料')
  assert.equal(await rows.count(), 5)
  await page.screenshot({ path: 'build/catalog-open.png' })
  await click('下一页', sidebar)
  assert.equal(await rows.count(), 2)
  await rows.filter({ hasText: '课程5' }).click()
  assert.equal(await rows.count(), 0)
  await click('切换文件')
  await click('下一页', sidebar)
  await rows.filter({ hasText: '章节41.txt' }).click()
  await click('查看原文 · 1 页')
  await page.locator('.mat-reader').getByText('独立讲义第41篇', { exact: true }).waitFor()
  await page.setViewportSize({ width: 320, height: 820 })
  await click('切换文件')
  await fits()
  await click('切换文件')
  const upload = page.getByLabel('存入资料文件', { exact: true })
  const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })
  await upload.setInputFiles([
    file('一.txt', '小组新增甲'),
    file('副本.txt', '小组新增甲'),
    file('二.txt', '小组新增乙'),
    file('旧.txt', '独立讲义第41篇'),
  ])
  await page.getByText(/已存入 2 份资料文件。已跳过 2 份/).waitFor()
  await click('切换文件')
  assert.equal(await rows.count(), 2)
  await rows.filter({ hasText: '二.txt' }).click()
  await page.locator('.mat-reader').getByText('小组新增乙', { exact: true }).waitFor()
  await upload.setInputFiles(file('二.txt', '不同内容保留'))
  await page.locator('.mat-reader').getByText('不同内容保留', { exact: true }).waitFor()
  await page.getByRole('tab', { name: /原始文件（46 份）/ }).waitFor()
  await page.getByLabel('全文搜索').fill('独立讲义第41篇')
  await click('打开该文件')
  await page.locator('.mat-reader').getByText('独立讲义第41篇', { exact: true }).waitFor()
  await fits()
  await page.reload()
  await click('资料库')
  await click('切换资料')
  await rows.filter({ hasText: '一.txt 等 2 份资料' }).click()
  await click('切换文件')
  assert.equal(await rows.count(), 2)
  assert.deepEqual(errors, [])
  console.log('PASS mobile catalog, batch recovery, pagination, search, deduplication, persistence')
} finally {
  await browser.close()
}
