import {startOrdered} from './practice-helper.mjs'
import { newOfflinePage } from './browser-helper.mjs'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await newOfflinePage(browser, { viewport: { width: 1320, height: 816 }, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||4500))
  page.on('request', (r) => {
    if (r.url().startsWith('http')) errors.push(r.url())
  })
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('跳过引导')
  assert.equal(await page.locator('.lab-terminal').count(),0)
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
    const decimal=page.locator('.nixie-display [data-decimal="true"]')
    assert.ok(Number(await decimal.locator('rect').first().getAttribute('height'))<=24,'decimal point should not use a full-height tube')
    const terminal=page.locator('.lab-terminal--hero')
    await terminal.waitFor({state:'visible'})
    assert.equal(await terminal.getAttribute('aria-hidden'),'true')
    assert.equal(await terminal.evaluate(el=>getComputedStyle(el).pointerEvents),'none')
    assert.match(await terminal.innerText(),/read_divergence/)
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
    const badge = page.getByRole('button', {name:'查看题目出处'})
    await badge.waitFor()
    for (const width of [1320, 390]) {
      await page.setViewportSize({ width, height:816 })
      const contrast = await badge.evaluate(el => {
        const style = getComputedStyle(el)
        const luma = color => {
          const rgb = color.match(/[\d.]+/g).slice(0,3).map(Number)
          const c = rgb.map(v => {v/=255; return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4})
          return c[0]*0.2126+c[1]*0.7152+c[2]*0.0722
        }
        const a = luma(style.color), b = luma(style.backgroundColor)
        return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)
      })
      assert.ok(contrast>=4.5,t+' origin badge contrast at '+width+': '+contrast)
      await take(t + '-exercise-' + width)
    }
    await page.setViewportSize({width:1320,height:816})
    await click('首页')
  }
  assert.deepEqual(errors, [])
  console.log('Hidden themes, unlock, all poses, desktop and mobile layouts OK')
} finally {
  await browser.close()
}
