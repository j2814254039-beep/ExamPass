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
   window.requestCount=0;window.requests=[];window.cancelled=[]
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}},configurable:true})
   window.ExamPass={send(raw){
     const m=JSON.parse(raw)
     if(m.action==='request'){window.requestCount++;window.requests.push(m)}
     else if(m.action==='cancel')window.cancelled.push(m)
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
 // Cancel a background connection by native ID. Its late reply must never finish the next request.
 await material.getByLabel('资料提问').fill('保留这个问题')
 await click('发送资料问题',material)
 await page.waitForFunction(()=>window.requestCount===3)
 const first=await page.evaluate(()=>window.requests[0].id)
 await click('记录')
 await click('生成 AI 总结',summary)
 await page.waitForFunction(()=>window.requestCount===4)
 await click('首页')
 await click('2 个 AI 任务进行中')
 await page.screenshot({path:'release/ai-connections-390.png',animations:'disabled'})
 for(const [width,height] of [[768,1024],[1024,768],[390,850]]) {
   await page.setViewportSize({width,height})
   const box=await page.getByRole('button',{name:'停止资料问答'}).boundingBox()
   assert.ok(box && box.x>=0 && box.x+box.width<=width && box.y>=0 && box.y+box.height<=height)
 }
 await click('停止资料问答')
 assert.deepEqual(await page.evaluate(()=>window.cancelled),[{action:'cancel',id:first}])
 await page.evaluate(()=>window.finishRequest())
 await page.getByRole('button',{name:'停止学习总结'}).waitFor()
 await click('资料库')
 await material.getByText('已停止本次请求。').waitFor()
 assert.equal(await material.locator('.study-ai-question').count(),1)
 await material.getByLabel('资料提问').fill('再次提问')
 await click('发送资料问题',material)
 await page.waitForFunction(()=>window.requestCount===5)
 await click('全部停止')
 await page.locator('.ai-activity').waitFor({state:'detached'})
 assert.equal(await page.evaluate(()=>window.cancelled.length),3)
 assert.equal(await material.getByLabel('资料提问').inputValue(),'再次提问')
 assert.equal(await material.getByRole('button',{name:'发送资料问题'}).isEnabled(),true)
 assert.equal(await page.evaluate(()=>window.requestCount),5)
 await click('首页')
 for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:850})
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
   await page.screenshot({path:'release/dashboard-'+width+'.png',animations:'disabled'})
 }
 console.log('PASS: selective and bulk native cancellation, late responses, retained drafts and retry')
 console.log('PASS: switching pages cannot repeat a pending study summary or material Q&A; both replies survive remount')
}finally{await browser.close()}
