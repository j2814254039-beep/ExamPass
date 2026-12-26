import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try {
  const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
  page.setDefaultTimeout(15000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    window.aiCalls=0
    window.ExamPass={send(raw){
      const {id,action,value}=JSON.parse(raw)
      let body=action==='has'?'true':''
      if(action==='request'){
        window.aiCalls++
        const payload=JSON.parse(value)
        const ref=payload.messages[1].content.match(/\[(P\d+)\]/)?.[1]
        const questions=[{
          type:'fill_blank',section:'Test',stem:'The stack follows ____ order.',options:[],
          source:{kind:'original',refs:[ref]},answer:{origin:'material',refs:[ref],values:['LIFO']},rubric:null,
        }]
        body=JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({questions,review:[],notice:''})}}],usage:{prompt_tokens:100,completion_tokens:30}})
      }
      queueMicrotask(()=>window.examReply(id,200,body))
    }}
  })
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('导入')
  const picker=page.getByLabel('选择文件',{exact:true})
  const toast=page.locator('.import-read-toast')
  await picker.setInputFiles({name:'empty.txt',mimeType:'text/plain',buffer:Buffer.from('')})
  await page.getByText('1 份文件读取失败',{exact:false}).first().waitFor()
  assert.equal(await toast.count(),0)
  await picker.setInputFiles({name:'stack.txt',mimeType:'text/plain',buffer:Buffer.from('1. The stack follows ____ order.\nAnswer: LIFO')})
  await toast.waitFor()
  assert.match(await toast.innerText(),/资料导入成功 · 1 份[\s\S]*AI 模型提取题目/)
  assert.equal(await page.evaluate(()=>window.aiCalls),0)
  // It must not block the next action on mobile or remain forever.
  await toast.waitFor({state:'hidden',timeout:8000})
  await click('使用 DeepSeek 提取原题')
  const dock=page.locator('.task-dock')
  await dock.getByText('已完成 · 1 道题',{exact:false}).waitFor()
  assert.equal(await page.evaluate(()=>window.aiCalls),1)
  await dock.getByRole('button',{name:'核对题目',exact:true}).click()
  await page.getByRole('heading',{name:'核对题目',exact:true}).waitFor()
  assert.equal(await page.locator('.preview-q').count(),1)
  assert.match(await page.locator('.preview-q').innerText(),/LIFO/)
  assert.match(await page.locator('.preview-q').innerText(),/暂无解析/)
  await page.getByRole('button',{name:'保存到题库',exact:true}).first().click()
  await page.waitForFunction(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    const memory=await new Promise(resolve=>{const r=db.transaction('memory-text').objectStore('memory-text').get('records');r.onsuccess=()=>resolve(r.result)})
    db.close()
    return memory?.entries?.filter(r=>r.purpose==='资料导入'&&r.reviewed).length===1 && memory.entries.every(r=>r.purpose!=='出题')
  })
  assert.equal(await page.evaluate(()=>window.aiCalls),1)
  assert.deepEqual(errors,[])
  console.log('PASS: failure gets no success toast, valid file toast disappears, one AI call retains original and answer without explanation')
} finally {await browser.close()}
