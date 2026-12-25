import { useState } from 'react'
import { ArrowLeft, Wallet, ChevronDown } from 'lucide-react'
import type { AiConfig, Bank } from '../../core/quiz.ts'
import type { BackgroundTask } from '../import/tasks.ts'
import { accountOf, charge, money, summarize, type Usage, type Rate } from './usage.ts'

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

export function UsageView({
  rows,
  banks,
  tasks,
  initial,
  close,
}: {
  rows: Usage[]
  banks: Bank[]
  tasks: BackgroundTask[]
  initial: string
  close: () => void
}) {
  const [filter, setFilter] = useState(initial)
  const [limit, setLimit] = useState(40)
  const groups = new Map<string, string>()
  for (const b of banks) groups.set(accountOf(b), b.name)
  for (const task of tasks) groups.set(task.id, task.name + '（未保存）')
  for (const r of rows)
    if (r.bankId && !groups.has(r.bankId)) groups.set(r.bankId, '已删除或未保存 · ' + r.bankId.slice(0, 6))
  const entries = filter ? rows.filter((r) => (r.bankId || 'global') === filter) : rows
  const sums = summarize(entries)
  const latest = entries[0]
  return (
    <section className="page-view usage-view">
      <header className="page-head row">
        <button className="outline" onClick={close}>
          <ArrowLeft />
          返回
        </button>
        <div>
          <h1 data-pose="write">AI 消费明细</h1>
          <p className="muted">仅统计此设备从本版开始的请求。最终金额以服务商账单为准。</p>
        </div>
      </header>
      <section className="card stack">
        <div className="usage-figures">
          <div>
            <small>本机累计消费</small>
            <strong>{money(rows)}</strong>
            <small>共 {rows.length} 次请求</small>
          </div>
          <div>
            <small>{filter ? '所选范围消费' : '累计用量'}</small>
            <strong>{filter ? money(entries) : sums.tokens.toLocaleString() + ' tokens'}</strong>
            <small>
              {filter ? `${sums.tokens.toLocaleString()} tokens · ${entries.length} 次请求` : '含输入和输出'}
            </small>
          </div>
          <div>
            <small>最近一次请求</small>
            <strong>{latest ? charge(latest) : '暂无请求'}</strong>
            <small>{latest ? latest.purpose + ' · ' + latest.status : '离线练习无需调用 AI'}</small>
          </div>
        </div>
        <label className="field">
          按题库查看
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value)
              setLimit(40)
            }}
          >
            <option value="">全部请求</option>
            {[...groups].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
            <option value="global">未关联题库（含模型校验）</option>
          </select>
        </label>
        {(sums.pending > 0 || sums.unknown > 0) && (
          <small>
            {sums.pending} 次进行中，{sums.unknown} 次费用未知。这些金额暂未计入合计。
          </small>
        )}
        <details>
          <summary>费用如何计算？</summary>
          <p>
            优先使用接口返回且币种明确的费用。否则根据返回的用量和请求开始时的单价估算。¥ 为人民币，$
            为美元，分开累计。缺少用量或适用价格时显示费用未知。校验模型只查询列表。
          </p>
          <p>
            DeepSeek 官方 Flash 和 V4 Pro 按 2026 年 12 月 23 日的价格估算。北京时间周一至周五 9–12 时、14–18
            时按高峰价，其余按空闲价。内置 2026 和 2027 年假期，之后按星期估算。缺少缓存信息时按未命中估算。
          </p>
          <p>
            重试和分批处理逐次记录。删除题库会保留匿名费用明细，不保存题目内容、对话或密钥。其他渠道可在设置里填写人民币单价。
          </p>
        </details>
      </section>
      <section className="card history">
        <h2>请求记录 · {entries.length}</h2>
        {!latest && <p className="muted">这里会显示出题、追问、判题和其他 AI 请求的用量。</p>}
        {entries.slice(0, limit).map((r) => (
          <details key={r.id}>
            <summary>
              <span>
                <b>
                  {r.purpose}
                  {r.question !== undefined && ' · 第 ' + (r.question + 1) + ' 题'}
                </b>
                <small>
                  {r.bankId ? groups.get(r.bankId) : '未关联题库'} ·{' '}
                  {new Date(r.started).toLocaleString('zh-CN', { hour12: false })}
                </small>
              </span>
              <span>
                <b>{charge(r)}</b>
                <small>
                  {r.status}
                  {r.method && r.method !== '仅校验' && ' · ' + r.method}
                </small>
              </span>
              <ChevronDown size={16} />
            </summary>
            {r.purpose === '校验模型' ? (
              <p>只查询模型列表，不发送题目或课件。</p>
            ) : (
              <p>
                {r.model} · 输入 {r.input ?? '未知'} · 其中缓存命中 {r.cached ?? '未知'} · 输出{' '}
                {r.output ?? '未知'} · 共 {r.total ?? '未知'} tokens
              </p>
            )}
          </details>
        ))}
        {entries.length > limit && (
          <button className="outline" onClick={() => setLimit(limit + 40)}>
            继续查看
          </button>
        )}
      </section>
    </section>
  )
}

export function RateSettings({ rate, update }: { rate?: Rate; update: (patch: Partial<AiConfig>) => void }) {
  const [input, setInput] = useState(rate?.input.toString() ?? '')
  const [output, setOutput] = useState(rate?.output.toString() ?? '')
  const [cached, setCached] = useState(rate?.cached?.toString() ?? '')
  const valid =
    [input, output].every((v) => v.trim() !== '') &&
    [input, output, cached].every((v) => Number.isFinite(Number(v)) && Number(v) >= 0)
  return (
    <details>
      <summary>
        <Wallet size={16} /> 自定义计费单价{rate ? '（使用中）' : '（可选）'}
      </summary>
      <div className="stack">
        <small>
          Token 是 AI 计量文字的单位。按服务商公布的每百万 token 人民币价格填写，使用默认 DeepSeek 模型可留空。
          自定义单价只影响之后的费用估算，不改变实际扣费。切换接口或模型时会清除。
        </small>
        <div className="ai-param-grid">
          <label className="field">
            输入单价
            <input
              type="number"
              min="0"
              step="any"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <small>AI 阅读资料、提问和指令的价格。</small>
          </label>
          <label className="field">
            输出单价
            <input
              type="number"
              min="0"
              step="any"
              value={output}
              onChange={(e) => setOutput(e.target.value)}
            />
            <small>AI 生成题目和回答的价格。</small>
          </label>
          <label className="field">
            缓存命中单价
            <input
              type="number"
              min="0"
              step="any"
              value={cached}
              onChange={(e) => setCached(e.target.value)}
            />
            <small>服务商复用已有输入时的价格。留空按输入单价计算。</small>
          </label>
        </div>
        <div className="row manage-head-actions">
          <button
            type="button"
            className="outline"
            disabled={!valid}
            onClick={() =>
              update({
                rate: {
                  input: Number(input),
                  output: Number(output),
                  cached: cached === '' ? undefined : Number(cached),
                },
              })
            }
          >
            应用单价
          </button>
          {rate && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setInput('')
                setOutput('')
                setCached('')
                update({ rate: undefined })
              }}
            >
              清除单价
            </button>
          )}
        </div>
      </div>
    </details>
  )
}
