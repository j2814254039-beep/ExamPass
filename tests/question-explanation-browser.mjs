import {chromium} from 'playwright-core'
import {newOfflinePage} from './browser-helper.mjs'
import {startOrdered} from './practice-helper.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {initialData} from '../src/features/banks/example.ts'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
  const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    window.requests=[];window.aiCalls=0
    window.ExamPass={send(raw){
      const m=JSON.parse(raw)
      if(m.action==='request'){window.aiCalls++;window.requests.push(m)}
      else queueMicrotask(()=>window.examReply(m.id,200,m.action==='has'?'true':''))
    }}
    window.finishExplanation=()=>{
      const request=window.requests.shift()
      window.examReply(request.id,200,JSON.stringify({choices:[{finish_reason:'stop',message:{content:'**可复用解析**：栈的特点是后进先出。'}}],usage:{prompt_tokens:100,completion_tokens:30}}))
    }
  })
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  const data=initialData();data.introDismissed=true
  for(const q of data.banks[0].questions.slice(0,2)) q.explanation={origin:'material',refs:q.source.refs,text:''}
  await page.evaluate(async d=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result);r.onerror=reject})
    await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
  },data)
  await page.reload()
  await startOrdered(page)
  await click('不会')
  const explanation=page.locator('.explanation-pane')
  assert.match(await page.locator('.grading-note').innerText(),/已标记不会/)
  assert.doesNotMatch(await explanation.innerText(),/已标记不会/)
  await click('生成 AI 解析')
  await page.waitForFunction(()=>window.aiCalls===1)
  assert.equal(await page.getByRole('button',{name:'正在生成解析…'}).isDisabled(),true)
  await click('首页');await click('练习')
  assert.equal(await page.getByRole('button',{name:'正在生成解析…'}).isDisabled(),true)
  assert.equal(await page.evaluate(()=>window.aiCalls),1)
  await click('下一题')
  await page.evaluate(()=>window.finishExplanation())
  await click('上一题')
  await explanation.getByText('可复用解析',{exact:false}).waitFor()
  await explanation.getByText('解析生成',{exact:false}).waitFor()
  assert.equal(await page.getByRole('button',{name:'生成 AI 解析'}).count(),0)
  await page.waitForFunction(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    const state=await new Promise(resolve=>{const r=db.transaction('study').objectStore('study').get('state');r.onsuccess=()=>resolve(r.result)})
    db.close()
    return state.banks[0].questions[0].explanation.text.includes('可复用解析')&&!state.banks[0].questions[1].explanation.text&&state.banks[0].questions[0].explanation.usageId
  })
  await page.reload()
  await click('练习')
  await explanation.getByText('可复用解析',{exact:false}).waitFor()
  assert.equal(await page.evaluate(()=>window.aiCalls),0)
  assert.deepEqual(errors,[])
  console.log('PASS: reusable explanation survives navigation, next question and reload; no duplicate paid calls, feedback separate')
}finally{await browser.close()}
