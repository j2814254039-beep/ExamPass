import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { startOrdered } from './practice-helper.mjs'
import { mkdirSync } from 'node:fs'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 mkdirSync('release',{recursive:true})
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 const text='## 题目意思解析\n\n**先翻译关键词：**\n\n- `multiple child classes`：多个**子类**（child class = 子类/派生类）\n- `inherit from the same parent class`：都继承自**同一个父类**（parent class = 父类/基类）\n- `which type of inheritance is demonstrated`：体现哪一种继承类型\n- `'+('veryLongUnbrokenIdentifier'.repeat(12))+'`：长标识符\n\n因此题目询问哪一种继承？\n\n```cpp\nstd::string code = "'+'x'.repeat(250)+'";\n```\n| 项目 | 长文本 |\n|---|---|\n| A | '+('long '.repeat(40))+'|'
 await page.addInitScript(content=>{
  window.ExamPass={send(raw){
    const m=JSON.parse(raw)
    queueMicrotask(()=>window.examReply(m.id,200,m.action==='request'?JSON.stringify({choices:[{message:{content}}],usage:{prompt_tokens:10,completion_tokens:10}}):m.action==='has'?'true':''))
  }}
 },text)
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 await page.locator('.mobile-bar .brand').click({clickCount:5})
 await click('打开设置')
 await page.locator('[data-art=steins-gate-light]').click()
 await click('首页')
 await startOrdered(page)
 await click('问 AI')
 await page.getByLabel('提问内容').fill('没读懂题目意思')
 await page.getByRole('button',{name:'发送问题'}).click()
 const bubble=page.locator('.tutor-card .msg.assistant').last()
 await bubble.locator('.md-codebox').waitFor()
 const assertBubble=async(b,desc)=>{
   const result=await b.evaluate(e=>{
     const cs=getComputedStyle(e), rect=e.getBoundingClientRect(), head=e.querySelector('.msg-head'), body=e.querySelector('.msg-body')||e.querySelector('p')
     const bounds=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {left:r.left,right:r.right,scroll:el.scrollWidth,client:el.clientWidth}}
     const content=body?.querySelector('.markdown-text')
     const inline=[...body.querySelectorAll('.md-code,.md-list,.md-heading,.md-bold')].flatMap(n=>[...n.getClientRects()].map(r=>({left:r.left,right:r.right})))
     const padLeft=parseFloat(cs.paddingLeft),padRight=parseFloat(cs.paddingRight)
     return {bubble:{left:rect.left,right:rect.right,scroll:e.scrollWidth,client:e.clientWidth},head:bounds(head),body:bounds(body),content:bounds(content),inline,padLeft,padRight,page:document.body.scrollWidth,window:innerWidth,
       code:bounds(body?.querySelector('.md-block')),table:bounds(body?.querySelector('.md-table-scroll'))}
   })
   const within=r=>!r||r.left>=result.bubble.left-1&&r.right<=result.bubble.right+1
   assert.ok(within(result.head)&&within(result.body)&&within(result.content),desc+': '+JSON.stringify(result))
   assert.ok(result.inline.every(within),desc+': inline content spills')
   assert.ok(result.bubble.scroll<=result.bubble.client+1,desc+': bubble has horizontal overflow')
   assert.ok(result.page<=result.window,desc+': document has horizontal overflow')
   assert.ok(result.code.scroll>result.code.client,desc+': code must scroll internally')
 }
 for(const width of [320,360,390,430,768,1280]){
  await page.setViewportSize({width,height:850})
  await assertBubble(bubble,'tutor '+width)
 }
 await page.setViewportSize({width:390,height:850})
 const assertVertical=async (b,label)=>{
   const log=b.locator('..')
   const dimensions=await log.evaluate(e=>{
     const message=e.querySelector('.msg.assistant')
     return {logScroll:e.scrollHeight,logClient:e.clientHeight,replyScroll:message.scrollHeight,replyClient:message.clientHeight}
   })
   assert.ok(dimensions.logScroll>dimensions.logClient,label+': long chat has no vertical scroll: '+JSON.stringify(dimensions))
   assert.ok(dimensions.replyScroll<=dimensions.replyClient+1,label+': reply itself clips vertical content: '+JSON.stringify(dimensions))
   await log.scrollIntoViewIfNeeded()
   await log.evaluate(e=>e.scrollTop=0)
   const rect=await log.boundingBox()
   await page.mouse.move(rect.x+rect.width/2,Math.min(rect.y+rect.height/2,800))
   await page.mouse.wheel(0,250)
   await page.waitForFunction(e=>e.scrollTop>0,await log.elementHandle())
   await log.evaluate(e=>e.scrollTop=e.scrollHeight)
   const end=await log.evaluate(e=>({top:e.scrollTop,all:e.scrollHeight,view:e.clientHeight}))
   assert.ok(end.top+end.view>=end.all-2,label+': cannot scroll to end')
 }
 await assertVertical(bubble,'tutor 390')
 await bubble.scrollIntoViewIfNeeded()
 await bubble.locator('.md-heading').first().scrollIntoViewIfNeeded()
 await page.screenshot({path:'release/chat-bubble-fixed-390.png',animations:'disabled'})
 await click('助手')
 await page.getByLabel('向站内 AI 助手提问').fill('帮我理解')
 await click('发送')
 const chat=page.locator('.assistant-messages .msg.assistant').last()
 await chat.locator('.md-codebox').waitFor()
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:850})
  await assertBubble(chat,'assistant '+width)
 }
 await page.setViewportSize({width:390,height:850})
 await assertVertical(chat,'assistant 390')
 assert.deepEqual(errors,[])
 console.log('PASS: Markdown wraps within tutor and assistant bubbles; code/table scroll independently')
}finally{await browser.close()}
