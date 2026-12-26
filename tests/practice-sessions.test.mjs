import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../src/features/banks/example.ts'
import {
  newRun,
  record,
  runQuestionIds,
  roundQuestionIds,
  sessionProgress,
  unfinishedSessions,
} from '../src/features/practice/progress.ts'
import { pageWindow } from '../src/features/practice/pagination.ts'
import { exportBackupJson, migrateData, parseBackupJson } from '../src/core/storage.ts'

const attempt = (correct, values = ['A']) => ({ correct, values })
const bank = (id, extra = {}) => ({
  ...example(),
  id,
  name: id,
  run: undefined,
  rounds: [],
  entries: {},
  ...extra,
})

test('记录页数据列出所有题库的现存未完成场次并保留可恢复进度', () => {
  const a = bank('a', {
    entries: {
      0: { uid: 'u0', draft: ['A'], result: attempt(true) },
      1: { uid: 'u1', draft: ['B'] },
    },
    run: { id: 'ra', label: 'A 场', section: 'all', ids: [1, 0, 99, 1], cursor: 0, at: 200 },
  })
  const b = bank('b', {
    run: { id: 'rb', label: 'B 场', section: 'all', ids: [2], cursor: 99, at: 100 },
  })
  const rows = unfinishedSessions([bank('empty'), b, a])
  assert.deepEqual(
    rows.map((row) => row.bank.id),
    ['a', 'b'],
  )
  assert.deepEqual(rows[0].ids, [1, 0])
  assert.equal(rows[0].done, 1)
  assert.equal(rows[0].total, 2)
  assert.equal(rows[0].cursor, 0)
  assert.equal(rows[0].pos, 2)
  assert.equal(rows[1].cursor, 2)
  assert.equal(rows[1].pos, 1)
  assert.deepEqual(sessionProgress(a, a.run).ids, [1, 0])
})

test('重刷当前场次复用同组与顺序，重置本场而保留历史快照', () => {
  let b = newRun(example(), [2, 0, 1], '原场次')
  const old = b.run
  b = { ...b, ...record(b, 2, attempt(false, ['B']), 900, 10, b.entries[2].uid, old.id) }
  const oldRound = b.rounds[0]
  const next = newRun(b, runQuestionIds(b, old), old.label)
  assert.notEqual(next.run.id, old.id)
  assert.deepEqual(next.run.ids, [2, 0, 1])
  assert.equal(next.entries[2].result, undefined)
  assert.deepEqual(next.entries[2].draft, [])
  assert.equal(next.entries[2].history.length, 1)
  assert.equal(next.entries[2].wrong, true)
  assert.deepEqual(next.rounds, [oldRound])
  const after = { ...next, ...record(next, 0, attempt(true), 400, 20, next.entries[0].uid, next.run.id) }
  assert.equal(after.rounds.length, 2)
  assert.equal(after.rounds[1].id, old.id)
  assert.equal(after.rounds[1].items.length, 1)
})

test('重刷历史场次恢复完整同组，兼容没有 uids 的旧轮次', () => {
  let b = newRun(example(), [3, 1, 2], '完整组')
  const partial = { ...b, ...record(b, 1, attempt(true), 500, 10, b.entries[1].uid, b.run.id) }
  assert.deepEqual(partial.rounds[0].uids, [b.entries[3].uid, b.entries[1].uid, b.entries[2].uid])
  assert.deepEqual(roundQuestionIds(partial, partial.rounds[0]), [3, 1, 2])
  assert.deepEqual(newRun(partial, roundQuestionIds(partial, partial.rounds[0]), '重刷').run.ids, [3, 1, 2])

  const legacy = example()
  legacy.entries = { 0: { uid: 'old-0' }, 2: { uid: 'old-2' } }
  const round = {
    id: 'legacy',
    label: '旧场次',
    section: 'all',
    at: 1,
    total: 2,
    items: [
      { uid: 'old-2', stem: 'q2', attempt: attempt(true), at: 1, ms: 1 },
      { uid: 'old-0', stem: 'q0', attempt: attempt(true), at: 2, ms: 1 },
    ],
  }
  assert.deepEqual(roundQuestionIds(legacy, round), [2, 0])
  assert.deepEqual(newRun(legacy, roundQuestionIds(legacy, round), '重刷').run.ids, [2, 0])
})

test('旧数据迁移修复失联游标并保留草稿、历史及完整备份恢复', () => {
  const old = example()
  old.id = 'old'
  old.entries = {
    0: { uid: 'u0', draft: ['甲'] },
    2: { uid: 'u2', result: attempt(true), history: [attempt(true)] },
  }
  old.run = { id: 'legacy-run', label: '', section: '', ids: [2, 0, 88], cursor: 88 }
  old.rounds = [
    {
      id: 'legacy-run',
      label: '旧场次',
      section: 'all',
      at: 5,
      total: 2,
      items: [{ uid: 'u2', stem: 'q2', attempt: attempt(true), at: 5, ms: 10 }],
    },
  ]
  const migrated = migrateData({ banks: [old], active: 'old' })
  const restored = parseBackupJson(exportBackupJson(migrated)).banks[0]
  assert.deepEqual(restored.run.ids, [2, 0])
  assert.equal(restored.run.cursor, 0)
  assert.equal(restored.run.label, '未完成练习')
  assert.equal(restored.run.section, 'all')
  assert.deepEqual(restored.entries[0].draft, ['甲'])
  assert.equal(restored.entries[2].history.length, 1)
  assert.equal(restored.rounds[0].items.length, 1)

  const upgraded = {
    ...restored,
    ...record(restored, 0, attempt(true), 100, 8, restored.entries[0].uid, restored.run.id),
  }
  assert.deepEqual(upgraded.rounds[0].uids, [restored.entries[2].uid, restored.entries[0].uid])

  const replayed = newRun(restored, runQuestionIds(restored, restored.run), '重刷')
  const round = {
    ...replayed,
    ...record(replayed, 0, attempt(true), 100, 8, replayed.entries[0].uid, replayed.run.id),
  }
  const roundRestored = parseBackupJson(exportBackupJson(migrateData({ banks: [round], active: round.id })))
    .banks[0]
  assert.deepEqual(roundRestored.rounds[0].uids, [restored.entries[2].uid, restored.entries[0].uid])
})

test('场次分页在筛选变化时复位、列表缩短时夹取，第二页操作仍命中对应场次', () => {
  const ordered = Array.from({ length: 45 }, (_, rank) => ({ id: 'round-' + rank }))
  const page1 = pageWindow(ordered.length, { key: 'rounds:全部', page: 0 }, 'rounds:全部', 20, 0)
  const page2 = pageWindow(ordered.length, { key: 'rounds:全部', page: 1 }, 'rounds:全部', 20, 0)
  assert.equal(page1.start, 0)
  assert.equal(page2.start, 20)
  assert.deepEqual(ordered.slice(page2.start, page2.start + 20)[3], { id: 'round-23' })
  assert.equal(pageWindow(ordered.length, { key: 'rounds:全部', page: 1 }, 'rounds:本周', 20, 0).page, 0)
  assert.equal(pageWindow(ordered.length, { key: 'rounds:全部', page: 2 }, 'rounds:全部', 20, 0).page, 2)
  const clamped = pageWindow(21, { key: 'rounds:全部', page: 2 }, 'rounds:全部', 20, 0)
  assert.equal(clamped.page, 1)
  assert.equal(clamped.start, 20)

  const template = example().questions[0]
  const questions = Array.from({ length: 45 }, (_, i) => ({ ...template, stem: 'Q' + i }))
  const entries = Object.fromEntries(questions.map((_, i) => [i, { uid: 'uid-' + i }]))
  const rounds = Array.from({ length: 45 }, (_, rank) => ({
    id: 'round-' + rank,
    label: '场次 ' + rank,
    section: 'all',
    at: 45 - rank,
    total: 2,
    uids: ['uid-' + rank, 'uid-' + (rank + 1)],
    items: [],
  }))
  const historyBank = bank('history', { questions, entries, rounds })
  const target = ordered.slice(page2.start, page2.start + 20)[3]
  const targetRound = historyBank.rounds.find((round) => round.id === target.id)
  assert.deepEqual(roundQuestionIds(historyBank, targetRound), [23, 24])
})
