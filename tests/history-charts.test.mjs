import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyWindow } from '../src/features/practice/historyCharts.ts'

const item=(correct)=>({uid:'x',stem:'题目',attempt:{correct,values:['A']},at:0,ms:50})
test('history charts include calendar gaps, distinguish pending from zero percent, and page long history',()=>{
 const dates=new Map([['2026-12-01',[item(true)]],['2026-12-14',[item(false)]],['2026-12-24',[item(true),item(false),item(null)]],['2026-12-25',[item(null)]]])
 const start=new Date(2026,11,1),now=new Date(2026,11,25,12).getTime()
 const recent=dailyWindow(dates,'全部',start,0,now)
 assert.equal(recent.windows,2);assert.equal(recent.items.length,14)
 assert.equal(recent.items[0].date,'2026-12-12')
 assert.equal(recent.items.find(d=>d.date==='2026-12-14').rate,0)
 const day=recent.items.find(d=>d.date==='2026-12-24')
 assert.deepEqual([day.count,day.correct,day.wrong,day.pending,day.rate],[3,1,1,1,50])
 assert.equal(recent.items.at(-1).rate,null)
 assert.equal(recent.items.find(d=>d.date==='2026-12-13').count,0)
 assert.equal(recent.items.find(d=>d.date==='2026-12-13').rate,null)
 const older=dailyWindow(dates,'全部',start,1,now)
 assert.equal(older.items[0].date,'2026-12-01');assert.equal(older.items.at(-1).date,'2026-12-11')
 const today=dailyWindow(dates,'今日',new Date(2026,11,25),0,now)
 assert.equal(today.items.length,1);assert.equal(today.items[0].pending,1)
})
