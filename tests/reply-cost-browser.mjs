import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { startOrdered } from './practice-helper.mjs'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 await page.addInitScript(()=>{
  window.replyRequests=[]
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}},configurable:true})
  window.ExamPass={send(raw){const m=JSON.parse(raw);queueMicrotask(()=>{
   if(m.action==='request'){
     const req=JSON.parse(m.value),n=window.replyRequests.length+1
     window.replyRequests.push(req)
     const content=req.messages[0].content.includes('英语学习词典助手')?JSON.stringify({found:true,explanation:'模拟词义'}) : '第'+n+'次模拟回复'
     window.examReply(m.id,200,JSON.stringify({choices:[{message:{content}}],usage:{total_tokens:100*n,prompt_tokens:80*n,completion_tokens:20*n,currency:'CNY',cost:n/100}}))
   }else window.examReply(m.id,200,m.action==='has'?'true':'')
  })}}
 })
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导');await startOrdered(page)
 await click('问 AI')
 const tutor=page.locator('.tutor-card')
 await page.getByLabel('提问内容').fill('请提示关键步骤')
 await click('复制上下文',tutor)
 const prompt=await page.evaluate(()=>window.copied)
 assert.match(prompt,/题干[\s\S]+请提示关键步骤/)
 assert.doesNotMatch(prompt,/## (参考答案|解析|出处)/)
 assert.equal(await page.evaluate(()=>window.replyRequests.length),0)
 for(let i=1;i<=2;i++){
   await page.getByLabel('提问内容').fill('题目问题 '+i);await page.getByRole('button',{name:'发送问题'}).click()
   await tutor.getByText('第'+i+'次模拟回复',{exact:true}).waitFor()
 }
 const tutorCosts=await tutor.locator('.msg.assistant .reply-cost').allInnerTexts()
 assert.equal(tutorCosts.length,2);assert.match(tutorCosts[0],/¥0.01.*100 tokens/);assert.match(tutorCosts[1],/¥0.02.*200 tokens/)
 await click('助手')
 for(let i=3;i<=4;i++){
   await page.getByLabel('向站内 AI 助手提问').fill('站内问题 '+i);await click('发送')
   await page.getByText('第'+i+'次模拟回复',{exact:true}).waitFor()
 }
 await page.getByLabel('向站内 AI 助手提问').fill('下一步')
 await click('复制上下文',page.locator('.assistant-chat'))
 const chat=await page.evaluate(()=>window.copied)
 assert.match(chat,/第4次模拟回复[\s\S]+下一步/)
 assert.doesNotMatch(chat,/题目问题|第1次模拟回复/)
 const assist=await page.locator('.assistant-messages .msg.assistant .reply-cost').allInnerTexts()
 assert.equal(assist.length,2);assert.match(assist[0],/¥0.03.*300 tokens/);assert.match(assist[1],/¥0.04.*400 tokens/)
 await click('资料库')
 const panel=page.locator('.study-ai').first()
 await panel.getByLabel('资料提问').fill('资料问题')
 await click('发送资料问题',panel);await panel.getByText('第5次模拟回复',{exact:true}).waitFor()
 assert.match(await panel.locator('.reply-cost').innerText(),/¥0.05.*500 tokens/)
 await click('返回资料',panel)
 await page.waitForTimeout(500)
 assert.ok(await page.locator('.note-card').first().evaluate(e=>{const r=e.getBoundingClientRect();return r.top<150&&r.top>=0}))
 await click('查单词')
 const dict=page.getByRole('dialog',{name:'单词查询'})
 await dict.getByLabel('待查询单词').fill('zztestwordzz')
 await click('复制上下文',dict)
 assert.match(await page.evaluate(()=>window.copied),/zztestwordzz/)
 await click('用 AI 查询并收录',dict)
 await dict.getByText('模拟词义',{exact:true}).waitFor()
 assert.match(await dict.locator('.reply-cost').innerText(),/¥0.06.*600 tokens/)
 await click('关闭',dict)
 await click('查单词');await dict.getByLabel('待查询单词').fill('zztestwordzz')
 await dict.getByText('模拟词义',{exact:true}).waitFor()
 assert.match(await dict.locator('.reply-cost').innerText(),/¥0.06.*600 tokens/)
 await click('关闭',dict)
 const ledger=page.getByRole('button',{name:'AI 消费明细',exact:true}).first()
 await ledger.click()
 await page.getByText('请求记录 · 6',{exact:true}).waitFor()
 assert.equal(await page.locator('.history details').count(),6)
 const requests=await page.evaluate(()=>window.replyRequests)
 assert.equal(requests.length,6)
 assert.ok(requests.every(r=>r.messages.every(m=>Object.keys(m).sort().join(',')==='content,role')))
 console.log('PASS: one exact cost/Token row per reply across tutor, assistant, materials, six unique ledger rows including dictionary, return to current material')
}finally{await browser.close()}
