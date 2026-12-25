import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  APP_MANUAL_PROMPT,
  cosineSimilarity,
  needsCrossSessionLookup,
  retrieveCrossSessionContext,
  retrieveMemories,
} from '../src/features/ai/assistant.ts'

test('assistant manual prompt covers core ExamPass features', () => {
  assert.match(APP_MANUAL_PROMPT, /划词标注/)
  assert.match(APP_MANUAL_PROMPT, /合并到已有题库/)
  assert.match(APP_MANUAL_PROMPT, /向量化/)
})

test('retrieveMemories ranks by cosine similarity when vectors exist and local keywords otherwise', () => {
  const now = Date.now()
  const memories = [
    { id: '1', content: '我经常把栈和队列的操作顺序弄混', source: 'assistant', at: now, vector: [1, 0, 0] },
    { id: '2', content: '期末复习目标是操作系统进程调度', source: 'manual', at: now, vector: [0, 1, 0] },
  ]
  const byVec = retrieveMemories('无关词', memories, [0, 0.99, 0.01], 1)
  assert.equal(byVec[0].id, '2')
  assert.ok(cosineSimilarity([1, 0], [1, 0]) > 0.99)

  const byText = retrieveMemories('栈和队列总是混淆', memories, undefined, 1)
  assert.equal(byText[0].id, '1')
})

test('cross-session context stays isolated unless user explicitly asks about prior sessions', () => {
  const sessions = [
    {
      id: 's1',
      title: '数据结构复习',
      messages: [{ role: 'user', content: '二叉平衡树旋转怎么记？' }],
      createdAt: 1,
      updatedAt: 10,
    },
    {
      id: 's2',
      title: '当前会话',
      messages: [],
      createdAt: 2,
      updatedAt: 20,
    },
  ]
  assert.equal(needsCrossSessionLookup('帮我解释什么是死锁'), false)
  assert.deepEqual(retrieveCrossSessionContext('帮我解释什么是死锁', sessions, 's2'), [])

  assert.equal(needsCrossSessionLookup('我之前在别的会话聊过二叉平衡树吗？'), true)
  const cross = retrieveCrossSessionContext('我之前在别的会话聊过二叉平衡树吗？', sessions, 's2')
  assert.equal(cross.length, 1)
  assert.equal(cross[0].title, '数据结构复习')
})
