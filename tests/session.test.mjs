import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SESSION_CONFIG, filterPool, pickSessionIds } from '../src/features/practice/session.ts'
import { example } from '../src/features/banks/example.ts'

test('filterPool respects skip_correct, unseen, wrong_only, and all repeat modes', () => {
  const bank = example()
  // Mark Q0 as correct, Q1 as wrong, Q2 as never attempted
  bank.entries[0] = { result: { values: ['B'], correct: true }, history: [{ values: ['B'], correct: true }] }
  bank.entries[1] = {
    result: { values: ['A'], correct: false },
    wrong: true,
    history: [{ values: ['A'], correct: false }],
  }

  const skipCorrect = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'skip_correct' })
  assert.ok(!skipCorrect.includes(0))
  assert.ok(skipCorrect.includes(1) && skipCorrect.includes(2))

  const unseen = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'unseen' })
  assert.ok(!unseen.includes(0) && !unseen.includes(1) && unseen.includes(2))

  const wrongOnly = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'wrong_only' })
  assert.deepEqual(wrongOnly, [1])

  const all = filterPool(bank, { ...DEFAULT_SESSION_CONFIG, repeat: 'all' })
  assert.equal(all.length, bank.questions.length)
})

test('pickSessionIds limits batch size and balances across chapters', () => {
  const bank = example()
  const ordered = pickSessionIds(bank, {
    ...DEFAULT_SESSION_CONFIG,
    repeat: 'all',
    order: 'ordered',
    count: 5,
  })
  assert.deepEqual(ordered, [0, 1, 2, 3, 4])

  const balanced = pickSessionIds(
    bank,
    { ...DEFAULT_SESSION_CONFIG, repeat: 'all', order: 'balanced', count: 6 },
    () => 0.42,
  )
  assert.equal(balanced.length, 6)
  assert.equal(new Set(balanced).size, 6)
  const sections = new Set(balanced.map((i) => bank.questions[i].section))
  assert.equal(sections.size, 3)
})

test('39 题，已做 37，剩两题，先新题再补错，不从其他章节补齐', () => {
  const bank = example()
  bank.questions = Array.from({length:450}, (_,i)=>({...bank.questions[0],section:i<39?'第一章':'第二章'}))
  for(let i=0;i<37;i++){
    const result = {correct:i>=3,values:['A']}
    bank.entries[i]={result,history:[result],wrong:i<3}
  }
  for(const [repeat,count] of [['unseen',2],['skip_correct',5],['wrong_only',3],['all',20]]){
    const ids=pickSessionIds(bank,{...DEFAULT_SESSION_CONFIG,section:'第一章',repeat,order:'ordered'})
    assert.equal(ids.length,count)
    assert.equal(new Set(ids).size,count)
    assert.ok(ids.every(i=>i<39))
    if(repeat==='skip_correct')assert.deepEqual(ids,[37,38,0,1,2])
  }
})

import {newRun,progress,record,summary} from '../src/features/practice/progress.ts'
test('a new round clears drafts, keeps history and notes, and counts repeats only as volume',()=>{
  const bank=example()
  const wrong={correct:false,values:['A']}
  bank.entries[0]={result:wrong,draft:['A'],wrong:true,saved:true}
  const b=newRun(bank,[0,0],'测试')
  assert.equal(b.entries[0].result,undefined)
  assert.equal(b.entries[0].saved,true)
  assert.deepEqual(b.entries[0].draft,[])
  assert.equal(progress(b).done,1)
  assert.equal(progress(b).rate,'0%')
  Object.assign(b,record(b,0,{correct:true,values:['B']},1400,10,'q',b.run.id))
  assert.equal(progress(b).rate,'100%')
  assert.equal(b.entries[0].history.length,2)
  assert.equal(b.rounds[0].ended,10)
  assert.equal(summary(b.rounds[0].items).ms,1400)
  assert.throws(()=>newRun(b,[],'空'))
})
test('pending grades count as answered, not wrong or graded', async()=>{
  const {summary,progress}=await import('../src/features/practice/progress.ts')
  const b=newRun(example(),[0],'无答案')
  Object.assign(b,record(b,0,{correct:null,values:['A']},500,10,'pending',b.run.id))
  assert.equal(b.entries[0].wrong,false)
  assert.equal(progress(b).done,1)
  assert.equal(progress(b).rate,'—')
  const result=summary(b.rounds[0].items)
  assert.equal(result.wrong,0)
  assert.equal(result.pending,1)
  assert.equal(result.rate,'—')
})
test('continuing a chapter preserves size and filters and excludes prior batches',async()=>{
  const {nextChapterBatch,DEFAULT_SESSION_CONFIG}=await import('../src/features/practice/session.ts')
  const b=example()
  const section='test chapter'
  b.questions=b.questions.slice(0,4).map(q=>({...q,section,type:'single_choice'}))
  b.entries={0:{uid:'old',result:{correct:true,values:['A']}},1:{uid:'first',result:{correct:false,values:['B']}}}
  const r={id:'round',label:'test',section,ended:5,at:1,total:1,batchUsed:['old'],config:{...DEFAULT_SESSION_CONFIG,section,order:'ordered',repeat:'all',count:1,type:'single_choice'},items:[{uid:'first',stem:'x',attempt:{correct:false,values:['B']},at:1,ms:1}]}
  const next=nextChapterBatch(b,r)
  assert.deepEqual(next.ids,[2])
  assert.deepEqual(next.used,['old','first'])
  assert.equal(next.config.count,1)
})
