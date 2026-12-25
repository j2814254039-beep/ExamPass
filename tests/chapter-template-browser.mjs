import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { initialData } from '../src/features/banks/example.ts'
import { mkdirSync } from 'node:fs'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try{
 mkdirSync('release',{recursive:true})
 const page=await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
 page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||15000))
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const click=(name,scope=page)=>scope.getByRole('button',{name,exact:true}).click()
 const fits=async(label)=>{
  const size=await page.evaluate(()=>({body:document.body.scrollWidth,root:document.documentElement.scrollWidth,w:innerWidth}))
  assert.ok(size.body<=size.w&&size.root<=size.w,`${label}: ${JSON.stringify(size)}`)
 }
 await page.goto(pathToFileURL('dist/ExamPass.html').href)
 await click('跳过引导')
 const data=initialData();data.introDismissed=true;data.theme='steins-gate';data.steinsGateUnlocked=true
 const chapter='第一章 '+('LongChapterNameWithoutSpaces'.repeat(8))
 const bank=data.banks[0],old=bank.questions[0].section
 for(const q of bank.questions)if(q.section===old)q.section=chapter
 for(const note of bank.notes)if(note.section===old){
  note.section=chapter
  note.summary='## 重点\n```cpp\nstd::string example = "'+'x'.repeat(230)+'";\n```\n| 项目 | 内容 |\n| --- | --- |\n| 测试 | '+('wide '.repeat(12))+'|'
 }
 await page.evaluate(async d=>{
  const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
  await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')});db.close()
 },data)
 await page.reload()
 await click('练习')
 await page.locator('.chapter-card').filter({hasText:'LongChapterName'}).click()
 await page.locator('.setup-grid').waitFor()
 await fits('first chapter entry')
 await page.locator('.setup-foot .solid').click()
 await page.locator('.scope-banner').getByRole('button',{name:'章节列表'}).click()
 await page.locator('.chapter-card').filter({hasText:'LongChapterName'}).click()
 await page.locator('.resume-session').waitFor()
 const summary=page.locator('.practice-setup-view details').filter({hasText:'本章总结'})
 if(!await summary.evaluate(e=>e.open))await summary.locator('summary').click()
 for(const width of [320,360,390,430,768,1280]){
  await page.setViewportSize({width,height:850})
  await fits('active chapter at '+width)
  assert.ok(await page.locator('.md-block').evaluate(e=>e.scrollWidth>e.clientWidth || innerWidth>1000))
 }
 await page.setViewportSize({width:390,height:850})
 await page.locator('.resume-session').scrollIntoViewIfNeeded()
 await page.screenshot({path:'release/chapter-fixed-390.png',animations:'disabled'})
 await click('打开设置')
 const section=page.locator('.tutor-template-settings')
 await section.scrollIntoViewIfNeeded()
 assert.equal(await section.locator('.tutor-template-card').count(),5)
 assert.equal(await section.locator('textarea').count(),0)
 await page.screenshot({path:'release/template-grid-390.png',animations:'disabled'})
 await click('添加快捷问答模板',section)
 let dlg=page.getByRole('dialog',{name:'添加快捷问答模板'})
 await dlg.getByLabel('按钮名称').fill('临时')
 await dlg.getByLabel('提问内容').fill('未保存的草稿')
 await click('取消',dlg)
 assert.equal(await section.locator('.tutor-template-card').count(),5)
 await click('添加快捷问答模板',section)
 dlg=page.getByRole('dialog',{name:'添加快捷问答模板'})
 assert.ok(await dlg.getByRole('button',{name:'保存模板'}).isDisabled())
 await dlg.getByLabel('按钮名称').fill('举个例子')
 await dlg.getByLabel('提问内容').fill('用一个简短的例子解释。')
 await dlg.getByLabel('显示时机').selectOption('before')
 await click('保存模板',dlg)
 assert.equal(await section.locator('.tutor-template-card').count(),6)
 await click('编辑模板 举个例子',section)
 dlg=page.getByRole('dialog',{name:'编辑快捷问答模板'})
 assert.equal(await dlg.getByLabel('提问内容').inputValue(),'用一个简短的例子解释。')
 assert.equal(await dlg.getByLabel('显示时机').inputValue(),'before')
 await dlg.getByLabel('按钮名称').fill('例子讲解')
 await page.screenshot({path:'release/template-edit-390.png',animations:'disabled'})
 await click('保存模板',dlg)
 await click('首页')
 await page.reload()
 await click('打开设置')
 await click('编辑模板 例子讲解',section)
 dlg=page.getByRole('dialog',{name:'编辑快捷问答模板'})
 await click('删除模板',dlg)
 await click('取消删除',dlg)
 await click('取消',dlg)
 assert.equal(await section.locator('.tutor-template-card').count(),6)
 await click('编辑模板 例子讲解',section)
 dlg=page.getByRole('dialog',{name:'编辑快捷问答模板'})
 await click('删除模板',dlg)
 await click('确认删除',dlg)
 assert.equal(await section.locator('.tutor-template-card').count(),5)
 await click('恢复默认',section)
 dlg=page.getByRole('dialog',{name:'恢复默认快捷模板'})
 await click('取消',dlg)
 assert.equal(await section.locator('.tutor-template-card').count(),5)
 await click('恢复默认',section)
 await click('确认恢复',dlg)
 assert.equal(await section.locator('.tutor-template-card').count(),5)
 await fits('settings')
 assert.deepEqual(errors,[])
 console.log('PASS: active session chapter width, horizontal code scroll, template tile add/edit/cancel/delete/restore and persistence')
}finally{await browser.close()}
