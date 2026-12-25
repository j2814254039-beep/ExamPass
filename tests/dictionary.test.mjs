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
