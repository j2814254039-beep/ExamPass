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
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 const code='\n```dart\nStream<int> ticker() async* {\n  yield 1;\n}\n```\n'
 const answer='**2. Stream + async* + yield：事件序列**\n\n'+Array.from({length:15},(_,i)=>`第${i+1}段。 `+'逐个产出元素并处理异步数据。'.repeat(18)+'\n\n'+(i===3?code:'')).join('')+'\n最后一段结束。'
 await page.addInitScript(answer=>{
   window.answerRequests=0;window.copied=[]
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied.push(text)},configurable:true})
   window.ExamPass={send(raw){const m=JSON.parse(raw);queueMicrotask(()=>{
      if(m.action==='request'){window.answerRequests++;window.examReply(m.id,200,JSON.stringify({choices:[{message:{content:answer}}]}))}
      else window.examReply(m.id,200,m.action==='has'?'true':'')
   })}}
 },answer)
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导');await click('资料库')
 const panel=page.locator('.study-ai').first()
 await panel.getByLabel('资料提问').fill('具体实际用例有什么')
 await click('发送资料问题',panel)
 const first=panel.locator('.study-ai-turn').first()
 await first.locator('.study-ai-answer').waitFor()
 assert.match(await first.locator('.study-ai-question').innerText(),/具体实际用例/)
 assert.equal(await first.locator('.md-bold').filter({hasText:'Stream + async* + yield'}).count(),1)
 const input=first.getByLabel('AI 回复目标页码')
 const max=Number(await input.getAttribute('max'));assert.ok(max>=3)
 assert.equal(await first.locator('.paged-study-text').count(),1)
 await input.fill(String(max));await input.press('Enter')
 await first.getByText('最后一段结束。',{exact:false}).waitFor()
 await click('复制完整回复',first)
 assert.equal(await page.evaluate(()=>window.copied.at(-1)),answer)
 await panel.getByLabel('资料提问').fill('yield是什么')
 await click('发送资料问题',panel)
 const second=panel.locator('.study-ai-turn').nth(1)
 await second.locator('.study-ai-answer').waitFor()
 assert.equal(await first.locator('.study-ai-answer').count(),0)
 assert.match(await first.locator('.study-ai-turn-preview').innerText(),/具体实际用例/)
 assert.match(await second.locator('.study-ai-question').innerText(),/yield是什么/)
 await click('展开第 1 轮',first)
 assert.equal(await second.locator('.study-ai-answer').count(),0)
 await first.locator('.study-ai-answer').waitFor()
 assert.equal(await page.evaluate(()=>window.answerRequests),2)
 for(const w of [320,390,768,1280]){
   await page.setViewportSize({width:w,height:850})
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 await page.setViewportSize({width:390,height:850});await first.scrollIntoViewIfNeeded()
 await page.screenshot({path:'release/material-ai-reply-390.png',animations:'disabled'})
 console.log('PASS: separated question/answer, lossless page jump and full copy, expandable past rounds')
}finally{await browser.close()}
