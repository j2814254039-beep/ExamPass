import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import CFB from 'cfb'

const ns =
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
const word = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const run = (value) => '<m:r><m:t>' + value + '</m:t></m:r>'
const sq = '<m:sSup><m:e>' + run('x') + '</m:e><m:sup>' + run('2') + '</m:sup></m:sSup>'
const fract =
  '<m:f><m:num>' +
  run('1') +
  '</m:num><m:den><m:rad><m:deg/><m:e>' +
  run('1−') +
  sq +
  '</m:e></m:rad></m:den></m:f>'
const integral =
  '<m:oMath><m:nary><m:naryPr><m:chr m:val="∫"/></m:naryPr><m:sub>' +
  run('0') +
  '</m:sub><m:sup>' +
  run('1') +
  '</m:sup><m:e>' +
  fract +
  run('dx') +
  '</m:e></m:nary></m:oMath>'
const fixture = (name, files) => ({
  name,
  mimeType: 'application/octet-stream',
  buffer: Buffer.from(zipSync(files)),
})
const doc = fixture('公式.docx', {
  'word/document.xml': strToU8(
    '<w:document ' +
      word +
      ' ' +
      ns +
      '><w:body><w:p><w:r><w:t>求积分</w:t></w:r>' +
      integral +
      '</w:p><w:p><w:r><w:t>浓度 H</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="subscript"/></w:rPr><w:t>2</w:t></w:r><w:r><w:t>O</w:t></w:r></w:p><w:p><m:oMath><m:f><m:num>' +
      run('2') +
      '</m:num></m:f></m:oMath></w:p></w:body></w:document>',
  ),
})
const embedded = CFB.utils.cfb_new()
const eq = Buffer.from([3, 1, 1, 3, 0, 10, 1, 2, 131, 121, 0, 0, 0])
const header = Buffer.alloc(28)
header.writeUInt16LE(28)
header.writeUInt32LE(eq.length, 8)
CFB.utils.cfb_add(embedded, 'Equation Native', Buffer.concat([header, eq]))
const slides = fixture('习题.pptx', {
  'ppt/slides/slide1.xml': strToU8(
    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      ns +
      '><mc:AlternateContent><mc:Choice><a:p><a:r><a:t>求值</a:t></a:r>' +
      integral +
      '</a:p></mc:Choice><mc:Fallback><a:p><a:r><a:t>备用重复文本</a:t></a:r></a:p></mc:Fallback></mc:AlternateContent><a:p><a:r><a:t>e</a:t></a:r><a:r><a:rPr baseline="30000"/><a:t>x</a:t></a:r></a:p><p:oleObj progId="Equation.3" r:id="rId3"/></p:sld>',
  ),
  'ppt/slides/_rels/slide1.xml.rels': strToU8(
    '<Relationships><Relationship Id="rId3" Target="../embeddings/object.bin"/></Relationships>',
  ),
  'ppt/embeddings/object.bin': CFB.write(embedded, { type: 'buffer' }),
  'ppt/slides/slide2.xml': strToU8('<doc/>'),
})
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})
try {
  const page = await newOfflinePage(browser, { viewport: { width: 390, height: 850 }, locale: 'zh-CN' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await click('跳过引导')
  await click('导入')
  await page.getByLabel('选择文件', { exact: true }).setInputFiles([doc, slides])
  for (const title of ['公式.docx', '习题.pptx']) {
    const item = page.locator('.doc-item').filter({ hasText: title })
    await item.locator('summary').click()
    for (const tag of ['mfrac', 'msqrt', 'msubsup']) assert.equal(await item.locator(tag).count(), 1, tag)
    assert.doesNotMatch(await item.textContent(), /备用重复文本/)
    if (title.endsWith('docx')) {
      assert.equal(await item.locator('msub').count(), 1)
      assert.match(await item.locator('.doc-meta').innerText(), /未识别的公式/)
    } else {
      assert.equal(await item.locator('msup').count(), 2)
      assert.match(await item.textContent(), /1 页未提取到文字/)
      assert.equal(await item.locator('math').count(), 3)
    }
  }
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1))
  assert.deepEqual(errors, [])
  console.log('PASS Office equations, scripts, embedded OLE, fallback deduplication and page warnings')
} finally {
  await browser.close()
}
