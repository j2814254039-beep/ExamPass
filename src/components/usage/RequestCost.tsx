import type { Usage } from '../../type/usage.ts'
import { charge, money, summarize } from '../../features/usage/usage.ts'

export function RequestCost({ row }: { row?: Usage }) {
  if (!row) return null
  return (
    <small className="request-cost" role="status">
      {row.purpose} · {charge(row)}
      {row.total !== undefined && ` · ${row.total.toLocaleString()} tokens`}
      {row.status === '失败' && ' · 请求失败'}
    </small>
  )
}

export function ReplyCost({row,label='本次回复'}:{row?:Usage;label?:string}){
  return <small className="request-cost reply-cost" aria-label={label+'消费'}>
    {label} · {row?charge(row):'费用未关联'}
    {row?row.total===undefined?' · Token 未返回':` · ${row.total.toLocaleString()} tokens`:''}
    {row?.status==='失败'?' · 请求失败':''}
  </small>
}

export function LinkedNoteCost({rows,ids}:{rows:Usage[];ids?:string[]}){
  if(!ids?.length)return null
  const matches=rows.filter(r=>ids.includes(r.id))
  if(!matches.length)return <ReplyCost label="资料生成"/>
  return <small className="request-cost reply-cost">资料生成 · {money(matches)} · {summarize(matches).tokens.toLocaleString()} tokens{matches.some(r=>r.purpose==='出题'||r.purpose==='复查出题')?'（批次共享，账本只计一次）':''}</small>
}
