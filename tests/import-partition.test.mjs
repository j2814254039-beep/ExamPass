import test from 'node:test'
import assert from 'node:assert/strict'
import { prepare, combine, instruction, checkBatch } from '../src/features/import/batch.ts'

const plan = { mode: 'original', count: 10, templates: [], notes: '' }
const merge = (jobs) =>
  combine(jobs, new Map(jobs.map((j, i) => [i, { questions: [], review: [], notice: '' }])), plan).pages

test('single page 45 mixed-numbered questions with numeric code lines', () => {
  const qs = Array.from({ length: 45 }, (_, i) => {
    const n = i + 1
    const head = n % 2 ? `${n}. Question ${n} stem` : `${n}、第${n}题题干`
    return `${head}\n\`\`\`ts\nconst v${n} = ${n};\n100 + ${n}\n\`\`\`\nA. optA-${n}\nB. optB-${n}\nAnswer: A-${n}`
  })
  const pages = [{ file: 'exam.pdf', id: 'P1', label: 'Page 1', text: qs.join('\n\n') }]
  const jobs = prepare(pages, plan)
  assert.ok(jobs.length >= 3)
  const seen = new Set()
  for (const job of jobs) {
    const body = job.pages.map((p) => p.text).join('\n')
    const nums = [...body.matchAll(/^(?:(\d+)\. Question \1 stem|(\d+)、第\2题题干)$/gm)].map((m) =>
      Number(m[1] || m[2]),
    )
    assert.ok(nums.length > 0)
    assert.equal(new Set(nums).size, nums.length)
    for (const n of nums) {
      assert.ok(!seen.has(n))
      seen.add(n)
      assert.match(body, new RegExp(`optA-${n}[\\s\\S]*optB-${n}[\\s\\S]*Answer: A-${n}`))
    }
    assert.ok(instruction(job, 'original', 10, '').input.includes(String(nums[0])))
  }
  assert.equal(seen.size, 45)
  const restored = merge(jobs)
  assert.equal(restored.length, 1)
  assert.equal(new Set(restored.map((p) => p.id)).size, restored.length)
  assert.equal(restored[0].text, pages[0].text)
})

test('two files with same question numbers and trailing Answer Key page', () => {
  const makeFile = (file, tag, startId) => {
    const qText = Array.from(
      { length: 25 },
      (_, i) => `${i + 1}. [${tag}] Q${i + 1}\nA. ${tag}A${i + 1}\nB. ${tag}B${i + 1}`,
    ).join('\n\n')
    const keyText =
      'Answer Key\n' +
      Array.from({ length: 25 }, (_, i) => `${i + 1}. ${tag === 'F1' ? 'A' : 'B'}`).join('\n')
    return [
      { file, id: `P${startId}`, label: 'Questions', text: qText },
      { file, id: `P${startId + 1}`, label: 'Answer Key', text: keyText },
    ]
  }
  const pages = [...makeFile('a.pdf', 'F1', 1), ...makeFile('b.pdf', 'F2', 3)]
  const jobs = prepare(pages, plan)
  assert.ok(jobs.length >= 4)
  for (const job of jobs) {
    const files = new Set(job.pages.map((p) => p.file))
    assert.equal(files.size, 1)
    const [file] = files
    const tag = file === 'a.pdf' ? 'F1' : 'F2'
    const other = tag === 'F1' ? 'F2' : 'F1'
    const ans = tag === 'F1' ? 'A' : 'B'
    const input = instruction(job, 'original', 10, '').input
    assert.ok(!input.includes(`[${other}]`))
    const nums = [
      ...job.pages
        .map((p) => p.text)
        .join('\n')
        .matchAll(new RegExp(`^(\\d+)\\. \\[${tag}\\] Q\\1$`, 'gm')),
    ].map((m) => Number(m[1]))
    assert.ok(nums.length > 0)
    for (const n of nums) assert.match(input, new RegExp(`^${n}\\.\\s*${ans}$`, 'm'))
  }
  const restored = merge(jobs)
  assert.equal(new Set(restored.map((p) => p.id)).size, restored.length)
  assert.deepEqual(
    restored.map((p) => p.id),
    pages.map((p) => p.id),
  )
})

test('long unnumbered Chinese paragraphs split under 40k chars and restore', () => {
  const para = (i) =>
    `第${i}段：这是一段没有题号的中文长文内容，用于验证长文本在缺少明确题号时能够按段落合理分批，并且不会丢失任何原始文字信息。`.repeat(
      12,
    )
  const text = Array.from({ length: 120 }, (_, i) => para(i + 1)).join('\n\n')
  const pages = [{ file: 'essay.pdf', id: 'P1', label: 'Page 1', text }]
  const jobs = prepare(pages, plan)
  assert.ok(jobs.length >= 3)
  for (const job of jobs) {
    assert.ok(instruction(job, 'original', 10, '').input.length < 40000)
  }
  const restored = merge(jobs)
  assert.equal(restored.length, 1)
  assert.equal(new Set(restored.map((p) => p.id)).size, 1)
  assert.equal(restored[0].text, text)
})

test('matching a horizontal answer table keeps only this batch and preserves the exact original', () => {
  const nums = Array.from({ length: 26 }, (_, i) => i + 1)
  const text =
    nums.map((n) => n + '. 第' + n + '题\nA. 左\nB. 右').join('\n') +
    '\n题号\t' +
    nums.join('\t') +
    '\n答案\t' +
    nums.map((n) => (n % 2 ? 'A' : 'B')).join('\t')
  const pages = [{ id: 'P1', label: '卷子', text }]
  const jobs = prepare(pages, plan)
  assert.equal(jobs.length, 3)
  for (const job of jobs) {
    const keys = job.pages[0].text.split('参考答案\n')[1]
    assert.equal(keys, job.numbers.map((n) => n + '. ' + (Number(n) % 2 ? 'A' : 'B')).join('\n'))
  }
  assert.deepEqual(merge(jobs), pages)
})

test('reused numbers do not borrow a key from another chapter', () => {
  const text =
    Array.from(
      { length: 2 },
      (_, i) =>
        '第' +
        (i + 1) +
        '章\n' +
        Array.from({ length: 12 }, (_, j) => j + 1 + '. keep ' + i + ' ' + j + '\nA. yes\nB. no').join('\n'),
    ).join('\n') + '\n参考答案\n1. A 2. B'
  const jobs = prepare([{ id: 'P1', label: '卷子', text }], plan)
  assert.equal(jobs.length, 2)
  for (const job of jobs) {
    assert.match(job.warning, /重复/)
    assert.doesNotMatch(job.pages[0].text, /1\. A/)
  }
})

test('carry explicitly shared material across a full batch and join options on a new page', () => {
  const text =
    '阅读下面材料回答第1至13题\n共同材料的首句\n' +
    Array.from(
      { length: 12 },
      (_, i) => i + 1 + '. ' + ('第' + (i + 1) + '题很长。').repeat(10) + '\nA. 左\nB. 右',
    ).join('\n') +
    '\n13. 末题'
  const pages = [
    { id: 'P1', label: '第一页', text },
    { id: 'P2', label: '第二页', text: 'A. 先\nB. 后\n答案：B\n解析：末题解析' },
  ]
  const jobs = prepare(pages, plan)
  assert.equal(jobs.length, 2)
  assert.match(jobs[1].shared, /共同材料的首句/)
  assert.equal(jobs[1].pages[0].text, '13. 末题')
  assert.deepEqual(jobs[1].pages[1], pages[1])
})

test('answer subheading, second section with questions after keys and restarted numbers', () => {
  const text =
    Array.from({ length: 13 }, (_, i) => i + 1 + '. 第一组 ' + i + '\nA. 甲\nB. 乙').join('\n') +
    '\n参考答案\n一、选择题\n' +
    Array.from({ length: 13 }, (_, i) => i + 1 + '. A').join(' ') +
    '\n二、简答题\n1. 简述原理\n参考答案\n1. 原理说明'
  for (const suffix of ['', '\n三、简答\n2. 简述后续内容']) {
    const pages = [{ id: 'P1', label: '试卷', text: text + suffix }]
    const jobs = prepare(pages, plan)
    assert.equal(jobs.length, suffix ? 4 : 3)
    assert.match(jobs[0].pages[0].text, /参考答案\n1\. A\n2\. A/)
    assert.doesNotMatch(jobs[0].pages[0].text, /13\. A/)
    assert.match(jobs[1].pages[0].text, /13\. A/)
    assert.match(jobs[2].pages[0].text, /简述原理[\s\S]*原理说明/)
    if (suffix) assert.match(jobs[3].pages[0].text, /简述后续内容/)
    assert.deepEqual(merge(jobs), pages)
  }
})

test('shared background expires beyond a declared question range', () => {
  const text =
    '阅读下面材料回答第1至12题\n专用材料开头\n' +
    Array.from({ length: 13 }, (_, i) => i + 1 + '. 第' + i + '道\nA. 左\nB. 右').join('\n')
  const jobs = prepare([{ id: 'P1', label: '卷子', text }], plan)
  assert.equal(jobs[1].shared, undefined)
  assert.doesNotMatch(instruction(jobs[1], 'original', 10, '').input, /专用材料开头/)
})

test('300 keyed MCQs on one page retain order and answer page even when AI omits them', () => {
  const numbers = Array.from({ length: 300 }, (_, i) => i + 1)
  const pages = [
    {
      id: 'P1',
      label: 'questions',
      file: 'quiz',
      text: numbers.map((n) => n + '. Test ' + n + '?\nA. one\nB. two').join('\n'),
    },
    {
      id: 'P2',
      label: 'answers',
      file: 'quiz',
      text: '参考答案\n' + numbers.map((n) => n + '. ' + (n % 2 ? 'A' : 'B')).join(' '),
    },
  ]
  const jobs = prepare(pages, plan)
  const raw = { questions: [], notice: '', review: [] }
  const results = new Map(jobs.map((job, i) => [i, checkBatch(raw, job, 'original', 10)]))
  const combined = combine(jobs, results, plan)
  assert.equal(combined.questions.length, 300)
  assert.equal(combined.review.length, 0)
  assert.deepEqual(combined.pages, pages)
  for (const [i, q] of combined.questions.entries()) {
    assert.equal(q.answer.values[0], i % 2 ? 'B' : 'A')
    assert.ok(q.answer.refs.includes('P2'))
  }
})
