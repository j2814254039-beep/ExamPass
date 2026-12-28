import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { initialData } from '../src/features/banks/example.ts'
import {startOrdered} from './practice-helper.mjs'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 const inline='$x_1^2$'
 const display='$$\n\\int_0^1 \\frac{1}{\\sqrt{x}} dx\n$$'
 const invalid=['$\\frac{1}$','$\\href{https://example.org}{x}$','$\\includegraphics{bad}$','$\\def\\a{\\a}\\a$']
 const content=[
  '# 标题','- **要点**','> 说明 `$x^2$`',
  '前'+inline+'后与 \\(\\sqrt{2}\\)',display,'\\[a^2 + b^2\\]',
  '\\begin{matrix}a&b\\\\c&d\\end{matrix}',invalid.join(' '),
  '| 项目 | 值 |','|---|---|','| 数据 | 42 |',
  '```java','int value = 42; // $x^2$ '+'long '.repeat(35),'```','<img src=x onerror=alert(1)>',
 ].join('\n')
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const data=initialData();data.introDismissed=true
 const q=data.banks[0].questions[0];q.stem=content;q.options[0].text='```js\nconst a = 1;\n```';q.explanation.text=content
 data.banks[0].notes=[{section:'第一章',summary:content,refs:[],topics:[{title:'标题',content:content}]}]
 await page.evaluate(async d=>{
   const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
   await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
 },data)
 await page.reload()
 await startOrdered(page)
 const stem=page.locator('.stem')
 await stem.locator('.md-heading').waitFor()
 assert.equal(await stem.locator('.md-table').count(),1)
 assert.equal(await stem.locator('.md-syntax-keyword').first().innerText(),'int')
 assert.equal(await stem.locator('img').count(),0)
 const formulas=stem.locator('.md-formula')
 const firstMath=formulas.first()
 assert.equal(await firstMath.locator('math msubsup').count(),1)
 assert.equal(await formulas.nth(1).locator('math msqrt').count(),1)
 assert.equal(await formulas.nth(2).locator('math[display=block] mfrac msqrt').count(),1)
 assert.equal(await formulas.nth(2).locator('mo').first().textContent(),'∫')
 assert.equal(await formulas.nth(3).locator('math[display=block] msup').count(),2)
 assert.equal(await formulas.nth(4).locator('math mtable').count(),1)
 assert.deepEqual((await formulas.allTextContents()).slice(5),invalid)
 assert.equal(await stem.locator('math').count(),5)
 assert.equal(await stem.locator('.md-code').innerText(),'$x^2$')
 assert.equal(await stem.locator('.md-block math,.md-code math,.md-formula a').count(),0)
 assert.equal(await formulas.nth(2).evaluate(el=>{
  getSelection().selectAllChildren(el)
  return getSelection().toString()
 }),display)
 assert.equal(await firstMath.evaluate(el=>{
  const r=document.createRange()
  r.setStart(el.previousSibling.lastChild,el.previousSibling.textContent.length-1)
  r.setEnd(el.nextSibling.firstChild,1)
  getSelection().removeAllRanges()
  getSelection().addRange(r)
  const clipboardData=new DataTransfer()
  el.previousSibling.dispatchEvent(new ClipboardEvent('copy',{bubbles:true,cancelable:true,clipboardData}))
  return clipboardData.getData('text/plain')
 }),'前'+inline+'后')
 await page.evaluate(()=>getSelection().removeAllRanges())
 assert.ok(await stem.locator('.md-block').evaluate(e=>e.scrollWidth>e.clientWidth))
 assert.equal(await page.locator('.options > button .md-copy').count(),0)
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 // Exercise the copy control without relying on a real device clipboard.
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async x=>window.copiedCode=x}}))
 await stem.getByRole('button',{name:'复制代码'}).click()
 assert.ok((await page.evaluate(()=>window.copiedCode)).startsWith('int value = 42; // $x^2$'))
 await page.screenshot({path:'release/markdown-practice.png'})
 // Annotation start must still refer to raw source, not rendered Markdown syntax or copy label.
 const expected=content.indexOf('value')
 const token=stem.locator('.md-block').first()
 await token.evaluate(host=>{
  const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);let n
  while(n=walker.nextNode()){const i=n.textContent.indexOf('value');if(i>=0){const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+5);getSelection().removeAllRanges();getSelection().addRange(r);break}}
 })
 await click('标注选中文字')
 await click('薄荷');await click('保存标注')
 await token.locator('[data-highlight=mint]').waitFor()
 await firstMath.dblclick()
 assert.equal(await page.evaluate(()=>getSelection().toString()),inline)
 await click('标注选中文字')
 await click('薄荷');await click('保存标注')
 await firstMath.locator('[data-highlight=mint]').waitFor()
 assert.equal(await firstMath.locator('math msubsup').count(),1)
 const stored=await page.evaluate(async()=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
  const data=await new Promise(resolve=>{const r=db.transaction('study').objectStore('study').get('state');r.onsuccess=()=>resolve(r.result)});db.close();return data
 })
 const anchors=stored.banks[0].entries[0].annotations.map(a=>a.anchor)
 assert.ok(anchors.some(a=>a.start===expected&&a.quote==='value'))
 assert.ok(anchors.some(a=>a.start===content.indexOf(inline)&&a.quote===inline))
 await click('资料库')
 await page.locator('.paged-study-text .md-table').first().waitFor()
 // AI replies render the same component and color values follow the theme.
 await click('打开设置');await page.locator('#secret').fill('mock-chat')
 await page.locator('#secret').locator('..').getByRole('button',{name:'保存',exact:true}).click()
 const longMath='$'+'x^2+'.repeat(30)+'y$'
 await page.evaluate(x=>{window.fetch=async()=>Response.json({choices:[{message:{content:x}}]})},content+'\n长公式 '+longMath)
 await click('助手');await page.getByLabel('向站内 AI 助手提问').fill('示例');await click('发送')
 const chat=page.locator('.msg.assistant').last();await chat.locator('.md-block').waitFor()
 assert.equal(await chat.locator('.md-heading').innerText(),'标题')
 assert.equal(await chat.locator('math mfrac').count(),1)
 assert.ok(await chat.locator('.md-formula').last().evaluate(el=>el.scrollWidth>el.clientWidth))
 const first=await chat.locator('.md-block').evaluate(e=>getComputedStyle(e).backgroundColor)
 await page.locator('.mobile-bar .brand').click({clickCount:5})
 await page.locator('html[data-theme="steins-gate"]').waitFor()
 await click("助手")
 const dark=await chat.locator('.md-block').evaluate(e=>getComputedStyle(e).backgroundColor)
 assert.notEqual(first,dark)
 assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 await page.waitForTimeout(1300)
 await page.screenshot({path:'release/markdown-steins-chat.png'})
 assert.deepEqual(errors,[])
 console.log('PASS: offline Markdown and MathML, safe fallback, code, copy and raw annotation offsets')
}finally{await browser.close()}
