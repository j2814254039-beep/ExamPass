import assert from 'node:assert/strict'
import test from 'node:test'
import { mapLayout, nodeId } from '../src/features/materials/mapLayout.ts'

const note = {
  section: '第一章',
  topics: [6, 0, 1, 4, 0, 3, 2, 5, 2].map((count, topic) => ({
    title: '考点' + topic,
    points: count ? Array.from({ length: count }, (_, point) => ({ title: '要点' + point })) : undefined,
  })),
}

test('chapter maps keep original passage indices across layouts and asymmetric expansion', () => {
  const before = structuredClone(note)
  for (const layout of ['mind', 'tree']) {
    for (const compact of [true, false]) {
      for (const expanded of [new Set(), new Set([2, 5]), new Set(note.topics.keys())]) {
        const { nodes, links, width, height } = mapLayout(note, expanded, layout, compact)
        const ids = new Set([nodeId()])
        note.topics.forEach((item, topic) => {
          ids.add(nodeId({ topic }))
          if (expanded.has(topic)) item.points?.forEach((_, point) => ids.add(nodeId({ topic, point })))
        })
        assert.equal(nodes.length, ids.size)
        assert.deepEqual(new Set(nodes.map((n) => n.id)), ids)
        assert.deepEqual(
          links.map((l) => l.id),
          nodes.slice(1).map((n) => n.id),
        )
        for (const [i, n] of nodes.entries()) {
          assert.ok(n.x >= n.width / 2 && n.x + n.width / 2 <= width)
          assert.ok(n.y >= n.height / 2 && n.y + n.height / 2 <= height)
          for (const other of nodes.slice(0, i)) {
            assert.ok(Math.abs(n.x - other.x) >= n.width || Math.abs(n.y - other.y) >= n.height)
          }
        }
      }
    }
  }
  assert.deepEqual(note, before)
})

test('empty and older notes without fine-grained points remain valid', () => {
  for (const topics of [[], [{ title: '旧笔记' }]]) {
    const { nodes, links } = mapLayout({ ...note, topics }, new Set([0]), 'mind', true)
    assert.equal(nodes.length, topics.length + 1)
    assert.equal(links.length, topics.length)
  }
})
