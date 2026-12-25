import { summary, day, type ResponseRecord } from './progress.ts'

export const WINDOW_DAYS = 14
const DAY_MS = 86400000
function ordinal(value: string): number {
  const [y,m,d]=value.split('-').map(Number)
  return Date.UTC(y,m-1,d)/DAY_MS
}
function dateKey(n:number) {
  const date=new Date(n*DAY_MS)
  return date.toISOString().slice(0,10)
}
export type ChartDay = {
  date:string; count:number; correct:number; wrong:number; pending:number; rate:number|null; ms:number
}
export function dailyWindow(dates: Map<string,ResponseRecord[]>, period:string, start:Date, page:number, now=Date.now()) {
  const keys=[...dates.keys()].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
  const today=day(now)
  const first=ordinal(period==='全部'?(keys[0]||today):day(start.getTime()))
  const last=Math.max(first,ordinal(period==='全部'?(keys.at(-1)||today):today))
  const windows=Math.max(1,Math.ceil((last-first+1)/WINDOW_DAYS))
  const index=Math.max(0,Math.min(windows-1,page))
  const end=last-index*WINDOW_DAYS, begin=Math.max(first,end-WINDOW_DAYS+1)
  const items:ChartDay[]=[]
  for(let n=begin;n<=end;n++){
    const date=dateKey(n), s=summary(dates.get(date)||[])
    items.push({date,count:s.count,correct:s.correct,wrong:s.wrong,pending:s.pending,ms:s.ms,
      rate:s.count>s.pending?Math.round(100*s.correct/(s.count-s.pending)):null})
  }
  return {items,index,windows}
}
