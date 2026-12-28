import test from 'node:test'
import assert from 'node:assert/strict'
import { generateChapterNotes } from '../src/api/chapters.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import {
  buildChapterGenerationScope,
  chapterOptionsFor,
  defaultChapterSelection,
  mergeGeneratedChapterNotes,
} from '../src/features/materials/chapterGeneration.ts'

function question(id, section) {
  return {
    section,
    type: 'single_choice',
    stem: `${section}题干${id}`,
    options: [{ id: 'A', text: `${section}选项` }],
    source: { kind: 'original', refs: [`${id}-SOURCE`] },
    answer: { origin: 'material', refs: [`${id}-ANSWER`], values: ['A'] },
    explanation: {
      origin: 'material',
      refs: [`${id}-EXPLANATION`],
      text: `${section}解析${id}`,
    },
    rubric: {
      origin: 'material',
      refs: [`${id}-RUBRIC`],
      criteria: [{ criterion: `${section}评分`, points: 1 }],
    },
  }
}

function page(id, file, text = `${id}正文`) {
  return { id, label: id, file, text }
}

function fixture() {
  const questions = [
    question('A1', '第一章'),
    question('B1', '第二章'),
    question('B2', '第二章'),
    question('C1', '第三章'),
  ]
  const pages = [
    ...['A1', 'B1', 'B2', 'C1'].flatMap((id) =>
      ['SOURCE', 'ANSWER', 'EXPLANATION', 'RUBRIC'].map((kind) =>
        page(
          `${id}-${kind}`,
          `${id.startsWith('A') ? '第一章' : id.startsWith('B') ? '第二章' : '第三章'}.pdf`,
        ),
      ),
    ),
    page('A-EXTRA', '第一章.pdf', '第一章完整课件片段'),
    page('B-EXTRA', '第二章.pdf', '第二章完整课件片段'),
    page('C-EXTRA', '第三章.pdf', '第三章完整课件片段'),
  ]
  const notes = ['第一章', '第二章', '第三章'].map((section) => ({
    section,
    summary: `${section}旧笔记`,
    topics: [{ title: `${section}旧考点`, content: '旧内容' }],
    refs: [],
  }))
  return { pages, questions, notes }
}

test('chapter scope selects one or several chapters and only their necessary pages', () => {
  const bank = fixture()
  const options = chapterOptionsFor(bank)
  assert.deepEqual(
    options.map((option) => option.section),
    ['第一章', '第二章', '第三章'],
  )
  assert.equal(options.find((option) => option.section === '第二章').questionCount, 2)
  assert.equal(options.find((option) => option.section === '第二章').pageCount, 9)

  const scope = buildChapterGenerationScope(bank, ['第三章', '第二章'])
  assert.deepEqual(scope.sections, ['第二章', '第三章'])
  assert.deepEqual(
    scope.questions.map((item) => item.stem),
    ['第二章题干B1', '第二章题干B2', '第三章题干C1'],
  )
  assert.equal(
    scope.pages.some((item) => item.id === 'A-EXTRA' || item.id.startsWith('A1-')),
    false,
  )
  assert.equal(
    scope.pages.some((item) => item.id === 'B1-RUBRIC' || item.id === 'B-EXTRA'),
    true,
  )
  assert.equal(
    scope.pages.some((item) => item.id === 'C-EXTRA'),
    true,
  )

  assert.deepEqual(defaultChapterSelection(bank), ['第一章'])
  assert.deepEqual(defaultChapterSelection({ ...bank, notes: [] }), ['第一章', '第二章', '第三章'])
  assert.deepEqual(defaultChapterSelection(bank, '第三章'), ['第三章'])
})

test('partial merge preserves every unselected note and keeps old data when regeneration fails', () => {
  const previous = fixture().notes
  const regenerated = {
    section: '第二章',
    summary: '第二章新笔记',
    topics: [{ title: '新考点', content: '新内容' }],
    refs: [],
  }
  const merged = mergeGeneratedChapterNotes(previous, [regenerated], ['第二章'])
  assert.deepEqual(
    merged.notes.map((note) => note.section),
    ['第一章', '第二章', '第三章'],
  )
  assert.equal(merged.notes[0], previous[0])
  assert.equal(merged.notes[1], regenerated)
  assert.equal(merged.notes[2], previous[2])
  assert.equal(merged.updated, 1)
  assert.equal(merged.preserved, 0)
  assert.equal(merged.changed, true)

  const fallback = { ...regenerated, summary: '失败摘要', fallback: true }
  const failed = mergeGeneratedChapterNotes(previous, [fallback], ['第二章'])
  assert.equal(failed.notes[1], previous[1])
  assert.equal(failed.notes[0], previous[0])
  assert.equal(failed.notes[2], previous[2])
  assert.equal(failed.updated, 0)
  assert.equal(failed.preserved, 1)
  assert.equal(failed.changed, false)

  const missing = mergeGeneratedChapterNotes(previous, [], ['第二章'])
  assert.equal(missing.notes[1], previous[1])
  assert.equal(missing.preserved, 1)
  assert.equal(missing.changed, false)
})

test('chapter generation sends only selected questions and necessary material fragments', async (t) => {
  const bank = fixture()
  const calls = []
  setAiConfig()
  await saveKey('material-generation-test-key')
  t.after(async () => {
    await saveKey('')
    setAiConfig()
  })
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const body = JSON.parse(init.body)
    calls.push(body)
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary: '重新整理完成',
              topics: [{ title: '核心考点', content: '依据所选片段整理' }],
            }),
          },
        },
      ],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    })
  })

  const scope = buildChapterGenerationScope(bank, ['第二章', '第三章'])
  const generated = await generateChapterNotes(scope.questions, scope.pages, '局部生成测试', 'bank-1')
  assert.equal(calls.length, 2)
  assert.deepEqual(
    generated.map((note) => note.section),
    ['第二章', '第三章'],
  )

  const payloads = calls.map((body) => JSON.parse(body.messages[1].content))
  assert.deepEqual(payloads.map((payload) => payload.章节).sort(), ['第二章', '第三章'].sort())
  const chapter2 = payloads.find((payload) => payload.章节 === '第二章')
  const chapter3 = payloads.find((payload) => payload.章节 === '第三章')
  assert.match(chapter2.资料片段, /B-EXTRA|B1-RUBRIC/)
  assert.doesNotMatch(chapter2.资料片段, /第一章|A-EXTRA|C-EXTRA/)
  assert.match(chapter2.本章题目要点, /第二章题干B1/)
  assert.match(chapter2.本章题目要点, /第二章题干B2/)
  assert.doesNotMatch(chapter2.本章题目要点, /第一章题干|第三章题干/)
  assert.match(chapter3.资料片段, /C-EXTRA/)
  assert.doesNotMatch(chapter3.资料片段, /第一章|第二章|A-EXTRA|B-EXTRA/)
  assert.equal(JSON.stringify(payloads).includes('第一章'), false)

  const chapter2Note = generated.find((note) => note.section === '第二章')
  assert.ok(chapter2Note.refs.includes('B-EXTRA'))
  assert.ok(chapter2Note.refs.includes('B1-RUBRIC'))

  const merged = mergeGeneratedChapterNotes(bank.notes, generated, scope.sections)
  assert.equal(merged.updated, 2)
  assert.equal(merged.notes[0], bank.notes[0])
  assert.equal(merged.notes[1].summary, '重新整理完成')
  assert.equal(merged.notes[2].summary, '重新整理完成')
})

test('a failed chapter request keeps the previously saved note', async (t) => {
  const bank = fixture()
  setAiConfig()
  await saveKey('material-generation-test-key')
  t.after(async () => {
    await saveKey('')
    setAiConfig()
  })
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    calls.push(JSON.parse(init.body))
    return new Response('unavailable', { status: 503 })
  })

  const scope = buildChapterGenerationScope(bank, ['第二章'])
  const generated = await generateChapterNotes(scope.questions, scope.pages, '失败测试', 'bank-1')
  assert.equal(calls.length, 1)
  assert.equal(generated.length, 1)
  assert.equal(generated[0].fallback, true)

  const merged = mergeGeneratedChapterNotes(bank.notes, generated, scope.sections)
  assert.equal(merged.notes[1], bank.notes[1])
  assert.equal(merged.notes[1].summary, '第二章旧笔记')
  assert.equal(merged.updated, 0)
  assert.equal(merged.preserved, 1)
  assert.equal(merged.changed, false)
})
