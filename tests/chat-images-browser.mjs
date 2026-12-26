import {chromium} from 'playwright-core'
import {newOfflinePage} from './browser-helper.mjs'
import {startOrdered} from './practice-helper.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN',userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'})
 page.setDefaultTimeout(15000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   window.aiBodies=[]
   window.ExamPass={send(raw){
     const m=JSON.parse(raw)
     let body=m.action==='has'?'true':''
     if(m.action==='request'){
       window.aiBodies.push(JSON.parse(m.value))
       body=JSON.stringify({choices:[{finish_reason:'stop',message:{content:'已检查你上传的计算步骤。'}}],usage:{prompt_tokens:100,completion_tokens:30}})
     }
     queueMicrotask(()=>window.examReply(m.id,200,body))
   }}
 })
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const png=await page.evaluate(()=>{
   const c=document.createElement('canvas');c.width=640;c.height=400
   const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,640,400);ctx.fillStyle='black';ctx.font='40px serif';ctx.fillText('2x + 3 = 7',30,80)
   return c.toDataURL('image/png').split(',')[1]
 })
 const file={name:'calculation.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')}
 const attach=async(scope)=>{
   await scope.getByLabel('添加图片',{exact:true}).setInputFiles(file)
   await scope.locator('.chat-image-picker img').waitFor()
   assert.equal(await scope.getByLabel('拍照',{exact:true}).getAttribute('capture'),'environment')
 }
 const assertPayload=async(index)=>{
   const bodies=await page.evaluate(()=>window.aiBodies)
   const parts=bodies[index].messages.at(-1).content
   assert.ok(Array.isArray(parts))
   assert.equal(parts[0].type,'text')
   assert.match(parts[1].image_url.url,/^data:image\/jpeg;base64,/)
 }
 await startOrdered(page)
 await click('问 AI')
 const tutor=page.locator('.tutor-card')
 await attach(tutor)
 // Removing a staged attachment costs nothing.
 await tutor.getByRole('button',{name:'移除图片 1'}).click()
 assert.equal(await tutor.locator('.chat-image-picker img').count(),0)
 assert.equal(await page.evaluate(()=>window.aiBodies.length),0)
 await attach(tutor)
 await click('发送问题',tutor)
 await tutor.getByText('已检查你上传的计算步骤。',{exact:false}).waitFor()
 await assertPayload(0)
 assert.equal(await tutor.locator('.messages img').count(),1)
 await click('助手')
 const assistant=page.locator('.assistant-chat')
 await attach(assistant)
 await click('发送',assistant)
 await assistant.getByText('已检查你上传的计算步骤。',{exact:false}).waitFor()
 await assertPayload(1)
 assert.equal(await assistant.locator('.messages img').count(),1)
 await click('资料库')
 const material=page.locator('.study-ai').first()
 await attach(material)
 await click('发送资料问题',material)
 await material.getByText('已检查你上传的计算步骤。',{exact:false}).waitFor()
 await assertPayload(2)
 assert.equal(await material.locator('.study-ai-question img').count(),1)
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 await page.reload()
 await click('助手')
 assert.equal(await page.locator('.assistant-messages img').count(),1)
 assert.deepEqual(errors,[])
 console.log('PASS: image-only question, remove, native multipart payload, assistant history reload, material Q&A, mobile sizing')
}finally{await browser.close()}
