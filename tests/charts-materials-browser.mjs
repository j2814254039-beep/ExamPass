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
 {title:'栈的操作',content:'只在**栈顶**进行插入和删除。\n\n- 入栈 `push` 将新元素放到栈顶。\n- 出栈 `pop` 移除并返回栈顶元素。',points:[{title:'入栈',content:'依次压入 **A、B、C**，此时 C 在栈顶，A 在栈底。\n\n> 易错提醒：先弹出的是 C，最后才是 A。'}]},
 {title:'顺序存储',content:'采用连续地址存放元素。'},
 {title:'链式存储',content:'使用指针连接各个结点。'}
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
 const map=page.locator('.chapter-knowledge-map');await map.waitFor()
 const reader=page.locator('.chapter-reader')
 const passage=reader.locator('[data-study-field="point-0-0"]')
 const topic=map.locator('.knowledge-topic-node').first()
 const point=map.locator('.knowledge-point-node').first()
 const viewport=map.locator('.knowledge-map-viewport')
 assert.equal(await map.locator('.knowledge-topic-node').count(),4)
 assert.equal(await map.locator('.knowledge-map-canvas > svg path').count(),4)
 assert.equal(await reader.locator('[data-study-field="summary"] mark').innerText(),'后进先出')
 await topic.click()
 assert.equal(await map.locator('.knowledge-point-node').count(),2)
 assert.equal(await map.locator('.map-excerpt').innerText(),'栈的基本概况。')
 await point.click()
 assert.match(await map.locator('.map-excerpt').innerText(),/浏览器撤销使用后进先出/)
 assert.doesNotMatch(await map.locator('.map-excerpt').innerText(),/\*\*/)
 await click('阅读正文', map)
 await passage.waitFor()
 assert.equal(await passage.count(),1)
 assert.ok(await passage.evaluate(el=>el.closest('[data-passage]')===document.activeElement))
 assert.equal(await passage.locator('.md-bold').filter({hasText:'Stream + async* + yield'}).count(),1)
 assert.doesNotMatch(await passage.innerText(),/\*\*2\./)
 await click('在导图中定位：实际例子',reader)
 assert.equal(await point.getAttribute('aria-pressed'),'true')
 await point.click()
 assert.equal(await topic.getAttribute('aria-pressed'),'true')
 await topic.click()
 assert.equal(await map.locator('.knowledge-point-node').count(),0)
 assert.equal(await topic.getAttribute('aria-expanded'),'false')
 assert.equal(await passage.isVisible(),false)
 await click('全部展开',map)
 assert.equal(await map.locator('.knowledge-point-node').count(),3)
 await topic.click()
 assert.equal(await map.locator('.knowledge-point-node').count(),1)
 assert.equal(await map.getByRole('button',{name:/栈的操作/}).getAttribute('aria-expanded'),'true')
 await click('全部收起',map)
 assert.equal(await map.locator('.knowledge-point-node').count(),0)
 await reader.locator('.note-tree-topic').first().click()
 assert.equal(await topic.getAttribute('aria-expanded'),'true')
 await click('全屏查看导图',map)
 const full=page.getByRole('dialog',{name:'全屏思维导图'})
 await full.waitFor()
 await click('适应画布',full)
 await page.keyboard.press('Escape')
 await full.waitFor({state:'detached'})
 await click('重置导图视图',map)
 await click('放大导图',map)
 assert.equal(await map.getByLabel('导图缩放比例').innerText(),'120%')
 await click('纵向树',map)
 await page.waitForFunction(()=>{const el=document.querySelector('.knowledge-map-viewport');return el&&el.scrollWidth>el.clientWidth})
 await viewport.evaluate(el=>el.scrollLeft=0)
 // Blank-canvas drag (mouse) is an alternative to native touch/scrollbars.
 await viewport.scrollIntoViewIfNeeded()
 const rect=await viewport.boundingBox()
 assert.ok(rect)
 await page.mouse.move(rect.x+90,rect.y+5)
 await page.mouse.down()
 await page.mouse.move(rect.x+35,rect.y+5,{steps:5})
 await page.mouse.up()
 assert.ok(await viewport.evaluate(el=>el.scrollLeft>0),'mouse drag pans the canvas')
 await map.getByRole('button',{name:'缩小导图'}).click()
 assert.equal(await map.getByLabel('导图缩放比例').innerText(),'80%')
 await map.getByRole('button',{name:'重置导图视图'}).click()
 for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:850})
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),'horizontal map at '+width)
 }
 await click('思维导图',map)
 await click('全部展开',map)
 for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:850})
   await click('适应画布',map)
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),'mind map at '+width)
   if(width===390||width===1280) await map.screenshot({path:'release/mind-map-'+width+'.png',animations:'disabled'})
 }
 await map.locator('.map-heading').click()
 assert.equal(await viewport.count(),0)
 assert.equal(await passage.isVisible(),true)
 await click('在导图中定位：使用条件',reader)
 await viewport.waitFor()
 assert.equal(await map.locator('.knowledge-node[aria-pressed=true]').innerText(),'使用条件')
 await reader.locator('[data-study-field="topic-0"]').click()
 assert.equal(await topic.getAttribute('aria-pressed'),'true')
 await reader.locator('[data-study-field="point-0-1"]').click()
 assert.equal(await map.locator('.knowledge-node[aria-pressed=true]').innerText(),'使用条件')
 await click('全部收起',map)
 await map.getByRole('button',{name:'栈的操作'}).click()
 await map.getByRole('button',{name:'入栈'}).click()
 assert.equal(await reader.locator('.note-topic[open] .md-list').count(),2)
 assert.equal(await reader.locator('.chapter-point[data-current=true] .md-quote').count(),1)
 for(const width of [390,1280]){
   await page.setViewportSize({width,height:1700})
   await reader.evaluate(el=>el.scrollIntoView({block:'center'}))
   await reader.screenshot({path:'release/chapter-reader-'+width+'.png',animations:'disabled'})
 }
 assert.deepEqual(errors,[])
 console.log('PASS: offline history charts, day windows/filter, mobile widths, interactive chapter map and original text')
}finally{await browser.close()}
