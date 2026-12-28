import test from 'node:test'
import assert from 'node:assert/strict'
import { splitReadingPages } from '../src/features/reading/readingPages.ts'
import { chapterNote } from '../src/features/import/batch.ts'

test('long reading is split without losing characters or breaking fenced code', () => {
  const paragraph = '这是一个完整句子。'.repeat(20)+'\n\n'
  const block = '```js\n'+'console.log("hello");\n'.repeat(30)+'```\n'
  const text = paragraph.repeat(3)+block+paragraph.repeat(3)
  const ranges = splitReadingPages(text, 220)
  assert.ok(ranges.length > 3)
  assert.equal(ranges.map(p=>text.slice(p.start,p.end)).join(''),text)
  const start=text.indexOf(block), end=start+block.length-1
  assert.ok(ranges.some(p=>p.start<=start&&p.end>=end))
  assert.ok(ranges.every((p,i)=>!i||p.start===ranges[i-1].end))
})

test('chapter notes retain structured points and allow only verified source links', () => {
  const n = chapterNote({summary:'总结',topics:[{title:'考点',content:'解释',refs:['P1','fake'],points:[
    {title:'原理',content:'原理说明',refs:['P2','fake']},
    {title:'空值',content:''},
  ]}]}, '第一章', ['P1','P2'])
  assert.deepEqual(n.topics[0].refs,['P1'])
  assert.equal(n.topics[0].points.length, 1)
  assert.deepEqual(n.topics[0].points[0].refs,['P2'])
  assert.equal(chapterNote({topics:[{title:'旧知识点',content:'旧解释'}]},'旧章',[]).topics[0].points,undefined)
})

import { generateChapterNotes } from '../src/api/chapters.ts'
import { saveKey, setAiConfig } from '../src/api/config.ts'
import { example } from '../src/features/banks/example.ts'
import { onUsage } from '../src/features/usage/usage.ts'
test('chapter generation requests detailed nested notes once per chapter and samples beyond the first pages', async t => {
  setAiConfig()
  await saveKey('test-key')
  t.after(() => saveKey(''))
  const source = example().questions[0]
  const pages = Array.from({length: 32}, (_,i) => ({id:'PX'+i,label:'第'+i+'页',file:'第一章.txt',text:'材料'+i+'。'.repeat(1000)}))
  const q = {...source,section:'第一章',source:{...source.source,refs:pages.map(p=>p.id)}}
  const calls = [], costs=[]
  const unsub=onUsage(item=>costs.push(item));t.after(unsub)
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    calls.push(JSON.parse(init.body))
    return Response.json({choices:[{message:{content:JSON.stringify({summary:'完整重点',topics:[{
      title:'知识点',content:'概述',refs:['PX31','bad'],points:[{title:'步骤',content:'细致说明',refs:['PX31','bad']}]
    }]})}}]})
  })
  const notes = await generateChapterNotes([q],pages,'模拟题库')
  assert.equal(calls.length,1)
  const payload = calls[0].messages
  assert.match(payload[0].content,/细分知识点/)
  assert.match(payload[0].content,/实际用途、适用场景/)
  assert.match(payload[0].content,/补充示例/)
  assert.match(payload[0].content,/Markdown/)
  assert.match(payload[0].content,/keywords/)
  assert.match(payload[1].content,/PX31/)
  assert.equal(notes[0].topics[0].points[0].content,'细致说明')
  assert.deepEqual(notes[0].usageIds,[costs.at(-1).id])
  assert.equal(costs.at(-1).status,'已返回')
  assert.deepEqual(notes[0].topics[0].points[0].refs,['PX31'])
})
