import test from 'node:test'
import assert from 'node:assert/strict'
import { chapterNote, instruction } from '../src/features/import/batch.ts'
import { keywordRanges } from '../src/features/reading/reading.ts'
import { mergeBank } from '../src/features/banks/merge.ts'
import { example } from '../src/features/banks/example.ts'

test('AI keywords only reference existing prose and use known categories', () => {
  const text = '栈顶与栈、C++'
  const keywords = [
    { term: '栈', kind: 'concept' },
    { term: '栈顶', kind: 'focus' },
    { term: 'C++', kind: 'trap' },
  ]
  const raw = {
    summary: text,
    topics: [{ title: '栈', content: '栈顶' }],
    keywords: [
      null,
      ...keywords,
      ...keywords,
      { term: '未提及', kind: 'focus' },
      { term: '顶', kind: 'constructor' },
      { term: '与', kind: 'bad' },
    ],
  }
  const note = chapterNote(raw, '栈', [])
  assert.deepEqual(note.keywords, keywords)
  assert.deepEqual(
    keywordRanges(text, note.keywords).map(({ start, end }) => text.slice(start, end)),
    ['栈顶', '栈', 'C++'],
  )
  assert.equal(chapterNote({ ...raw, keywords: null }, '栈', []).keywords, undefined)
  assert.match(
    instruction({ includeNotes: true, pages: [], templates: [] }, 'original', 1, '').guard,
    /keywords/,
  )
  const guard=instruction({includeNotes:true,pages:[],templates:[]},'original',1,'').guard
  assert.match(guard,/实际用途、适用场景/)
  assert.match(guard,/Markdown/)
})
test('merging notes keeps previous keywords and adds new ones once', () => {
  const bank = example(),
    incoming = example()
  incoming.notes[0].keywords = [{ term: 'LIFO', kind: 'concept' }]
  const merged = mergeBank(mergeBank(bank, incoming), incoming)
  assert.equal(merged.notes[0].keywords.length, bank.notes[0].keywords.length + 1)
})

test('chapter highlights survive missing or loosely formatted keyword output without changing the note', () => {
  const raw = {
    summary: '采用**逆序访问**。',
    topics: [{title:'顺序栈', content:'顺序栈用数组组织元素。'}],
    trap:'不要混淆**栈顶指针**和容量。',
  }
  const note = chapterNote(raw, '数据结构', [])
  assert.deepEqual(note.keywords, [
    {term:'栈顶指针',kind:'trap'}, {term:'逆序访问',kind:'focus'}, {term:'顺序栈',kind:'concept'},
  ])
  assert.equal(note.summary, raw.summary)
  assert.deepEqual(chapterNote({...raw,keywords:['顺序栈',{term:'**逆序访问**',kind:'重点'},'不存在']}, '栈', []).keywords,
    [{term:'顺序栈',kind:'concept'},{term:'逆序访问',kind:'focus'}])
})
