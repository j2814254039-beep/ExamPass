import {startOrdered} from './practice-helper.mjs'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 1320, height: 816 }, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||4500))
  page.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push(r.url())
  })
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('跳过引导')
  await page.locator('.rail .brand').click({ clickCount: 5 })
  await page.locator('html[data-theme="steins-gate"]').waitFor()
  const take = async (name) =>
    page.screenshot({
      path: 'release/' + name + '.png',
      animations: 'disabled',
      style: '.sg-toast{display:none!important}',
    })
  for (const t of ['steins-gate', 'steins-gate-light']) {
    if (t.includes('light')) {
      await click('设置')
      await page.locator('[data-art="' + t + '"]').click()
      await click('首页')
    }
    await page.locator('html[data-theme="' + t + '"] .lab-meter').waitFor()
    await page.evaluate(async () => {
      const root = getComputedStyle(document.documentElement)
      await Promise.all(
        ['main', 'love', 'write', 'go', 'hint', 'books', 'read', 'chat', 'cheer', 'oops', 'scene'].map(
          async (pose) => {
            const img = new Image()
            img.src = root
              .getPropertyValue('--art-' + pose)
              .trim()
              .slice(5, -2)
            await img.decode()
            if (!img.naturalWidth) throw Error(pose)
            if (pose !== 'scene') {
              if (!img.src.startsWith('data:image/webp;base64,')) throw Error('Old silhouette mask: ' + pose)
              if (img.naturalWidth !== 384 || img.naturalHeight !== 384) throw Error('Sticker dimensions: ' + pose)
              const canvas = document.createElement('canvas')
              canvas.width = canvas.height = 384
              const ctx = canvas.getContext('2d')
              ctx.drawImage(img, 0, 0)
              if (ctx.getImageData(0, 0, 1, 1).data[3] !== 0) throw Error('Sticker background: ' + pose)
              if (ctx.getImageData(192, 192, 1, 1).data[3] !== 255) throw Error('Missing sticker body: ' + pose)
            }
          },
        ),
      )
    })
    for (const w of [1320, 390, 320, 768, 861, 1024]) {
      await page.setViewportSize({ width: w, height: 816 })
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      if ([390, 1320].includes(w)) await take(t + '-' + w)
      const delta = await page.evaluate(() => document.body.scrollWidth - innerWidth)
      assert.ok(delta <= 0, t + ' overflows at ' + w)
    }
    await page.setViewportSize({ width: 1320, height: 816 })
    await startOrdered(page)
    await take(t + '-exercise')
    await click('首页')
  }
  assert.deepEqual(errors, [])
  console.log('Hidden themes, unlock, all poses, desktop and mobile layouts OK')
} finally {
  await browser.close()
}
