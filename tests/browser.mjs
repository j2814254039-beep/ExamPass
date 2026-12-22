import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
import { example } from '../src/example.ts'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 920 }, locale: 'zh-CN' })
  const errors = [],
    requests = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text().slice(0, 300))
  })
  page.on('pageerror', (err) => {
    errors.push(err.message)
    console.log(err.message)
  })
  page.on('request', (req) => {
    if (req.url().startsWith('http')) requests.push(req.url())
  })
  page.setDefaultTimeout(3500)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const dialog = page.locator('dialog')
  const close = () => click('关闭')
  const shot = async (name) => page.screenshot({ path: `release/${name}.png`, fullPage: true })
  mkdirSync('release', { recursive: true })
  await page.goto(pathToFileURL(resolve('dist/ExamPass.html')).href)
  await page.locator('.stem').waitFor()
  await shot('desktop')
  for (const width of [768, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  }
  await shot('mobile')
  await page.locator('.options button').first().click()
  await page.locator('.source').click()
  assert.match(await dialog.innerText(), /第 12 页/)
  await close()
  assert.equal(await page.locator('.options button').first().getAttribute('aria-pressed'), 'true')
  await click('提交答案')
  await page.getByText('回答错误').waitFor()
  await click('查看题目出处')
  assert.match(await dialog.innerText(), /第 32 页/)
  await close()
  await click('收藏本题')
  await click('收藏')
  await dialog.getByText(/栈顶元素是多少/).waitFor()
  await close()
  await page.reload()
  await page.getByText('回答错误').waitFor()
  await click('错题本')
  await click('重新练习')
  await page.locator('.options button').nth(1).click()
  await click('提交答案')
  await page.getByText('回答正确').waitFor()
  await click('下一题')
  await click('答题卡')
  await click('第 6 题 未答')
  await page.getByLabel('你的答案').fill('后进先出，先进先出')
  await click('自行核对')
  await click('修改作答')
  assert.equal(await page.getByLabel('你的答案').inputValue(), '后进先出，先进先出')
  await click('自行核对')
  await click('回答正确')
  await click('问 AI')
  await page.locator('#secret').waitFor()
  await close()
  await page.setViewportSize({ width: 1280, height: 860 })
  await click('导入资料')
  await dialog.locator('summary').last().click()
  await click('填入示例')
  await click('本地提取')
  await click('保存并练习')
  assert.equal(await page.locator('.stem').innerText(), '栈的特点是什么？')
  await click('导入资料')
  const load = (name, buffer) =>
    page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer })
  const slide = (text) => strToU8(`<doc><p><t>${text}</t></p></doc>`)
  await load('文档.docx', Buffer.from(zipSync({ 'word/document.xml': slide('文字资料') })))
  await dialog.getByText(/核对并选择范围/).click()
  await page.getByText(/文字资料/).waitFor()
  await load('测试.pptx', Buffer.from(zipSync({ 'ppt/slides/slide1.xml': slide('栈与队列') })))
  await dialog.getByText(/栈与队列/).waitFor()
  const pdf = Buffer.from(
    '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n5 0 obj << /Length 47 >> stream\nBT /F1 18 Tf 60 650 Td (OfflinePDF) Tj ET\nendstream\nendobj\ntrailer << /Root 1 0 R /Size 6 >>\n%%EOF',
  )
  await load('测试.pdf', pdf)
  await dialog.getByText(/OfflinePDF/).waitFor()
  await close()
  await click('题库')
  await click('删除复习练习')
  await click('确认删除')
  await page
    .locator('.heading')
    .getByText(/数据结构/)
    .waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log(
    'Practice, sources, local storage, grading, bookmarks, review, import and offline network checks passed',
  )
  const source = example().questions[0]
  const question = {
    ...source,
    source: { kind: 'original', refs: ['P1'] },
    answer: { ...source.answer, refs: ['P1'] },
    explanation: { ...source.explanation, refs: ['P1'] },
  }
  // Native preview uses a mock transport only inside this isolated test page.
  await page.addInitScript(
    ({ question }) => {
      let saved = false
      window.ExamPass = {
        send(text) {
          const { id, action, value } = JSON.parse(text)
          let body = ''
          if (action === 'save') saved = !!value
          if (action === 'has') body = String(saved)
          if (action === 'request') {
            const data = JSON.parse(value)
            if (data.model !== 'deepseek-flash' || !saved || value.includes('fake-key'))
              throw Error('unexpected AI request')
            const content = data.response_format
              ? JSON.stringify({ questions: [question], review: [], notice: '' })
              : '先想想哪一个最晚入栈。'
            body = JSON.stringify({ choices: [{ message: { content } }] })
          }
          queueMicrotask(() => window.examReply(id, 200, body))
        },
      }
    },
    { question },
  )
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await click('导入资料')
  await page.locator('#secret').fill('fake-key')
  await click('保存')
  await dialog.locator('textarea').fill(example().pages[0].text)
  await click('使用 DeepSeek 提取原题')
  await click('保存并练习')
  await click('问 AI')
  await click('给我一点提示')
  await click('发送问题')
  await dialog.getByText(/哪一个最晚入栈/).waitFor()
  await close()
  await click('设置')
  await click('删除密钥')
  await page.locator('#secret[placeholder="输入你的 API Key"]').waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log('Simulated native DeepSeek extraction, tutor and credential controls passed')
} finally {
  await browser.close()
}
