import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'

const browser = await chromium.launch({executablePath: process.env.CHROME || '/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try {
  mkdirSync('release',{recursive:true})
  const page=await browser.newPage({viewport:{width:390,height:850},locale:'zh-CN'})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url().startsWith('http')) errors.push(r.url())})
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true})
  const click=async(name,scope)=>button(name,scope).click()
  const shot=async name=>page.screenshot({path:'release/'+name+'.png',animations:'disabled'})
  const state=()=>page.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass'); r.onsuccess=()=>resolve(r.result)})
    const tx=db.transaction('study').objectStore('study').get('state')
    const result=await new Promise(resolve=>{tx.onsuccess=()=>resolve(tx.result)})
    db.close()
    return result
  })
  const fits=async()=>assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('继续当前题目')
  await click('收藏本题')
  await page.evaluate(()=>{
    window.calls=[]
    window.fetch=async(url,{body})=>{
      window.calls.push(body)
      const refs=['P1']
      const q={section:'栈的原理与操作',type:'single_choice',stem:'新资料中的栈顶是哪一项？',options:[{id:'A',text:'最后压入'},{id:'B',text:'首先压入'}],
        source:{kind:'original',refs},answer:{origin:'ai',refs,values:['A']},explanation:{origin:'ai',refs,text:'后进先出'},rubric:null}
      const note={section:q.section,summary:'后进先出是规则',topics:[{title:'栈顶',content:'最后压入'}],keywords:[{term:'后进先出',kind:'concept'}]}
      const content=JSON.stringify({questions:[q],review:[],notice:'',chapterNotes:[note]})
      return Response.json({usage:{prompt_tokens:42,completion_tokens:20},choices:[{message:{content}}]})
    }
  })
  await click('导入')
  await page.locator('#secret').fill('sample-key')
  await click('保存')
  const paste=page.locator('textarea').first()
  const text='新资料中的栈顶是哪一项？\nA. 最后压入\nB. 首先压入\n答案：A'
  const dock=page.locator('.task-dock')
  await paste.fill(text)
  await click('使用 DeepSeek 提取原题')
  await click('合并到已有题库',dock)
  await fits()
  assert.equal(await button('合并并练习').first().isDisabled(),true)
  await page.getByLabel('目标题库').selectOption('sample')
  await page.getByText(/新增 1 题/).waitFor()
  await shot('merge-review')
  await button('合并并练习').first().click()
  await page.locator('.stem').waitFor()
  await click('导入')
  await page.getByLabel('保存到题库').selectOption('sample')
  await paste.fill(text)
  await click('使用 DeepSeek 提取原题')
  await click('核对题目',dock)
  await page.getByText(/跳过 1 道重复题/).waitFor()
  await button('合并并练习').first().click()
  await page.locator('.stem').waitFor()
  const calls=await page.evaluate(()=>window.calls)
  assert.equal(calls.length,2)
  assert.doesNotMatch(calls[0],/已有题库结构/)
  assert.match(calls[1],/已有题库结构/)
  assert.match(calls[1],/队列与典型应用/)
  const merged=await state()
  assert.equal(merged.banks.length,1)
  assert.equal(merged.banks[0].questions.length,16)
  assert.equal(merged.banks[0].entries[0].saved,true)
  assert.ok(merged.usage.every(row=>row.bankId==='sample'))
  console.log('Merge before and after generation, progress, cost and deduplication OK')
  assert.match(calls[0],/keywords/)
  assert.ok(merged.banks[0].notes.some(n=>n.keywords?.some(k=>k.term==='后进先出')))
  await click('打开设置')
  const reading=page.locator('.reading-settings')
  await reading.scrollIntoViewIfNeeded()
  await page.getByRole('slider',{name:'正文字号'}).press('End')
  await page.getByRole('slider',{name:'文字深浅'}).press('Home')
  await page.getByLabel('概念颜色').fill('#7744aa')
  const color=async el=>el.evaluate(m=>getComputedStyle(m).color)
  const concept=page.locator('mark[data-kind="concept"]').first()
  assert.equal(await color(concept),'rgb(119, 68, 170)')
  await fits()
  await shot('reading-settings')
  await click('资料库')
  await concept.waitFor()
  assert.equal(await color(concept),'rgb(119, 68, 170)')
  await fits()
  const prefs=(await state()).reading
  assert.equal(prefs.size,150)
  assert.equal(prefs.strength,70)
  await click('打开设置')
  await click('重置阅读设置',reading)
  assert.notEqual(await color(concept),'rgb(119, 68, 170)')
  console.log('Keyword preview, colors, sizing and local reading preferences OK')
  assert.deepEqual(errors,[])
} finally { await browser.close() }
