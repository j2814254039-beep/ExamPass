import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { updateKey, versionURL, downloadPage, interval } from '../src/features/updates/updates.ts'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const [major, minor, patch] = version.split('.').map(Number)
const nextVersion = (step) => [major, minor, patch + step].join('.')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 840 }, locale: 'zh-CN' })
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||4500))
  const errors = [],
    calls = []
  page.on('pageerror', (e) => errors.push(e.message))
  let published = nextVersion(1)
  await page.route(/^https?:/, async (route) => {
    const req = route.request()
    calls.push([req.method(), req.url()])
    const headers = await req.allHeaders()
    if (headers.authorization || headers.cookie || headers.referer || req.postData())
      errors.push('unexpected request data')
    if (!published) return route.abort('internetdisconnected')
    await route.fulfill({
      json: { version: published, url: 'https://example.invalid' },
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const settings = page.getByRole('region', { name: '应用更新' })
  const auto = settings.getByLabel('自动检查更新')
  const banner = page.getByRole('complementary', { name: '发现新版本' })
  const home = async () => {
    await page.reload()
    await page.locator('.home-hero').waitFor()
  }
  const expire = () =>
    page.evaluate(
      ([key, day]) => {
        const prefs = JSON.parse(localStorage.getItem(key))
        prefs.attempt -= day
        prefs.checked -= day
        localStorage.setItem(key, JSON.stringify(prefs))
      },
      [updateKey, interval],
    )
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('打开设置')
  assert.equal(await auto.isChecked(), false)
  assert.deepEqual(calls, [])
  await auto.check()
  await settings.getByText('发现新版本 ' + nextVersion(1)).waitFor()
  await settings.screenshot({ path: 'release/updates-settings.png', animations: 'disabled' })
  await click('首页')
  await banner.waitFor()
  assert.equal(await banner.locator('a').getAttribute('href'), downloadPage)
  assert.equal(await banner.locator('a').getAttribute('target'), '_blank')
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 840 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    if (width !== 320)
      await page.screenshot({ path: 'release/updates-' + width + '.png', animations: 'disabled' })
  }
  await click('跳过此版本')
  await home()
  assert.equal(await banner.count(), 0)
  assert.deepEqual(calls, [['GET', versionURL]])
  await expire()
  published = nextVersion(2)
  await home()
  await banner.getByText('ExamPass ' + nextVersion(2) + ' 已发布').waitFor()
  assert.equal(calls.length, 2)
  await click('设置')
  await auto.uncheck()
  published = version
  await click('立即检查')
  await settings.getByText('当前已是最新版本').waitFor()
  published = null
  await click('立即检查')
  await settings.getByText(/暂时无法检查更新/).waitFor()
  await expire()
  await home()
  assert.equal(calls.length, 4)
  assert.equal(await banner.count(), 0)
  assert.deepEqual(errors, [])
  // An installed app checks through the host, never the model request path.
  const host = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  host.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||5000))
  await host.addInitScript((latest) => {
    window.versionCalls = []
    window.ExamPass = {
      send: (text) => {
        const m = JSON.parse(text)
        if (m.action !== 'has') window.versionCalls.push(m)
        queueMicrotask(() =>
          window.examReply(m.id, 200, m.action === 'version' ? JSON.stringify({ version: latest }) : 'false'),
        )
      },
    }
  }, nextVersion(1))
  await host.goto(pathToFileURL('dist/index.html').href)
  const press = (name) => host.getByRole('button', { name, exact: true }).click()
  await press('跳过引导')
  await press('设置')
  await press('立即检查')
  await host.getByText('发现新版本 ' + nextVersion(1)).waitFor()
  assert.equal(await host.locator('.update-link').getAttribute('target'), '_self')
  const messages = await host.evaluate(() => window.versionCalls)
  assert.equal(messages.length, 1)
  assert.deepEqual(messages[0], { id: messages[0].id, action: 'version' })
  console.log('No default request, manual, daily, skip, link, offline and native version checks OK')
} finally {
  await browser.close()
}
