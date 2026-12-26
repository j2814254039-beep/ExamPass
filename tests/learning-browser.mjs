import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { initialData } from '../src/features/banks/example.ts'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try {
  const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
  const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  const data=initialData()
  data.introDismissed=true
  const text=Array.from({length:18},(_,i)=>`要点${i+1}。 `+'完整段落内容。'.repeat(32)+'\n\n').join('')
  data.banks[0].notes=[{section:'第一章',summary:'本章重点',refs:[],topics:[{title:'知识点一',content:'概述',points:[{title:'细分知识点',content:text}]}]},
    {section:'第二章',summary:'第二章内容',refs:[],topics:[{title:'知识点二',content:'详细解释'}]}]
  await page.evaluate(async d=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')})
    db.close()
    localStorage.removeItem('exampass_config_v1')
    localStorage.setItem('exampass_word_cache_v1',JSON.stringify({'LEGACYWORDZZZ':'原释义'}))
  },data)
  await page.reload()
  await click('资料库')
  await page.locator('.note-tree-toggle').getByText('第一章',{exact:true}).waitFor()
  await page.locator('.note-tree-toggle').getByText('第二章',{exact:true}).waitFor()
  await page.locator('.note-tree-topic').first().click()
  const point=page.locator('.chapter-point').first(), input=point.getByLabel('段落目标页码')
  await input.fill('999999')
  assert.ok(await point.getByRole('button',{name:'跳转',exact:true}).isDisabled())
  await input.fill('3')
  await input.press('Enter')
  const long=point.locator('p [data-study-field]').first()
  await page.waitForFunction(()=>Number(document.querySelector('.chapter-point p [data-study-field]')?.dataset.studyOffset)>0)
  const offset=Number(await long.getAttribute('data-study-offset'))
  const quote=await long.evaluate(host=>{
    const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);walker.nextNode()
    const r=document.createRange();r.setStart(walker.currentNode,1);r.setEnd(walker.currentNode,5)
    const s=getSelection();s.removeAllRanges();s.addRange(r);return r.toString()
  })
  await click('标注选中文字')
  await click('薄荷')
  await click('保存标注')
  await long.locator('[data-highlight=mint]').waitFor()
  await click('在导图中定位：细分知识点',point)
  const map=page.locator('.chapter-knowledge-map').first()
  assert.equal(await map.locator('.knowledge-node[aria-pressed=true]').innerText(),'细分知识点')
  await click('阅读正文',map)
  assert.equal(Number(await long.getAttribute('data-study-offset')),offset)
  assert.equal(await long.locator('[data-highlight=mint]').innerText(),quote)
  const stored=await page.evaluate(async()=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    const result=await new Promise(resolve=>{const r=db.transaction('study').objectStore('study').get('state');r.onsuccess=()=>resolve(r.result)})
    db.close();return result
  })
  assert.equal(stored.dictionaryAdditions.legacywordzzz,'原释义')
  assert.ok(!await page.evaluate(()=>localStorage.getItem('exampass_word_cache_v1')))
  const mark=stored.banks[0].annotations['chapter:第一章'].find(m=>m.anchor)
  assert.equal(mark.anchor.start,offset+1)
  assert.equal(text.slice(mark.anchor.start,mark.anchor.start+mark.anchor.quote.length),quote)
  await click('查单词')
  await page.getByLabel('待查询单词').fill('legacywordzzz')
  await page.getByText('原释义',{exact:true}).waitFor()
  await assert.doesNotReject(async()=>assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)))
  console.log('PASS: durable legacy dictionary migration, chapter tree, target page jump, original annotation offsets')
} finally { await browser.close() }
