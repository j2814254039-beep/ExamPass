import type { Rate } from '../../type/usage.ts'
import type { AiConfig } from '../../type/settings.ts'
import { useState } from 'react'
import { Wallet } from 'lucide-react'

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
