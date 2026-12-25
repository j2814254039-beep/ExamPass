import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { initialData } from '../src/features/banks/example.ts'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 mkdirSync('release',{recursive:true})
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const data=initialData();data.introDismissed=true;data.steinsGateUnlocked=true;data.theme='steins-gate-light'
 const bank=data.banks[0], at=Date.now(),items=bank.questions.slice(0,13).map((q,i)=>({uid:bank.entries[i]?.uid||'round-'+i,stem:q.stem,attempt:{correct:i!==12,values:['A']},at:at+i,ms:49000}))
 bank.rounds=[{id:'layouttest',label:'第3章 面向对象 Dart 与集合泛型（13 题）',section:bank.questions[0].section,at,total:13,items,ended:at+100}]
 await page.evaluate(async d=>{
 const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
 await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
 },data)
 await page.reload();await click('记录')
 const record=page.getByText(/第3章 面向对象 Dart 与集合泛型/).first()
 await record.click()
 const stats=page.locator('.round-stats')
 await stats.waitFor()
 assert.deepEqual(await stats.locator('dd').allInnerTexts(),['13/13','12','1','0','92%'])
 const check=async(width)=>{
  await page.setViewportSize({width,height:850})
  const r=await stats.evaluate(el=>({outer:el.getBoundingClientRect().width,metrics:[...el.children].map(n=>{
   const r=n.getBoundingClientRect(), dd=n.querySelector('dd'), style=getComputedStyle(dd)
   return {x:r.x,y:r.y,w:r.width,bg:style.backgroundColor,color:style.color}
  })}))
  const [a,b,c,d,e]=r.metrics
  if(width<=620){
   assert.equal(a.y,b.y);assert.equal(c.y,d.y);assert.ok(c.y>a.y);assert.ok(e.y>c.y)
   assert.ok(Math.abs(a.w-b.w)<1&&Math.abs(c.w-d.w)<1)
   assert.ok(Math.abs(e.w-r.outer)<1)
  }else{
   assert.ok(r.metrics.every(m=>Math.abs(m.y-a.y)<1&&Math.abs(m.w-a.w)<1))
  }
  assert.equal(new Set(r.metrics.map(m=>m.bg)).size,5,'each numeric pill has a distinguishable background')
  assert.ok(r.metrics.every(m=>m.bg!==m.color),'numbers contrast against their background')
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
 }
 for(const w of [320,360,390,430,768,1280])await check(w)
 await page.setViewportSize({width:390,height:850})
 for(const theme of ['anime','sakura','night','manga','minimal-light','minimal-dark','steins-gate','steins-gate-light']){
  // Apply theme tokens to the active report without altering persisted data.
  await page.locator('html').evaluate((e,t)=>e.dataset.theme=t,theme)
  await check(390)
  if(theme==='steins-gate-light')await page.screenshot({path:'release/round-result-390.png',animations:'disabled'})
 }
 console.log('PASS: 13/13, 12 correct, 1 wrong, 0 pending, 92%; balanced responsive stats and theme-based numeric colors')
}finally{await browser.close()}
