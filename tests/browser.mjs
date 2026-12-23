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
  page.setDefaultTimeout(4500)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const main = page.locator('main')
  const fits = async () => assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  // Canvas normalizes CSS color-mix() and literal colors to the same sRGB pixels.
  const buttonFill = async (button) => {
    const { ratio, fill } = await button.evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((animation) => animation.finished))
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      function luminance(color) {
        ctx.clearRect(0, 0, 1, 1)
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data
        if (alpha !== 255) throw Error('Expected an opaque button color: ' + color)
        const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        return 0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255)
      }
      const { color, backgroundColor: fill } = getComputedStyle(el)
      const [low, high] = [luminance(color), luminance(fill)].sort((a, b) => a - b)
      return { ratio: (high + 0.05) / (low + 0.05), fill }
    })
    assert.ok(ratio >= 4.5, `${button} text contrast was ${ratio.toFixed(2)}:1`)
    return fill
  }
  const hasArt = (selector, pseudo, name) =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (el, [part, key]) => {
          const art = getComputedStyle(el)
            .getPropertyValue('--art-' + key)
            .trim()
          const style = getComputedStyle(el, part)
          return (
            art.includes('data:image/webp') && style.backgroundImage.includes(art) && style.display !== 'none'
          )
        },
        [pseudo, name],
      )
  const shot = async (name) => page.screenshot({ path: `release/${name}.png`, fullPage: true })
  mkdirSync('release', { recursive: true })

  await page.goto(pathToFileURL(resolve('dist/ExamPass.html')).href)
  // Default landing page is Home index dashboard, not directly the practice quiz
  await page.locator('.quick-start').waitFor()
  await page.locator('html[data-theme="minimal-light"]').waitFor()
  const intro = page.getByRole('region', { name: '新手引导' })
  await intro.waitFor()
  await shot('welcome-desktop')
  await click('跳过引导')
  await intro.waitFor({ state: 'hidden' })
  await page.reload()
  await page.locator('.home-hero').waitFor()
  assert.equal(await intro.count(), 0)
  await shot('desktop')
  await click('设置')
  await click('重看新手引导')
  const currentTopic = intro.locator('[aria-current="step"]')
  assert.equal(await currentTopic.innerText(), '首页')
  await click('先做一道题')
  await page.locator('.stem').waitFor()
  assert.equal(await currentTopic.innerText(), '练习')
  await page.waitForTimeout(120)
  await page.reload()
  await page.locator('.stem').waitFor()
  assert.equal(await currentTopic.innerText(), '练习')
  await click('下一步，查资料')
  assert.equal(await currentTopic.innerText(), '资料')
  await click('下一步，看题库')
  await page.locator('.bank-card').first().waitFor()
  await click('下一步，看收藏')
  await page.getByRole('heading', { name: '我的收藏' }).waitFor()
  await click('引导上一步')
  assert.equal(await currentTopic.innerText(), '题库')
  await intro.locator('.intro-topics').click()
  await click('引导第 6 步，设置')
  await page.locator('.guide-body img').waitFor()
  await shot('intro-api-desktop')
  await click('暂不配置，去导入')
  await page.locator('.upload').waitFor()
  assert.equal(await currentTopic.innerText(), '导入')
  assert.deepEqual(requests, [])
  await click('完成引导')
  await intro.waitFor({ state: 'hidden' })
  await page.waitForTimeout(120)
  await page.reload()
  await page.locator('.home-hero').waitFor()
  assert.equal(await intro.count(), 0)
  await click('新手引导')
  await click('配置 API')
  await click('跳过引导')
  assert.equal(await page.locator('.guide-body img').count(), 0)
  await click('首页')
  assert.equal(await intro.count(), 0)

  // Verify every asset decodes offline, including poses used only after interaction.
  await click('设置')
  const guideName = 'API是什么，要怎么获得？'
  const help = page.locator('.page-view > .api-guide')
  const launch = help.getByRole('button', { name: guideName })
  const keyHelp = page.locator('.keybox .api-guide')
  const keyLaunch = keyHelp.getByRole('button', { name: guideName })
  await launch.waitFor()
  assert.equal(await launch.getAttribute('aria-expanded'), 'false')
  await launch.click()
  assert.equal(await btn('电脑图解').getAttribute('aria-pressed'), 'true')
  assert.match(await help.innerText(), /完整密钥只显示一次.*丢失只能重新生成/)
  for (const device of ['手机图解', '电脑图解']) {
    await click(device)
    for (let step = 1; step <= 5; step++) {
      const img = help.locator('img')
      const portrait = await img.evaluate(async (el) => {
        await el.decode()
        return el.naturalHeight > el.naturalWidth
      })
      assert.equal(portrait, device === '手机图解')
      assert.ok((await help.innerText()).includes('第 ' + step + ' / 5 步'))
      if (step < 5) await click('下一步')
    }
    if (device === '手机图解') for (let step = 4; step > 0; step--) await click('上一步')
  }
  await help.screenshot({ path: 'release/guide-desktop.png' })
  await click('去填密钥')
  assert.ok(await page.locator('#secret').evaluate((el) => document.activeElement === el))
  const notice = page.getByRole('complementary', { name: '联网与费用说明' })
  assert.match(await notice.innerText(), /只连接 DeepSeek 官方接口/)
  assert.match(await notice.innerText(), /小文件.*AI 消费明细.*用量信息.*官方账单/s)
  assert.match(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'),
    /connect-src https:\/\/api\.deepseek\.com https:\/\/orzzz\.ltd\/exampass\/version\.json;/)
  await launch.click()
  assert.ok(await notice.isVisible())
  await launch.click()
  const keysLink = help.locator('a')
  assert.equal(await keysLink.getAttribute('href'), 'https://platform.deepseek.com/api_keys')
  assert.equal(await keysLink.getAttribute('target'), '_blank')
  await launch.click()
  await page.locator('#secret').fill('unsaved-preview')
  await keyLaunch.click()
  await keyHelp.locator('img').waitFor()
  await keyHelp.getByRole('button', { name: '下一步' }).click()
  assert.match(await keyHelp.innerText(), /找到密钥管理/)
  await keyLaunch.click()
  assert.equal(await page.locator('#secret').inputValue(), 'unsaved-preview')
  await page.locator('#secret').clear()
  const imageCount = await page.locator('.theme-card').evaluateAll(async (cards) => {
    const images = new Set()
    for (const card of cards) {
      const style = getComputedStyle(card)
      for (const key of Array.from(style).filter((key) => key.startsWith('--art-'))) {
        const image = new Image()
        image.src = style.getPropertyValue(key).trim().slice(5, -2)
        await image.decode()
        images.add(image.src)
      }
    }
    return images.size
  })
  assert.equal(imageCount, 44)
  const palettes = new Set()
  const tabIcons = new Set()
  const logo = page.locator('.rail .app-logo')
  const logoUrl = await logo.getAttribute('src')
  assert.ok(logoUrl.startsWith('data:image/png;base64,'))
  assert.equal(await page.locator('.mobile-bar .app-logo').getAttribute('src'), logoUrl)
  assert.ok(await page.locator('link[rel="icon"]').evaluate(async (link) => {
    const image = new Image()
    image.src = link.href
    await image.decode()
    return image.naturalWidth === 48 && image.naturalHeight === 48
  }))
  for (const theme of ['sakura', 'night', 'manga', 'anime']) {
    await page.locator(`[data-art="${theme}"]`).click()
    await page.locator(`html[data-theme="${theme}"]`).waitFor()
    await buttonFill(launch)
    await click('首页')
    assert.ok(await hasArt('.home-hero', null, 'scene'))
    assert.ok(await hasArt('.home-hero', '::after', 'main'))
    await logo.evaluate((el) => el.decode())
    const currentLogo = await logo.getAttribute('src')
    assert.ok(currentLogo.startsWith('data:image/png;base64,'))
    assert.ok((await page.locator('.mobile-bar .app-logo').getAttribute('src')) === currentLogo)
    palettes.add(currentLogo)
    tabIcons.add(await page.locator('link[rel="icon"]').evaluate(async (link) => {
      const image = new Image()
      image.src = link.href
      await image.decode()
      return image.src
    }))
    assert.notEqual(await buttonFill(btn('配置并开始刷题')), await buttonFill(btn('继续当前题目')))
    await btn('考点资料').hover()
    await buttonFill(btn('考点资料'))
    await page.locator('.hero-light').hover()
    assert.ok(await hasArt('.home-hero', '::after', 'go'))
    await page.locator('.rail-nav button[data-pose="read"]').hover()
    assert.ok(await hasArt('.rail-nav button[data-pose="read"]', '::after', 'read'))
    await page.locator('.rail-import').hover()
    assert.ok(await hasArt('.rail-import svg', null, 'books'))
    await click('继续当前题目')
    assert.notEqual(await buttonFill(btn('提交答案')), await buttonFill(btn('问 AI')))
    await click('导入资料')
    await page.locator('.upload-btns .outline').first().hover()
    await buttonFill(page.locator('.upload-btns .outline').first())
    assert.notEqual(await buttonFill(btn('只提取原题')), await buttonFill(page.locator('.muted-action')))
    await click('设置')
  }
  assert.equal(palettes.size, 4)
  assert.equal(tabIcons.size, 4)
  assert.ok(logoUrl.startsWith('data:image/png;base64,'))
  const decorations = page.getByLabel('显示角色贴纸和主题背景')
  await decorations.uncheck()
  await page.reload()
  await page.locator('.home-hero').waitFor()
  await page.locator('html[data-theme="anime"]').waitFor()
  assert.equal(await hasArt('.home-hero', '::after', 'main'), false)
  await click('设置')
  await decorations.check()
  await click('首页')
  await click('继续当前题目')
  await click('专注模式')
  assert.equal(await hasArt('.ask svg', null, 'chat'), false)
  await click('退出专注')
  assert.ok(await hasArt('.ask svg', null, 'chat'))
  await click('首页')
  await page.mouse.move(0, 0)
  for (const width of [901, 768, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await fits()
    // A long imported filename must wrap above the actions, clear of the portrait.
    assert.ok(
      await page.locator('.home-hero').evaluate((hero) => {
        const title = hero.querySelector('h1')
        const original = title.textContent
        title.textContent = 'VeryLongBankName'.repeat(5)
        const portrait = getComputedStyle(hero, '::after')
        const bounds = hero.getBoundingClientRect()
        const left = bounds.right - parseFloat(portrait.right) - parseFloat(portrait.width)
        const top = bounds.bottom - parseFloat(portrait.height)
        const fits = [...hero.querySelectorAll('h1, p, button')].every((element) => {
          const rect = element.getBoundingClientRect()
          return rect.right <= left || rect.bottom <= top
        })
        title.textContent = original
        return fits && hero.scrollWidth <= hero.clientWidth
      }),
    )
    const height = await page
      .locator('.rail-nav [aria-current]')
      .evaluate((el) => parseFloat(getComputedStyle(el, '::after').height))
    assert.ok(height >= 24)
  }
  await shot('mobile')

  // Enter practice from Home index page
  await click('继续当前题目')
  await page.locator('.stem').waitFor()
  // Inline AI tutor is embedded directly inside the practice page (no modal dialog).
  await page.locator('.tutor-card').waitFor()

  // Practice -> full-page source view -> back preserves draft selection
  const inactiveSubmit = await buttonFill(btn('提交答案'))
  await page.locator('.options button').first().click()
  assert.notEqual(await buttonFill(btn('提交答案')), inactiveSubmit)
  await page.locator('.source').click()
  assert.equal(await page.locator('dialog').count(), 0)
  assert.match(await main.innerText(), /第 12 页/)
  await click('返回当前题')
  assert.equal(await page.locator('.options button').first().getAttribute('aria-pressed'), 'true')

  // Submit wrong answer -> check full-page source with answer page
  await click('提交答案')
  await page.getByText('回答错误').waitFor()
  assert.ok(await hasArt('.feedback h3', '::before', 'oops'))
  await fits()
  await click('查看题目出处')
  assert.match(await main.innerText(), /第 32 页/)
  await click('返回当前题')

  // Bookmark -> full-page Saved view -> reload persistence -> Per-bank Wrong book in Bank Management
  await click('收藏本题')
  assert.ok(await hasArt('.tools .icon svg', null, 'love'))
  await click('收藏')
  assert.equal(await page.locator('dialog').count(), 0)
  await main.getByText(/栈顶元素是多少/).waitFor()
  await click('返回练习')
  await page.reload()
  // Reload lands on Home index; click 继续当前题目 to verify persisted practice state
  await click('继续当前题目')
  await page.getByText('回答错误').waitFor()
  await click('题库')
  assert.equal(await page.locator('dialog').count(), 0)
  await page.getByRole('button', { name: /错题本 \(1\)/ }).click()
  await main.getByText(/栈顶元素是多少/).waitFor()
  await click('重新练习')
  await page.locator('.options button').nth(1).click()
  await click('提交答案')
  await page.getByText('回答正确').waitFor()
  assert.ok(await hasArt('.feedback h3', '::before', 'cheer'))
  await click('退出专项，查看全部')
  await click('下一题')
  await click('答题卡')
  await click('第 6 题 未答')
  await page.getByLabel('你的答案').fill('后进先出，先进先出')
  await click('自行核对')
  await click('修改作答')
  assert.equal(await page.getByLabel('你的答案').inputValue(), '后进先出，先进先出')
  await click('自行核对')
  await click('回答正确')

  // Bank Management: chapter grouping, type stats and scoped practice
  await click('题库')
  await click('管理题库')
  await main.getByRole('heading', { name: '队列与典型应用' }).waitFor()
  await page.getByRole('tab', { name: /题型与结构/ }).click()
  await main.getByText('题型分布管理').waitFor()
  await page.getByRole('button', { name: '专练该题型' }).first().click()
  await page.locator('.scope-banner').waitFor()
  await click('退出专项，查看全部')

  // Practice Setup: triggered BEFORE practicing via 题库管理 -> 练习
  await click('题库')
  await click('管理题库')
  await main.getByRole('button', { name: '练习', exact: true }).click()
  assert.equal(await page.locator('dialog').count(), 0)
  await page.getByLabel('单次刷题数').selectOption('5')
  await page.getByLabel('刷法').selectOption('ordered')
  await page.getByLabel('已做题目过滤').selectOption('skip_correct')
  await page.getByRole('button', { name: /开始本轮练习/ }).click()
  await page.locator('.scope-banner').waitFor()
  assert.match(await page.locator('.number').innerText(), /\/\s*5/)
  await click('退出专项，查看全部')

  // Inline AI tutor is directly accessible on the practice page
  await click('问 AI')
  assert.equal(await page.locator('dialog').count(), 0)
  await page.locator('.tutor-card #secret').waitFor()
  await keyLaunch.click()
  await page.locator('.tutor-card .api-guide a').waitFor()

  // Materials library: structured AI notes view + standalone file + full-text search
  await click('资料库')
  assert.equal(await page.locator('dialog').count(), 0)
  await main.getByText('易错提醒').first().waitFor()
  await fits()
  await page.getByLabel('存入资料文件', { exact: true }).setInputFiles({
    name: '独立讲义.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('红黑树是一种自平衡二叉搜索树，查询复杂度为 O(log n)。'),
  })
  await main.getByText('独立讲义.txt').first().waitFor()
  await main.locator('.mat-search-bar input').fill('红黑树')
  await main.getByText(/自平衡二叉搜索树/).waitFor()
  await main.locator('.mat-search-bar input').fill('')

  // Full-page Import workspace: offline local extract + multi-file docx/pptx/pdf
  await page.setViewportSize({ width: 1280, height: 860 })
  await click('导入资料')
  assert.ok(await hasArt('.upload', '::before', 'books'))
  assert.equal(await page.locator('dialog').count(), 0)
  await main.locator('summary').last().click()
  await click('填入示例')
  await click('本地提取')
  await page.getByRole('button', { name: '保存并练习' }).first().click()
  assert.equal(await page.locator('.stem').innerText(), '栈的特点是什么？')

  await click('导入资料')
  const load = (files) => page.getByLabel('选择文件', { exact: true }).setInputFiles(files)
  const slide = (text) => strToU8(`<doc><p><t>${text}</t></p></doc>`)
  const pdf = Buffer.from(
    '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n5 0 obj << /Length 47 >> stream\nBT /F1 18 Tf 60 650 Td (OfflinePDF) Tj ET\nendstream\nendobj\ntrailer << /Root 1 0 R /Size 6 >>\n%%EOF',
  )
  await load([
    {
      name: '文档.docx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(zipSync({ 'word/document.xml': slide('文字资料') })),
    },
    {
      name: '测试.pptx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from(zipSync({ 'ppt/slides/slide1.xml': slide('栈与队列') })),
    },
    {
      name: '测试.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    },
  ])
  await main.getByText('文档.docx').waitFor()
  assert.ok(await hasArt('.upload', '::before', 'cheer'))
  await main.getByText('测试.pptx').waitFor()
  await main.getByText('测试.pdf').waitFor()
  await click('返回练习')

  // Full-page Banks view: delete imported bank then enter practice setup -> resume
  await click('题库')
  assert.equal(await page.locator('dialog').count(), 0)
  await click('删除复习练习')
  await click('确认删除')
  await main.getByRole('button', { name: '练习', exact: true }).click()
  await click('继续当前答题')
  await page
    .locator('.heading')
    .getByText(/数据结构/)
    .waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log(
    'Full-page views, inline tutor, multi-file import, storage, grading, bookmarks and offline checks passed',
  )

  // Simulated native DeepSeek: per-file processing + style template generation + inline tutor
  const source = example().questions[0]
  const derivedQ = example().questions[2]
  await page.addInitScript(
    ({ source, derivedQ }) => {
      let saved = false
      let calls = 0
      window.__aiCalls = 0
      window.ExamPass = {
        send(text) {
          const { id, action, value } = JSON.parse(text)
          let body = ''
          if (action === 'save') saved = !!value
          if (action === 'has') body = String(saved)
          if (action === 'models') {
            body = JSON.stringify({
              data: [{ id: 'deepseek-chat' }, { id: 'deepseek-flash' }, { id: 'gpt-4o-mini' }],
            })
          }
          if (action === 'request') {
            const data = JSON.parse(value)
            if (data.model !== 'deepseek-flash' || !saved || value.includes('fake-key'))
              throw Error('unexpected AI request')
            calls++
            window.__aiCalls = calls
            const userMsg = data.messages[1]?.content || ''
            let content = '先想想哪一个最晚入栈。'
            if (data.response_format) {
              if (userMsg.includes('"本章题目要点"')) {
                content = JSON.stringify({
                  summary: '由 AI 在出题时同步产出的章节复习要点。',
                  topics: [{ title: '同步考点', content: '后进先出是栈最核心的操作约束。' }],
                  trap: '注意区分栈顶与队首的操作位置。',
                  code: 'stack.push(x); stack.pop();',
                })
              } else if (userMsg.includes('"资料骨架"') && !userMsg.includes('"现有章节抽样"')) {
                content = JSON.stringify({ chapters: ['Ch 1 · 栈的原理', 'Ch 2 · 队列应用'] })
              } else if (userMsg.includes('"现有章节抽样"')) {
                content = JSON.stringify({ chapters: ['AI归纳·核心栈', 'AI归纳·核心队列'] })
              } else if (userMsg.includes('"chapters"') && userMsg.includes('"题目"')) {
                const payload = JSON.parse(userMsg)
                content = JSON.stringify({
                  indices: payload.题目.map((_, idx) => idx % payload.chapters.length),
                })
              } else {
                const pRef = (userMsg.match(/\[(P\d+)\]/) || [, 'P1'])[1]
                if (userMsg.includes('风格样例')) {
                  const q = {
                    ...derivedQ,
                    stem: '仿照模板生成的新题：关于数据结构核心特性的判断',
                    source: { kind: 'derived', refs: [pRef] },
                    answer: { ...derivedQ.answer, refs: [pRef] },
                    explanation: { ...derivedQ.explanation, refs: [pRef] },
                  }
                  content = JSON.stringify({ questions: [q], review: [], notice: '' })
                } else {
                  const q = {
                    ...source,
                    source: { kind: 'original', refs: [pRef] },
                    answer: { ...source.answer, refs: [pRef] },
                    explanation: { ...source.explanation, refs: [pRef] },
                  }
                  content = JSON.stringify({ questions: [q], review: [], notice: '' })
                }
              }
            }
            body = JSON.stringify({
              usage: { prompt_tokens: 120, prompt_cache_hit_tokens: 20, completion_tokens: 30 },
              choices: [{ message: { content } }],
            })
          }
          queueMicrotask(() => window.examReply(id, 200, body))
        },
      }
    },
    { source, derivedQ },
  )
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await click('导入资料')
  await page.locator('#secret').fill('fake-key')
  await click('保存')

  // An oversized file must not silently turn a single request into many.
  await load({ name: '长讲义.txt', mimeType: 'text/plain', buffer: Buffer.from('课件'.repeat(21000)) })
  await main.getByText('长讲义.txt', { exact: true }).waitFor()
  assert.equal(await btn('一次性合并交给 AI').getAttribute('aria-pressed'), 'true')
  await click('使用 DeepSeek 提取原题')
  assert.match(await main.getByRole('alert').innerText(), /40,000/)
  assert.equal(await page.evaluate(() => window.__aiCalls), 0)
  await click('返回练习')
  await click('导入资料')

  // Test 1: per-file concurrent background processing does NOT block main page
  await page.getByLabel('选择文件', { exact: true }).setInputFiles([
    { name: '第一章.txt', mimeType: 'text/plain', buffer: Buffer.from(example().pages[0].text) },
    { name: '第二章.txt', mimeType: 'text/plain', buffer: Buffer.from(example().pages[0].text + '\n补充') },
  ])
  await click('逐文件并发调用 AI')
  await click('使用 DeepSeek 提取原题')
  // Immediately switch back to Practice while background tasks run; main page stays interactive.
  await click('返回练习')
  await page.locator('.stem').waitFor()
  const dock = page.locator('.task-dock')
  await dock.waitFor()
  await dock.getByRole('button', { name: '保存并练习' }).click()
  assert.ok((await page.evaluate(() => window.__aiCalls)) >= 2)

  // Inline AI tutor conversation persists right inside the practice page
  await click('问 AI')
  await click('给我一点提示')
  await page.getByRole('button', { name: '发送问题' }).click()
  await page
    .locator('.tutor-card')
    .getByText(/哪一个最晚入栈/)
    .waitFor()
  assert.equal(await page.locator('dialog').count(), 0)

  await page
    .locator('.tutor-card .request-cost')
    .getByText(/150 tokens/)
    .waitFor()
  await click('AI 消费明细')
  const requestCount = await page.evaluate(() => window.__aiCalls)
  const ledger = page.locator('.usage-view')
  assert.equal(await ledger.locator('.history details').count(), requestCount)
  assert.match(await ledger.innerText(), /题目追问/)
  assert.match(await ledger.innerText(), /约 ¥0\./)
  await shot('cost-example')
  await click('返回')
  await click('题库')
  await page.locator('.bank-card.active .bank-cost').click()
  assert.equal(await ledger.locator('.history details').count(), requestCount)
  await click('返回')
  await page.setViewportSize({ width: 320, height: 760 })
  await click('AI 消费明细')
  await fits()
  await ledger.locator('.history summary').first().click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: 'release/cost-mobile.png' })
  await fits()
  await click('返回')
  await page.setViewportSize({ width: 1280, height: 860 })

  // Test 2: style template generation mode via background dock -> full-page review -> save
  await page.locator('.rail-import').click()
  await click('按模板风格')
  await page.getByLabel('选择文件', { exact: true }).setInputFiles({
    name: '讲义.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('栈是一种后进先出的线性表，队列是一种先进先出的线性表。'),
  })
  await page.getByLabel('选择模板文件').setInputFiles([
    { name: '模板1.txt', mimeType: 'text/plain', buffer: Buffer.from('示例题1：栈的特征是什么？') },
    { name: '模板2.txt', mimeType: 'text/plain', buffer: Buffer.from('示例题2：队列的特征是什么？') },
  ])
  const beforeCombined = await page.evaluate(() => window.__aiCalls)
  await click('使用 DeepSeek 按模板出题')
  await dock.getByRole('button', { name: '核对题目' }).click()
  await page.getByRole('button', { name: '保存并练习' }).first().click()
  await page
    .locator('.stem')
    .getByText(/仿照模板生成的新题/)
    .waitFor()
  assert.equal(await page.evaluate(() => window.__aiCalls), beforeCombined + 1)

  // Test 3: experimental prompt-driven AI section organization + undo inside Bank Management
  await click('题库')
  await page.getByRole('button', { name: '管理题库' }).last().click()
  await main.locator('.ai-org-summary').click()
  await page.getByLabel('AI 整理题库提示词').fill('按核心知识点归为两章')
  await click('执行 AI 整理')
  await main.getByRole('heading', { name: 'AI归纳·核心栈' }).waitFor()
  await click('撤销本次整理')

  // Full-page Settings view: custom AI channel, key check + model fetch, sampling params, persona prompt & delete key
  await click('设置')
  assert.equal(await page.locator('dialog').count(), 0)
  assert.equal(await notice.count(), 0)
  await page.getByLabel('接口地址（API URL）').fill('https://api.openai.com/v1')
  await click('校验并获取模型')
  await main.getByText(/连接成功，Key 有效（已获取 3 个模型）/).waitFor()
  await page.getByLabel(/选择已获取的模型/).selectOption('gpt-4o-mini')
  assert.equal(await page.getByLabel('模型名称（Model）').inputValue(), 'gpt-4o-mini')
  await page.getByLabel('温度 (0~2)').fill('0.7')
  await page.getByLabel('重复惩罚 (-2~2)').fill('0.2')
  await page.getByLabel('人设提示词（System Prompt）').fill('你是耐心的指导老师。')
  await click('恢复默认')
  assert.equal(await page.getByLabel('模型名称（Model）').inputValue(), 'deepseek-flash')
  assert.equal(await main.getByText(/连接成功，Key 有效/).count(), 0)
  await click('删除密钥')
  await page.locator('#secret[placeholder="输入你的 API Key"]').waitFor()
  await click('AI 消费明细')
  const calls = await page.evaluate(() => window.__aiCalls)
  assert.equal(await ledger.locator('.history details').count(), calls + 1)
  assert.match(await ledger.innerText(), /校验模型/)
  await page.reload()
  await click('AI 消费明细')
  assert.equal(await ledger.locator('.history details').count(), calls + 1)
  await click('返回')
  await click('题库')
  await page.locator('.bank-card.active button[title="删除题库"]').click()
  await click('确认删除')
  await click('AI 消费明细')
  assert.equal(await ledger.locator('.history details').count(), calls + 1)
  assert.match(await ledger.innerText(), /已删除或未保存/)
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log('Simulated native per-file AI, style template generation, inline tutor and settings passed')

  // Both deletion entry points must work when the built-in bank is the last one.
  const fresh = await browser.newPage({ viewport: { width: 360, height: 800 }, locale: 'zh-CN' })
  fresh.setDefaultTimeout(5000)
  fresh.on('pageerror', (err) => errors.push(err.message))
  const press = (name) => fresh.getByRole('button', { name, exact: true }).click()
  await fresh.goto(pathToFileURL(resolve('dist/ExamPass.html')).href)
  await fresh.locator('.quick-start').waitFor()
  assert.ok(await fresh.evaluate(() => document.body.scrollWidth <= innerWidth))
  await fresh.screenshot({ path: 'release/welcome-mobile.png' })
  // Use a fake models response. Reading the guide and saving a key must not contact any service.
  await fresh.evaluate(() => {
    window.checks = []
    window.fetch = async (url) => {
      window.checks.push(url)
      return Response.json({ data: [{ id: 'deepseek-flash' }] })
    }
  })
  await press('先做一道题')
  await fresh.locator('.options > button').first().click()
  await fresh.getByText('提交后就能看到解析', { exact: true }).waitFor()
  await press('提交答案')
  await fresh.getByText('读完解析，回到原文核对').waitFor()
  await press('下一步，查资料')
  await fresh.getByText('找到这道题的原文了').waitFor()
  await press('首页')
  await press('配置 API')
  await press('引导上一步')
  await fresh.locator('.intro-home').waitFor()
  await press('配置 API')
  await fresh.locator('.guide-body img.phone-step').waitFor()
  await fresh.mouse.move(0, 0)
  await fresh.locator('.quick-start').evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  )
  await fresh.screenshot({ path: 'release/intro-api-mobile.png' })
  await press('看图获取密钥')
  await fresh.waitForFunction(() => document.activeElement.matches('.guide-panel'))
  assert.ok(await fresh.locator('.guide-panel:visible').evaluate((el) => el.getBoundingClientRect().top >= 60))
  for (let i = 1; i < 5; i++) await press('下一步')
  await press('去填密钥')
  assert.ok(await fresh.locator('#secret').evaluate((el) => document.activeElement === el))
  await fresh.locator('#secret').fill('example-only')
  await press('保存')
  await fresh.getByText(/密钥已保存，可以检查连接/).waitFor()
  await press('去校验')
  assert.ok(await fresh.locator('#guide-check').evaluate((el) => document.activeElement === el))
  assert.deepEqual(await fresh.evaluate(() => window.checks), [])
  await press('校验并获取模型')
  await fresh.getByText(/连接成功，Key 有效/).waitFor()
  assert.deepEqual(await fresh.evaluate(() => window.checks), ['https://api.deepseek.com/models'])
  await press('继续导入资料')
  await press('完成引导')
  await fresh.locator('.upload').waitFor()
  await press('题库')
  await press('删除数据结构 · 栈与队列')
  await press('关闭')
  await press('管理题库')
  await press('删除题库')
  await press('确认删除')
  await fresh.getByText('还没有题库').waitFor()
  await fresh.reload()
  await fresh.getByText('还没有题库').waitFor()
  await fresh.screenshot({ path: 'release/empty-banks.png' })
  await press('新手引导')
  await fresh.getByText('从一份练习资料开始').waitFor()
  await press('跳过引导')
  assert.equal(await fresh.locator('.bank-card').count(), 0)
  await press('打开设置')
  const mobileHelp = fresh.locator('.page-view > .api-guide')
  const mobileLaunch = mobileHelp.getByRole('button', { name: guideName })
  await mobileLaunch.click()
  assert.equal(await fresh.getByRole('button', { name: '手机图解' }).getAttribute('aria-pressed'), 'true')
  await mobileHelp.locator('.guide-body').evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top))
  await press('下一步')
  await fresh.getByText(/三条横线/).waitFor()
  await fresh.waitForFunction(() => document.querySelector('.guide-body img').getBoundingClientRect().top >= 60)
  assert.ok(await fresh.evaluate(() => document.body.scrollWidth <= innerWidth))
  // Capture the whole scrollable guide without repeating the fixed application navigation over it.
  await mobileHelp.screenshot({
    path: 'release/guide-mobile.png',
    style: '.mobile-bar, .rail { visibility: hidden !important; }',
  })
  await mobileLaunch.click()
  const mobileKeyHelp = fresh.locator('.keybox .api-guide')
  const mobileKeyLaunch = mobileKeyHelp.getByRole('button', { name: guideName })
  await mobileKeyLaunch.click()
  await mobileKeyHelp.locator('img.phone-step').waitFor()
  assert.ok(await fresh.evaluate(() => document.body.scrollWidth <= innerWidth))
  await mobileKeyLaunch.click()
  await fresh.locator('.api-notice').screenshot({ path: 'release/web-api-notice.png' })
  await fresh.locator('.keybox').screenshot({
    path: 'release/new-user-help.png',
    style: '.mobile-bar, .rail { visibility: hidden !important; }',
  })
  await press('返回首页')
  await press('练习')
  await fresh.keyboard.press('Enter')
  await press('导入复习资料')
  await press('返回首页')
  await press('资料库')
  await press('返回首页')
  await press('恢复示例题库')
  await press('继续当前题目')
  await fresh.locator('.stem').waitFor()
  await press('题库')
  await press('删除数据结构 · 栈与队列')
  await press('确认删除')
  await press('导入复习资料')
  await fresh.locator('summary').last().click()
  await press('填入示例')
  await press('本地提取')
  await fresh.getByRole('button', { name: '保存并练习' }).first().click()
  await fresh.locator('.stem').waitFor()
  await press('题库')
  await press('恢复示例题库')
  assert.equal(await fresh.locator('.bank-card').count(), 2)
  await press('删除复习练习')
  await press('确认删除')
  await fresh.locator('.rail-nav').getByRole('button', { name: '练习', exact: true }).click()
  await fresh.getByText(/栈顶元素是多少/).waitFor()
  assert.deepEqual(errors, [])
  await fresh.close()
  console.log('Delete, cancel, empty state, reload, restore and import after deletion passed')
} finally {
  await browser.close()
}
