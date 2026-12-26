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
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  window.requests=[];window.aiCalls=0
  window.ExamPass={send(raw){const m=JSON.parse(raw);if(m.action==='request'){window.aiCalls++;window.requests.push(m)}else queueMicrotask(()=>window.examReply(m.id,200,m.action==='has'?'true':''))}}
  window.completeReimport=q=>{const r=window.requests.shift();window.examReply(r.id,200,JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({questions:[q]})}}],usage:{prompt_tokens:100,completion_tokens:30}}))}
 })
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const data=initialData();data.introDismissed=true
 const q=data.banks[0].questions[0]
 const code='int x = 1;\n  printf("%d", x);'
 const source={id:'TEST-CODE',label:'C 代码示例',text:'阅读以下代码：\n'+code+'\n'+q.options.map(o=>o.id+'. '+o.text).join('\n')}
 data.banks[0].pages.push(source)
 q.stem='阅读以下代码：\n'+code;q.source.refs=[source.id]
 q.display={stem:'阅读以下代码：\n```c\n'+code+'\n```'}
 const candidate={...q,explanation:{origin:'ai',refs:[source.id],text:'**重新核对的解析**'}}
 await page.evaluate(async d=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result);r.onerror=reject})
  await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
 },data)
 await page.reload();await startOrdered(page)
 await page.locator('.stem .md-codebox').waitFor()
 assert.equal(await page.locator('.stem .md-codebar').innerText(),'C\n复制')
 assert.equal(await page.locator('.paper > .reimport-action').count(),1)
 assert.equal(await page.getByRole('button',{name:'重新录入',exact:true}).count(),1)
 await click('重新录入')
 await page.getByRole('textbox',{name:'补充重录要求'}).fill('核对本题代码')
 await click('开始重录当前题')
 await page.waitForFunction(()=>window.aiCalls===1)
 assert.equal(await page.getByRole('button',{name:'正在重新识别…'}).isDisabled(),true)
 await page.evaluate(q=>window.completeReimport(q),candidate)
 await page.getByText('新题（候选）',{exact:true}).waitFor()
 await page.getByText('重新核对的解析',{exact:true}).waitFor()
 assert.equal(await page.locator('.reimport-snapshot').count(),2)
 await click('保留原题')
 await click('重新录入');await click('开始重录当前题')
 await page.waitForFunction(()=>window.aiCalls===2)
 await page.evaluate(q=>window.completeReimport(q),candidate)
 await click('使用重录新题')
 await page.waitForFunction(async()=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
  const state=await new Promise(resolve=>{const r=db.transaction('study').objectStore('study').get('state');r.onsuccess=()=>resolve(r.result)})
  db.close();return state.banks[0].questions[0].explanation.text.includes('重新核对的解析')
 })
 const assertCurrentEntry=async stem=>{
  await page.waitForFunction(text=>document.querySelector('.paper .stem')?.textContent?.includes(text),stem)
  assert.equal(await page.locator('.paper > .reimport-action').count(),1)
  assert.equal(await page.getByRole('button',{name:'重新录入',exact:true}).count(),1)
 }
 await click('跳过');await assertCurrentEntry(data.banks[0].questions[1].stem)
 await click('跳过');await assertCurrentEntry(data.banks[0].questions[2].stem)
 await click('跳过');await assertCurrentEntry(data.banks[0].questions[3].stem)
 await click('上一题');await assertCurrentEntry(data.banks[0].questions[2].stem)
 await click('首页');await click('练习');await assertCurrentEntry(data.banks[0].questions[2].stem)
 assert.deepEqual(errors,[])
 console.log('PASS: single-question candidate, reject/confirm, persisted formatted code and one current-question entry across navigation at 390px')
}finally{await browser.close()}
