import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { startOrdered } from './practice-helper.mjs'

const browser = await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',headless:true,chromiumSandbox:true})
try {
  const page=await browser.newPage({viewport:{width:390,height:850},locale:'zh-CN'})
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())})
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS||7000))
  const click=name=>page.getByRole('button',{name,exact:true}).first().click()
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await click('跳过引导')
  await click('导入')
  await page.getByPlaceholder('可直接粘贴文字，也可以和上方已选文件一起使用…').fill('1. Which one?\nA. One\nB. Two\n2. Word ____\n参考答案\n2. Hello')
  await page.locator('main summary').last().click()
  await click('本地提取')
  await page.getByText('暂无答案 · 待补充').waitFor()
  await click('保存到题库')
  await startOrdered(page)
  await page.locator('.options button').first().click()
  await click('暂存待判定')
  await page.locator('.feedback h3').filter({hasText:'待判定'}).waitFor()
  await click('下一题')
  await page.getByLabel('第 1 空').fill('Hello')
  await click('提交答案')
  await page.locator('.feedback h3').filter({hasText:'回答正确'}).waitFor()
  await click('查看结果')
  const stats = await page.locator('.study-stats').first().innerText()
  assert.match(stats,/待判定\s*1/)
  assert.match(stats,/答错\s*0/)
  assert.match(stats,/正确率\s*100%/)
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('PASS: trailing answer sheet + pending grade + excluded from accuracy')
} finally { await browser.close() }
