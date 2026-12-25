import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
  mkdirSync('release',{recursive:true})
  const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href,{waitUntil:'domcontentloaded'})
  await page.locator('.launch-motion').waitFor({state:'attached'})
  assert.equal(await page.locator('.launch-motion').evaluate(el=>getComputedStyle(el).pointerEvents),'none')
  await page.waitForTimeout(240)
  await page.screenshot({path:'release/launch-motion.png'})
  await click('跳过引导')
  await page.locator('.launch-motion').waitFor({state:'detached'})
  await page.locator('.mobile-bar .brand').click({clickCount:5})
  await page.locator('.worldline-motion').waitFor({state:'attached'})
  assert.equal(await page.locator('.worldline-motion').evaluate(el=>getComputedStyle(el).pointerEvents),'none')
  assert.match(await page.locator('.lab-terminal--shift').innerText(),/WORLD_LINE_SHIFT/)
  await page.waitForTimeout(650)
  await page.screenshot({path:'release/worldline-motion.png'})
  await page.locator('.worldline-motion').waitFor({state:'detached'})
  assert.equal(await page.locator('html').getAttribute('data-theme'),'steins-gate')
  await click('打开设置')
  await page.locator('#secret').fill('mock-chat')
  await page.locator('#secret').locator('..').getByRole('button',{name:'保存',exact:true}).click()
  await page.evaluate(()=>{
    window.finishNotes=[];
    window.fetch=async ()=>new Promise(resolve=>window.finishNotes.push(()=>resolve(Response.json({choices:[{message:{content:JSON.stringify({summary:'测试',topics:[{title:'考点',content:'普通内容'}]})}}]}))))
  })
  await click('资料库')
  await click('重新生成资料')
  const loader=page.locator('.character-loader').first()
  await loader.waitFor({state:'visible'})
  assert.equal(await loader.locator('.loader-character').evaluate(el=>getComputedStyle(el).display),'block')
  assert.match(await loader.locator('.loader-character').evaluate(el=>getComputedStyle(el).backgroundImage),/^url\(/)
  await loader.scrollIntoViewIfNeeded()
  await page.screenshot({path:'release/character-loader.png'})
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await loader.locator('.loader-character').evaluate(el=>getComputedStyle(el).animationName),'none')
  await page.evaluate(()=>window.finishNotes.forEach(f=>f()))
  assert.deepEqual(errors,[])
  console.log('PASS: non-blocking startup and worldline masking, themed character loading, reduced motion')
}finally{await browser.close()}
