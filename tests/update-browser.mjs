import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { versionURL, downloadPage, repositories, updateKey } from '../src/features/updates/updates.ts'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const [major, minor, patch] = version.split('.').map(Number)
const nextVersion = (step) => [major, minor, patch + step].join('.')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 840 }, locale: 'zh-CN', userAgent: 'Mozilla/5.0 (Linux; Android 14)' })
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS || 4500))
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
  async function assertResult(text, color) {
    const result = settings.getByRole('status').getByText(text)
    await result.waitFor()
    const [red, green] = await result.evaluate((el) => getComputedStyle(el).color.match(/\d+/g).map(Number))
    assert.ok(color === 'green' ? green > red : red > green, text + ' expected ' + color)
  }
  async function assertLinks(region, target) {
    for (const [name, href] of Object.entries(repositories)) {
      const link = region.getByRole('link', { name, exact: true })
      assert.equal(await link.getAttribute('href'), href)
      assert.equal(await link.getAttribute('target'), target)
    }
  }
  await page.addInitScript(({key,version})=>{const p=JSON.parse(localStorage.getItem(key)||'{}');localStorage.setItem(key,JSON.stringify({...p,announcementDismissed:version}))},{key:updateKey,version})
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('打开设置')
  assert.equal(await auto.isChecked(), true)
  await assertResult('发现新版本 ' + nextVersion(1), 'red')
  await assertLinks(settings, '_blank')
  assert.deepEqual(calls, [['GET', versionURL]])
  await settings.screenshot({ path: 'release/updates-settings.png', animations: 'disabled' })
  await click('首页')
  await banner.waitFor()
  const apk = v => downloadPage + 'ExamPass-' + v + '-android.apk'
  assert.equal(await banner.locator('a').getAttribute('href'), apk(published))
  assert.equal(await banner.locator('a').getAttribute('target'), '_blank')
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 840 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    if (width !== 320)
      await page.screenshot({ path: 'release/updates-' + width + '.png', animations: 'disabled' })
  }
  await page.setViewportSize({ width: 320, height: 840 })
  await click('更新日志')
  await settings.locator('#update-log[open] .release-entry').first().waitFor()
  await click('首页')
  await page.setViewportSize({ width: 1280, height: 840 })
  await click('跳过此版本')
  await home()
  assert.equal(await banner.count(), 0)
  await click('设置')
  await assertResult(/已跳过此版本/, 'red')
  assert.deepEqual(calls, [
    ['GET', versionURL],
    ['GET', versionURL],
  ])
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  assert.equal(calls.length, 2)
  published = nextVersion(2)
  await home()
  await banner.getByText('ExamPass ' + nextVersion(2) + ' 已发布').waitFor()
  assert.equal(calls.length, 3)
  await click('设置')
  await auto.uncheck()
  published = nextVersion(3)
  await click('立即检查')
  await assertResult('发现新版本 ' + published, 'red')
  const install = settings.getByRole('link', {name:'立即更新'})
  assert.equal(await install.getAttribute('href'), apk(published))
  published = version
  await click('立即检查')
  await assertResult('当前已是最新版本', 'green')
  assert.equal(await install.count(), 0)
  published = '0.1.0'
  await click('立即检查')
  await assertResult(/无需降级/, 'red')
  assert.equal(await install.count(), 0)
  published = null
  await click('立即检查')
  await assertResult(/暂时无法检查更新/, 'red')
  assert.equal(await install.count(),0)
  assert.equal(await settings.getByRole('link',{name:'打开下载页'}).getAttribute('href'),downloadPage)
  await assertLinks(settings, '_blank')
  await home()
  await click('设置')
  assert.equal(await auto.isChecked(), false)
  assert.equal(calls.length, 7)
  assert.equal(await banner.count(), 0)
  assert.deepEqual(errors, [])
  // An installed app checks through the host, never the model request path.
  for (const platform of ['android','windows']) {
    const host = await browser.newPage({ viewport: { width: 390, height: 850 } })
    host.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS || 5000))
    await host.addInitScript(({key, version, latest, platform}) => {
      localStorage.setItem(key, JSON.stringify({announcementDismissed:version}))
      window.versionCalls = []
      let reply
      const send = text => {
        const m = JSON.parse(text)
        if (m.action !== 'has') window.versionCalls.push(m)
        const body = m.action === 'version' ? JSON.stringify({version:latest, url:'https://example.invalid'}) : 'false'
        queueMicrotask(() => reply(m.id, 200, body))
      }
      if (platform === 'android') {
        window.ExamPass = {send}
        reply = (...args) => window.examReply(...args)
      } else {
        window.chrome.webview = {
          postMessage: send,
          addEventListener(_, listener) {
            reply = (id,status,body) => listener({data:JSON.stringify({id,status,body})})
          },
        }
      }
    }, {key:updateKey, version, latest:nextVersion(1), platform})
    await host.route(/^https?:/, route=>route.abort())
    await host.goto(pathToFileURL('dist/index.html').href)
    const press = name => host.getByRole('button', { name, exact: true }).click()
    await press('跳过引导')
    const expected = platform === 'android' ? apk(nextVersion(1)) : downloadPage+'ExamPass-'+nextVersion(1)+'-windows-x64.exe'
    const direct = host.getByRole('link',{name:'立即更新'})
    assert.equal(await direct.getAttribute('href'),expected)
    await press('打开设置')
    const region = host.getByRole('region', { name: '应用更新' })
    await assertLinks(region, '_self')
    assert.equal(await region.getByRole('link',{name:'备用下载页'}).getAttribute('href'),downloadPage)
    assert.equal(await direct.getAttribute('target'),'_self')
    assert.equal(await direct.getAttribute('href'),expected)
    await direct.evaluate(a=>a.addEventListener('click',e=>{e.preventDefault();window.downloadTarget=a.href}))
    await direct.click()
    assert.equal(await host.evaluate(()=>window.downloadTarget),expected)
    const messages = await host.evaluate(() => window.versionCalls)
    assert.equal(messages.length, 1)
    assert.deepEqual(messages[0], {id:messages[0].id,action:'version'})
    await host.close()
  }
  console.log('Startup checks, opt-out, skip, manual colors, links, offline and native version checks OK')
} finally {
  await browser.close()
}
