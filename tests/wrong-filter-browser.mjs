import { chromium } from 'playwright-core'
import { newOfflinePage } from './browser-helper.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { initialData } from '../src/features/banks/example.ts'

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: true,
  chromiumSandbox: true,
})

try {
  const page = await newOfflinePage(browser, { viewport: { width: 390, height: 850 }, locale: 'zh-CN' })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (error) => {
    errors.push(error.message)
    console.log('PAGEERROR', error.message)
  })

  await page.goto(pathToFileURL('dist/ExamPass.html').href)
  await page.getByRole('button', { name: '跳过引导', exact: true }).click()

  const data = initialData()
  data.introDismissed = true
  const bank = data.banks[0]
  const template = structuredClone(bank.questions[0])
  bank.id = 'wrong-filter-test'
  bank.name = '错题筛选测试'
  bank.entries = {}
  bank.questions = []
  bank.review = []
  bank.index = 0
  bank.run = undefined
  bank.rounds = []
  data.active = bank.id

  const add = (section, type, origin, stemKind, optionKeyword = '') => {
    const index = bank.questions.length
    const stem =
      stemKind === 'target'
        ? `目标关键词错题 ${index + 1}`
        : stemKind === 'option'
          ? `没有题干关键字的题目 ${index + 1}`
          : `其他无关错题 ${index + 1}`
    const question = {
      ...structuredClone(template),
      section,
      type,
      stem,
      options: [
        { id: 'A', text: optionKeyword || '甲选项' },
        { id: 'B', text: '乙选项' },
      ],
      source: { kind: origin, refs: [...template.source.refs] },
      answer: {
        ...structuredClone(template.answer),
        origin: 'material',
        refs: [...template.answer.refs],
        values: ['A'],
      },
      explanation: {
        ...structuredClone(template.explanation),
        origin: 'material',
        refs: [...template.explanation.refs],
        text: '筛选测试解析',
      },
      rubric: null,
      display: undefined,
    }
    bank.questions.push(question)
    bank.entries[index] = {
      uid: `wrong-${index}`,
      wrong: true,
      history: [{ values: ['A'], correct: false }],
      result: { values: ['A'], correct: false },
      draft: [],
    }
  }

  for (let i = 0; i < 23; i++) add('栈', 'single_choice', 'original', 'target')
  add('栈', 'single_choice', 'derived', 'target')
  add('栈', 'single_choice', 'derived', 'target')
  add('队列', 'single_choice', 'original', 'target')
  add('队列', 'single_choice', 'original', 'target')
  add('栈', 'multiple_choice', 'original', 'target')
  add('栈', 'multiple_choice', 'original', 'target')
  add('栈', 'single_choice', 'original', 'other')
  add('栈', 'single_choice', 'original', 'other')
  add('栈', 'single_choice', 'original', 'option', '这里含选项专属词')

  await page.evaluate(async (state) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('exampass')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('study', 'readwrite')
      transaction.oncomplete = resolve
      transaction.onerror = () => reject(transaction.error)
      transaction.objectStore('study').put(state, 'state')
    })
    db.close()
  }, data)

  await page.reload()
  await page.getByRole('button', { name: '管理题库', exact: true }).click()
  await page.getByRole('button', { name: /^重命名章节 / }).first().click()
  const draft = page.getByLabel('新章节名称')
  await draft.fill('临时章节名')
  await page.getByRole('tab', { name: /本库错题本/ }).click()
  await page.getByRole('tab', { name: /章节与题目/ }).click()
  assert.equal(await draft.inputValue(), '临时章节名')
  await page.locator('.section-group-head').getByRole('button',{name:'取消',exact:true}).click()
  await page.getByRole('tab', { name: /本库错题本（32）/ }).click()
  const filter = page.getByRole('search', { name: '筛选错题' })
  await filter.waitFor()
  const main = page.locator('main')
  const keyword = filter.getByLabel('关键词筛选')
  const section = filter.getByLabel('按章节筛选')
  const type = filter.getByLabel('按题型筛选')
  const origin = filter.getByLabel('按来源筛选')
  const clear = filter.getByRole('button', { name: '清空筛选', exact: true })

  assert.equal(await clear.isDisabled(), true)
  await keyword.fill('目标关键词')
  await section.selectOption('栈')
  await type.selectOption('single_choice')
  await origin.selectOption('original')
  await main.getByText('当前筛选 23 / 32 道错题', { exact: true }).waitFor()

  const pager = main.locator('.pager')
  assert.match((await pager.innerText()).replace(/\s+/g, ' '), /1 \/ 2/)
  assert.equal(await main.locator('.record-card').count(), 20)
  await pager.getByRole('button', { name: '下一页', exact: true }).click()
  assert.match((await pager.innerText()).replace(/\s+/g, ' '), /2 \/ 2/)
  assert.equal(await main.locator('.record-card').count(), 3)
  assert.equal(await main.getByRole('button', { name: '重练筛选结果（23 题）', exact: true }).count(), 1)

  await clear.click()
  assert.equal(await keyword.inputValue(), '')
  assert.equal(await section.inputValue(), 'all')
  assert.equal(await type.inputValue(), 'all')
  assert.equal(await origin.inputValue(), 'all')
  assert.equal(await clear.isDisabled(), true)
  await main.getByText('当前题库共 32 道错题', { exact: true }).waitFor()
  assert.match((await pager.innerText()).replace(/\s+/g, ' '), /1 \/ 2/)
  assert.equal(await main.locator('.record-card').count(), 20)

  await keyword.fill('选项专属词')
  await main.getByText('当前筛选 1 / 32 道错题', { exact: true }).waitFor()
  assert.equal(await main.locator('.record-card').count(), 1)
  await main.locator('.record-card').filter({ hasText: '没有题干关键字的题目 32' }).waitFor()

  await keyword.fill('完全搜不到的关键词')
  await main.getByText('当前筛选 0 / 32 道错题', { exact: true }).waitFor()
  await main.getByText('没有匹配当前筛选条件的错题，可以调整条件或清空筛选。', { exact: true }).waitFor()
  assert.equal(await main.locator('.record-card').count(), 0)
  assert.equal(await main.locator('.pager').count(), 0)
  assert.equal(await main.getByRole('button', { name: /重练/ }).count(), 0)
  await main.getByRole('button', { name: '重置筛选条件', exact: true }).click()
  assert.equal(await keyword.inputValue(), '')

  await keyword.fill('目标关键词')
  await section.selectOption('栈')
  await type.selectOption('single_choice')
  await origin.selectOption('original')
  await main.getByText('当前筛选 23 / 32 道错题', { exact: true }).waitFor()
  await main.getByRole('button', { name: '重练筛选结果（23 题）', exact: true }).click()
  await page.locator('.scope-banner').waitFor()
  const scope = await page.locator('.scope-banner').innerText()
  assert.match(scope, /错题筛选/)
  assert.match(scope, /栈/)
  assert.match(scope, /单选题/)
  assert.match(scope, /仅原题/)
  assert.match(scope, /关键词：目标关键词/)
  await page.waitForFunction(async () => {
    const db = await new Promise((resolve) => {
      const request = indexedDB.open('exampass')
      request.onsuccess = () => resolve(request.result)
    })
    const state = await new Promise((resolve) => {
      const request = db.transaction('study').objectStore('study').get('state')
      request.onsuccess = () => resolve(request.result)
    })
    db.close()
    return state?.banks?.[0]?.run?.ids?.length === 23
  })
  const runIds = await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const request = indexedDB.open('exampass')
      request.onsuccess = () => resolve(request.result)
    })
    const state = await new Promise((resolve) => {
      const request = db.transaction('study').objectStore('study').get('state')
      request.onsuccess = () => resolve(request.result)
    })
    db.close()
    return state.banks[0].run.ids
  })
  assert.deepEqual(
    runIds,
    Array.from({ length: 23 }, (_, i) => i),
  )
  assert.deepEqual(errors, [])
  console.log('PASS: wrong-book combined filters, pagination, clear, empty state and filtered practice')
} finally {
  await browser.close()
}
