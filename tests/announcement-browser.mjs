import { chromium } from 'playwright-core'
import { readFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { updateKey } from '../src/features/updates/updates.ts'
const version=JSON.parse(readFileSync('package.json','utf8')).version
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 mkdirSync('release',{recursive:true})
 const page=await browser.newPage({viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 await page.addInitScript(key=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({auto:false}))},updateKey)
 await page.context().route(/^https?:/,r=>r.abort())
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 const dlg=page.getByRole('dialog',{name:'ExamPass 版本公告'})
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导');await dlg.waitFor()
 assert.match(await dlg.innerText(),new RegExp(version.replaceAll('.','\\.')))
 await page.screenshot({path:'release/announcement-390.png',animations:'disabled'})
 await click('我知道了',dlg)
 await page.reload();await dlg.waitFor()
 await dlg.getByLabel(/本版本不再显示/).check()
 await click('我知道了',dlg)
 assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).announcementDismissed,updateKey),version)
 await page.reload();await page.locator('.home-hero').waitFor()
 await dlg.waitFor({state:'detached'})
 assert.equal(await dlg.count(),0)
 await click('打开设置')
 const center=page.getByRole('region',{name:'应用更新'})
 await center.getByText('版本更新记录',{exact:true}).waitFor()
 assert.ok(await center.locator('.release-entry').count()>=4)
 await click('查看本版公告',center);await dlg.waitFor()
 await click('查看完整更新日志',dlg)
 await center.waitFor()
 await page.screenshot({path:'release/update-log-390.png',animations:'disabled'})
 // Simulate upgrading from an earlier app version without altering study data.
 await page.evaluate(key=>{const p=JSON.parse(localStorage.getItem(key));p.announcementDismissed='0.5.1';localStorage.setItem(key,JSON.stringify(p))},updateKey)
 await page.reload();await dlg.waitFor()
 await page.setViewportSize({width:320,height:700})
 assert.ok(await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 console.log('PASS: startup announcement, session-only dismissal, per-version dismissal, change log and new-version display')
}finally{await browser.close()}
