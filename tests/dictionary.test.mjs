import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readDictionary } from '../src/features/dictionary/dictionary.ts'

const search = readDictionary(readFileSync('src/features/dictionary/ecdict.tsv.gz'))

test('dictionary supports mixed case, punctuation and technical vocabulary', () => {
  assert.match(search(' “Stack，” ').entry.meaning, /栈/)
  assert.match(search('Flutter').entry.meaning, /跨平台/)
  assert.match(search('Data  structure').entry.meaning, /数据结构/)
  assert.ok(search('hello').entry.phonetic)
})

test('dictionary preserves direct meanings and finds base forms', () => {
  assert.equal(search('running').entry.word, 'running')
  assert.equal(search('running').root, 'run')
  assert.equal(search('went').entry.word, 'go')
  assert.equal(search('studies').root, 'study')
  assert.equal(search('children').root, 'child')
})

test('partial words offer completions and unknown words remain misses', () => {
  assert.ok(search('algori').suggestions.includes('algorithm'))
  assert.equal(search('zzzzzzzz').entry, undefined)
  assert.equal(search('constructor').entry.word, 'constructor')
  assert.deepEqual(search(' ').suggestions, [])
})

import { checkedWordAddition, lookupWithAdditions, normalizeDictionaryAdditions } from '../src/features/dictionary/dictionary.ts'
test('AI additions are normalized, visible as direct hits and prefix suggestions', () => {
  const local = normalizeDictionaryAdditions({' “Zygomaticzygo!” ': '测试词条', 'stack': '补充', 'bad': 1})
  assert.equal(lookupWithAdditions('ZYGOMATICZYGO', local, search).addition, '测试词条')
  assert.deepEqual(lookupWithAdditions('zygomaticz', local, search).suggestions, ['zygomaticzygo'])
  assert.match(lookupWithAdditions('stack', local, search).entry.meaning, /栈/)
  assert.equal(lookupWithAdditions('stack', local, search).addition, '补充')
  assert.equal(checkedWordAddition({found:false}), null)
  assert.throws(() => checkedWordAddition({found:true,explanation:''}), /格式/)
  assert.equal(checkedWordAddition({found:true,explanation:' 生词定义 '}), '生词定义')
})
