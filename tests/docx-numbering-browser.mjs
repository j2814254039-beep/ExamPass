import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import { zipSync, strToU8 } from 'fflate'

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const p = (text, id) => '<w:p>' + (id ? '<w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+id+'"/></w:numPr></w:pPr>' : '') + '<w:r><w:t>'+text+'</w:t></w:r></w:p>'
const body = [p('A stack follows ____ order.',1),p('A queue follows ____ order.',1),p('Answer Key'),p('LIFO',2),p('FIFO',2)].join('')
const numbering = '<w:numbering xmlns:w="'+w+'"><w:abstractNum w:abstractNumId="4"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="4"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num><w:num w:numId="2"><w:abstractNumId w:val="4"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num></w:numbering>'
const fixture = (content, name = 'numbered.docx') => ({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(zipSync({'word/document.xml':strToU8('<w:document xmlns:w="'+w+'"><w:body>'+content+'</w:body></w:document>'),'word/numbering.xml':strToU8(numbering)}))})
const browser = await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try {
  const page = await newOfflinePage(browser,{viewport:{width:390,height:850},locale:'zh-CN'})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(15000)
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const run = async (file, expected) => {
    await page.goto(pathToFileURL('dist/ExamPass.html').href)
    const skip = page.getByRole('button',{name:'跳过引导',exact:true})
    if (await skip.isVisible()) await skip.click()
    await click('导入')
    await page.getByLabel('选择文件',{exact:true}).setInputFiles(file)
    await page.getByText('离线本地提取已有题目',{exact:false}).click()
    await click('本地提取')
    await page.getByRole('heading',{name:'核对题目',exact:true}).waitFor()
    assert.equal(await page.locator('.preview-q').count(),expected)
    assert.equal(await page.getByText('暂无答案 · 待补充',{exact:false}).count(),0)
    const answers = await page.locator('.preview-q').evaluateAll(items=>items.map(item=>{
      const p = Array.from(item.querySelectorAll('p')).find(el=>el.querySelector('b')?.textContent==='参考答案：')
      return p?.textContent.replace('参考答案：','').trim()
    }))
    assert.ok(answers.every(Boolean))
    return answers
  }
  assert.deepEqual(await run(fixture(body),2),['LIFO','FIFO'])
  const inline = [p('A stack follows ____ order.',1),p('Answer: LIFO'),p('A queue follows ____ order.',1),p('答案：FIFO')].join('')
  assert.deepEqual(await run(fixture(inline,'inline.docx'),2),['LIFO','FIFO'])
  if(process.env.DOCX_SAMPLE) {
    const actual = await run(process.env.DOCX_SAMPLE,Number(process.env.DOCX_COUNT))
    if(process.env.DOCX_ANSWERS) assert.deepEqual(actual,JSON.parse(process.env.DOCX_ANSWERS))
    console.log('Provided Word document: '+actual.length+' verified answers')
  }
  assert.deepEqual(errors,[])
  console.log('Word automatic numbering with separate answer list and start overrides passed real import UI')
} finally {await browser.close()}
