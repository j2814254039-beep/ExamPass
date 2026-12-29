import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { startOrdered } from './practice-helper.mjs'
import { initialData } from '../src/features/banks/example.ts'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const sizes = [[360,740],[540,860],[768,1024],[820,1180],[900,600],[912,1368],[1024,768],[1180,820],[1280,800]]
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, chromiumSandbox: true })
try {
  const page = await newOfflinePage(browser, { viewport: {width:768,height:1024}, hasTouch:true, locale:'zh-CN' })
  page.setDefaultTimeout(10000)
  const click = name => page.getByRole('button', {name, exact:true}).click()
  async function check(view) {
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height})
      const overflow = await page.evaluate(() => {
        const elements = document.querySelectorAll('html,.rail,.paper,.paper .tags,.question-tools,.sheet.desktop,.paper .foot,.heading,.assistant-layout,.study-bank,.chapter-grid,.materials-grid')
        return [...elements].filter(e=>e.clientWidth && e.scrollWidth > e.clientWidth+1)
          .map(e=>[e.className,e.clientWidth,e.scrollWidth])
      })
      assert.deepEqual(overflow, [], view + ' ' + width + ' ' + JSON.stringify(overflow))
      if (view==='practice') {
        assert.equal(await page.locator('.sheet.desktop:visible,.sheet-toggle.mobile:visible').count(), 1)
        if ([768,1024].includes(width)) await page.screenshot({path:'release/tablet-'+width+'.png',animations:'disabled'})
      }
    }
  }
  await page.addInitScript(() => {
    window.grades = []
    window.stopped = []
    window.ExamPass = { send(raw) {
      const m = JSON.parse(raw)
      if (m.action === 'request') window.grades.push(m.id)
      else if (m.action === 'cancel') window.stopped.push(m.id)
      else queueMicrotask(() => window.examReply(m.id,200,m.action==='has'?'true':''))
    }}
  })
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await page.locator('.home-hero').waitFor()
  const data = initialData()
  data.introDismissed = true
  const bank = data.banks[0]
  const q = bank.questions.find(q=>q.type==='short_answer')
  const rubric = {...q.rubric,origin:'ai'}
  const answer = {...q.answer,origin:'ai'}
  const original = {kind:'original',refs:q.source.refs}
  bank.questions = [
    {...q,source:original,answer,rubric},
    {...q,source:{...original,kind:'derived'},answer,rubric},
    {...q,source:original,answer:{...answer,origin:'material'},rubric},
    {...q,source:original,answer:{origin:'missing',refs:[],values:[]},rubric:null},
    {...q,source:original,answer:{...answer,origin:'user',refs:[]},rubric:null},
    {...bank.questions[0],answer:{...bank.questions[0].answer,origin:'ai'}}
  ]
  await page.evaluate(async d=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('exampass');r.onsuccess=()=>resolve(r.result)})
    await new Promise((resolve,reject)=>{const tx=db.transaction('study','readwrite');tx.oncomplete=resolve;tx.onerror=reject;tx.objectStore('study').put(d,'state')})
    db.close()
  },data)
  await page.reload()
  await page.locator('.home-hero').waitFor()
  await check('home')
  await startOrdered(page)
  const tags = page.locator('.paper .tags .origin,.paper .tags .ai-source')
  assert.deepEqual(await tags.allTextContents(), ['课件原题','AI 补答','AI 评分点'])
  await check('practice')
  await click('专注模式')
  const draft = '栈后进先出，队列先进先出。\n'.repeat(55)
  const field = page.getByLabel('你的答案',{exact:true})
  await field.fill(draft)
  await click('AI 判题')
  await page.getByRole('button',{name:/停止AI 判题/}).click()
  await page.getByRole('button',{name:'AI 判题',exact:true}).waitFor()
  assert.equal(await field.inputValue(),draft)
  assert.deepEqual(await page.evaluate(()=>window.stopped),await page.evaluate(()=>window.grades))
  await click('AI 判题')
  await page.waitForFunction(()=>window.grades.length===2)
  await page.evaluate(()=>{
    const result = {items:[{earned:2,comment:'后进先出'},{earned:2,comment:'先进先出'}]}
    window.examReply(window.grades[1],200,JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}))
  })
  await page.locator('.feedback').getByText(/AI 评分.*4 \/ 4 分/).waitFor()
  await click('退出专注')
  await page.locator('.feedback').getByText('AI 参考答案',{exact:true}).waitFor()
  await page.locator('.feedback').getByText(/AI 建议得分点/).waitFor()
  for (const [index,expected] of [['AI 出题','AI 答案','AI 评分点'],['课件原题','AI 评分点'],['课件原题'],['课件原题'],['课件原题','AI 补答']].entries()) {
    await click('第 '+(index+2)+' 题 未答')
    assert.deepEqual(await tags.allTextContents(),expected)
  }
  await click('助手')
  await page.locator('.assistant-layout').waitFor()
  await check('assistant')
  await click('资料库')
  await page.locator('.materials-view').waitFor()
  await check('materials')
  console.log('Tablet and question source tags OK')
} finally {
  await browser.close()
}
