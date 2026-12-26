import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { newOfflinePage } from './browser-helper.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})

try {
  const page = await newOfflinePage(browser, { viewport: { width: 320, height: 760 }, locale: 'zh-CN' })
  page.setDefaultTimeout(Number(process.env.UI_TIMEOUT_MS || 10000))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))

  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const field = (scope, name) => scope.getByLabel(name, { exact: true })
  const templateDialog = (title) =>
    page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
  const fits = () =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth,
    )

  async function openTemplates() {
    await button('打开设置').click()
    const section = page.getByRole('region', { name: '快捷 AI 问答模板', exact: true })
    await section.waitFor()
    return section
  }

  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await button('跳过引导').click()
  let templates = await openTemplates()
  await button('给我一点提示', templates).waitFor()
  assert.ok(await fits(), 'template settings should fit a 320px viewport')

  const add = button('添加快捷问答模板', templates)
  await add.click()
  let editor = templateDialog('添加问答模板')
  await editor.waitFor()
  assert.ok(await fits(), 'add dialog should fit a 320px viewport')
  let name = field(editor, '按钮名称')
  let prompt = field(editor, '提问内容')
  let phase = field(editor, '显示时机')
  let save = button('保存', editor)
  await prompt.fill('有效提问')
  await name.fill('   ')
  assert.equal(await save.isDisabled(), true, 'whitespace-only name must not be saved')
  await name.fill('临时模板')
  await prompt.fill('   ')
  assert.equal(await save.isDisabled(), true, 'whitespace-only prompt must not be saved')
  await prompt.fill('临时提问')
  assert.equal(await save.isEnabled(), true)
  await button('取消', editor).click()
  await editor.waitFor({ state: 'hidden' })
  assert.equal(await button('临时模板', templates).count(), 0)

  await add.click()
  editor = templateDialog('添加问答模板')
  await editor.waitFor()
  name = field(editor, '按钮名称')
  prompt = field(editor, '提问内容')
  phase = field(editor, '显示时机')
  await name.fill('同类练习')
  await prompt.fill('请再给我一道同类练习题。')
  await phase.selectOption('after')
  assert.equal(await phase.inputValue(), 'after')
  await button('保存', editor).click()
  await editor.waitFor({ state: 'hidden' })
  await button('同类练习', templates).waitFor()

  await button('给我一点提示', templates).click()
  editor = templateDialog('编辑问答模板')
  await editor.waitFor()
  name = field(editor, '按钮名称')
  prompt = field(editor, '提问内容')
  phase = field(editor, '显示时机')
  assert.equal(await name.inputValue(), '给我一点提示')
  assert.equal(await phase.inputValue(), 'before')
  await name.fill('分步提示')
  await prompt.fill('请分步骤给出提示，先不要说出最终答案。')
  await phase.selectOption('all')
  await button('保存', editor).click()
  await editor.waitFor({ state: 'hidden' })
  await button('分步提示', templates).waitFor()
  assert.equal(await button('给我一点提示', templates).count(), 0)

  await page.reload()
  templates = await openTemplates()
  await button('同类练习', templates).waitFor()
  await button('分步提示', templates).click()
  editor = templateDialog('编辑问答模板')
  await editor.waitFor()
  assert.equal(await field(editor, '按钮名称').inputValue(), '分步提示')
  assert.equal(await field(editor, '提问内容').inputValue(), '请分步骤给出提示，先不要说出最终答案。')
  assert.equal(await field(editor, '显示时机').inputValue(), 'all')

  await button('删除模板', editor).click()
  const confirmDelete = button('确认删除')
  await confirmDelete.waitFor()
  await confirmDelete.click()
  await confirmDelete.waitFor({ state: 'hidden' })
  assert.equal(await button('分步提示', templates).count(), 0)

  await button('恢复默认', templates).click()
  const confirmRestore = button('确认恢复')
  await confirmRestore.waitFor()
  await confirmRestore.click()
  await confirmRestore.waitFor({ state: 'hidden' })
  await button('给我一点提示', templates).waitFor()
  assert.equal(await button('同类练习', templates).count(), 0)

  await page.setViewportSize({ width: 390, height: 850 })
  assert.ok(await fits(), 'template settings should fit a 390px viewport')
  assert.deepEqual(errors, [])
  console.log('PASS: template add, cancel, validation, edit, persistence, delete, restore and mobile layout')
} finally {
  await browser.close()
}
