import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { initialData } from '../src/features/banks/example.ts'
import { day } from '../src/features/practice/progress.ts'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 mkdirSync('release',{recursive:true})
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const data=initialData();data.introDismissed=true;data.steinsGateUnlocked=true;data.theme='steins-gate-light'
 const bank=data.banks[0], base=new Date();base.setHours(12,0,0,0)
 const records=[]
 for(let i=0;i<24;i++){
   if(i===2||i===4||i===9)continue
   const stamp=new Date(base);stamp.setDate(stamp.getDate()-i)
   const at=stamp.getTime(),count=(i%8)+1
   const items=Array.from({length:count},(_,j)=>({uid:`${i}-${j}`,stem:'模拟内容',attempt:{correct:j===count-1&&i%3===0?null:j%3!==0,values:['A']},at,ms:30000}))
   records.push({id:'round-'+i,label:'测试练习 '+i,section:'all',at,total:count,items,ended:at+100})
 }
 bank.rounds=records
 bank.notes=[{section:'第一章 · 栈',summary:'**后进先出**是栈的原则。',refs:[],keywords:[{term:'后进先出',kind:'concept'}],topics:[
 {title:'栈的定义',content:'栈的基本概况。',refs:[],points:[{title:'实际例子',content:'**2. Stream + async* + yield：随时间到达的事件序列**\n浏览器撤销使用后进先出。',refs:[]},{title:'使用条件',content:'仅操作栈顶。'}]},
 {title:'栈的操作',content:'入栈和出栈。',points:[{title:'入栈',content:'push 新元素。'}]}
 ]}]
 await page.evaluate(async d=>{
   const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
   await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
 },data)
 await page.reload();await click('记录')
 const chart=page.locator('.history-charts')
 await chart.waitFor()
 assert.equal(await chart.locator('.history-svg, .history-distribution > svg').count(),3)
 assert.equal(await chart.getByLabel('图表查看日期').locator('option').count(),14)
 assert.equal(await chart.getByLabel('图表查看日期').inputValue(),day(base.getTime()))
 const before=await chart.getByLabel('图表查看日期').inputValue()
 await chart.getByRole('button',{name:'前一段图表'}).click()
 assert.notEqual(await chart.getByLabel('图表查看日期').inputValue(),before)
 await chart.getByRole('button',{name:'后一段图表'}).click()
 assert.equal(await chart.getByLabel('图表查看日期').inputValue(),before)
 await click('今日')
 await page.waitForFunction(()=>document.querySelectorAll('.history-charts select[aria-label="图表查看日期"] option').length===1)
 assert.equal(await chart.getByLabel('图表查看日期').locator('option').count(),1)
 await click('全部')
 for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:850})
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),'history at '+width)
 }
 await page.setViewportSize({width:390,height:850});await chart.scrollIntoViewIfNeeded()
 await page.screenshot({path:'release/history-charts-390.png',animations:'disabled'})
 await click('资料库')
 await click('知识结构图')
 const map=page.locator('.chapter-knowledge-map');await map.waitFor()
 assert.equal(await map.locator('.knowledge-topic-node').count(),2)
 await map.getByRole('button',{name:/栈的定义/}).click()
 assert.equal(await map.locator('.knowledge-point-node').count(),2)
 await map.getByRole('button',{name:/实际例子/}).click()
 await map.getByText('浏览器撤销使用',{exact:false}).waitFor()
 assert.equal(await map.locator('[data-study-field="point-0-0"]').count(),1)
 assert.equal(await map.locator('.md-bold').filter({hasText:'Stream + async* + yield'}).count(),1)
 assert.doesNotMatch(await map.locator('[data-study-field="point-0-0"]').innerText(),/\*\*2\./)
 for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:850})
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),'map at '+width)
 }
 await page.setViewportSize({width:390,height:850})
 await map.scrollIntoViewIfNeeded()
 await page.screenshot({path:'release/materials-map-390.png',animations:'disabled'})
 await click('文字资料')
 assert.equal(await map.count(),0)
 await page.locator('.note-tree-topic').first().click()
 await page.getByText('浏览器撤销使用',{exact:false}).waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS: offline history charts, day windows/filter, mobile widths, interactive chapter map and original text')
}finally{await browser.close()}
