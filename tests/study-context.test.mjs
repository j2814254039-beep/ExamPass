import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareStudyContext } from '../src/features/ai/studyContext.ts'

function chapterContext() {
  const topics = Array.from({ length: 12 }, (_, index) => ({
    title: `第${index + 1}节 核心知识点${index + 1}`,
    content:
      `知识点${index + 1}标记。` +
      `这里解释第${index + 1}节的定义、原理和适用场景。`.repeat(55) +
      (index === 11 ? '末章重点：B树删除需要借位与合并。' : ''),
    points: [
      {
        title: `第${index + 1}节 细分要点`,
        content: `要点${index + 1}说明。`.repeat(45),
      },
    ],
  }))
  return JSON.stringify({
    section: '第五章 高级数据结构',
    summary: '本章概览：从树结构讲到动态维护。' + '全章总和。'.repeat(80),
    topics,
    trap: '易错提醒：删除节点后必须继续维护平衡。',
    code: 'rebalance(node)',
  })
}

test('keeps context under the budget unchanged and honors a smaller limit', () => {
  const short = '第 1 页\n栈遵循后进先出。'
  assert.equal(prepareStudyContext(short, '栈是什么？', 100), short)
  assert.equal(prepareStudyContext(short, '栈是什么？', short.length), short)
  const formattedJson = '{\n  "section": "栈",\n  "summary": "后进先出"\n}'
  assert.equal(prepareStudyContext(formattedJson, '栈是什么？', 500), formattedJson)

  const long = '栈遵循后进先出。'.repeat(10) + '队列遵循先进先出。'.repeat(10)
  const reduced = prepareStudyContext(long, '队列', 80)
  assert.ok(reduced.length <= 80)
  assert.match(reduced, /队列/)
})

test('large JSON chapter stays valid, keeps headings and samples the latter half for a generic question', () => {
  const input = chapterContext()
  assert.ok(input.length > 12000)
  const output = prepareStudyContext(input, '帮我整理这一章的重点')
  assert.ok(output.length <= 12000)

  const parsed = JSON.parse(output)
  assert.equal(parsed.section, '第五章 高级数据结构')
  assert.ok(parsed.summary.includes('本章概览'))
  assert.equal(parsed.topics.length, 12)
  assert.equal(parsed.topics[0].title, '第1节 核心知识点1')
  assert.equal(parsed.topics[11].title, '第12节 核心知识点12')
  assert.ok(parsed.topics.filter((topic) => topic.content).length >= 5)
  assert.match(parsed.topics[11].content, /末章重点：B树删除需要借位与合并/)
  assert.match(output, /易错提醒/)
})

test('question relevance reaches the end of a long chapter and a smaller limit still fits', () => {
  const topics = Array.from({ length: 14 }, (_, index) => ({
    title: `主题${index + 1}`,
    content: `普通内容${index + 1}。` + '背景说明，不涉及目标问题。'.repeat(100),
  }))
  topics[13].content += '虚拟内存页面置换采用最近最久未使用算法。'
  const input = JSON.stringify({ section: '操作系统 · 内存管理', summary: '内存管理章节', topics })

  const output = prepareStudyContext(input, '虚拟内存页面置换怎么选页？', 2500)
  assert.ok(output.length <= 2500)
  const parsed = JSON.parse(output)
  assert.equal(parsed.section, '操作系统 · 内存管理')
  assert.equal(parsed.topics.at(-1).title, '主题14')
  assert.match(output, /虚拟内存页面置换采用最近最久未使用算法/)
  assert.ok(parsed.topics.length >= 2)
})

test('plain-text source pages keep headings and can select a relevant tail passage', () => {
  const raw = [
    '第 8 页',
    '第二章 图算法',
    ...Array.from({ length: 90 }, (_, index) => `主体段落${index + 1}：图的遍历与最短路说明。`),
    '第三章 动态规划',
    ...Array.from({ length: 90 }, (_, index) => `后半章节段落${index + 1}：状态与转移方程说明。`),
    '末节重点：状态压缩需要把状态集合编码为整数。',
  ].join('\n')

  const output = prepareStudyContext(raw, '状态压缩怎么编码状态集合？', 1200)
  assert.ok(output.length <= 1200)
  assert.match(output, /第 8 页/)
  assert.match(output, /第三章 动态规划/)
  assert.match(output, /状态压缩需要把状态集合编码为整数/)
  assert.equal(output.trim().startsWith('{'), false)

  const generic = prepareStudyContext(raw, '这一章主要讲了什么？', 900)
  assert.ok(generic.length <= 900)
  assert.match(generic, /第 8 页/)
  assert.match(generic, /第三章 动态规划/)
  assert.match(generic, /状态压缩/)
})
