import {chromium} from 'playwright-core'
import {newOfflinePage} from './browser-helper.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {initialData} from '../src/features/banks/example.ts'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 await page.addInitScript(()=>{
   window.requestCount=0;window.requests=[]
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}},configurable:true})
   window.ExamPass={send(raw){
     const m=JSON.parse(raw)
     if(m.action==='request'){window.requestCount++;window.requests.push(m)}
     else queueMicrotask(()=>window.examReply(m.id,200,m.action==='has'?'true':''))
   }}
   window.finishRequest=()=>{
     const m=window.requests.shift()
     window.examReply(m.id,200,JSON.stringify({choices:[{message:{content:'导航回来仍然能看到这一条完整回复。'}}],usage:{prompt_tokens:10,completion_tokens:5}}))
   }
 })
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const data=initialData();data.introDismissed=true
 const bank=data.banks[0],at=Date.now()
 bank.rounds=[{id:'navigation-round',label:'练习',section:'all',at,total:1,items:[{uid:'navigation-1',stem:'题干',attempt:{correct:false,values:['A']},at,ms:1000}],ended:at+100}]
 await page.evaluate(async d=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
  await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
 },data)
 await page.reload()
 await click('记录')
 const summary=page.locator('.study-ai').first()
 await click('复制上下文',summary)
 assert.match(await page.evaluate(()=>window.copied),/学习记录[\s\S]*题干/)
 assert.equal(await page.evaluate(()=>window.requestCount),0)
 await click('生成 AI 总结',summary)
 await page.waitForFunction(()=>window.requestCount===1)
 await click('首页');await click('记录')
 assert.equal(await summary.getByRole('button',{name:'分析中…'}).isDisabled(),true)
 assert.equal(await page.evaluate(()=>window.requestCount),1)
 await click('首页')
 await page.evaluate(()=>window.finishRequest())
 await click('记录')
 await summary.getByText('导航回来仍然能看到这一条完整回复。',{exact:false}).waitFor()
 assert.equal(await summary.getByRole('button',{name:'生成 AI 总结'}).isEnabled(),true)
 assert.equal(await page.evaluate(()=>window.requestCount),1)
 // Material Q&A is equally scoped, including when the entire page unmounts.
 await click('资料库')
 const material=page.locator('.study-ai').first()
 await material.getByLabel('资料提问').fill('具体怎么理解？')
 await click('发送资料问题',material)
 await page.waitForFunction(()=>window.requestCount===2)
 await click('记录');await click('资料库')
 assert.equal(await material.getByRole('button',{name:'分析中…'}).isDisabled(),true)
 await page.evaluate(()=>window.finishRequest())
 await material.getByText('导航回来仍然能看到这一条完整回复。',{exact:false}).waitFor()
 assert.equal(await page.evaluate(()=>window.requestCount),2)
 await click('首页');await click('资料库')
 assert.match(await material.locator('.study-ai-question').innerText(),/具体怎么理解/)
 assert.equal(await page.evaluate(()=>window.requestCount),2)
 console.log('PASS: switching pages cannot repeat a pending study summary or material Q&A; both replies survive remount')
}finally{await browser.close()}
