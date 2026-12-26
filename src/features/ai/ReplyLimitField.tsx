import {
  defaultReplyLimit,
  limitLabel,
  materialReplyLimit,
  replyLimits,
  type ReplyLimit,
} from './replyLimit.ts'

export type ReplyLimitControl = {
  value?: ReplyLimit
  onChange: (limit: ReplyLimit) => void
}

export function ReplyLimitField({ value, onChange, inline }: ReplyLimitControl & { inline?: boolean }) {
  return (
    <label className="field">
      资料问答回复上限
      <select
        aria-label="资料问答回复上限"
        value={materialReplyLimit(value)}
        onChange={(e) =>
          onChange(e.target.value === 'auto' ? 'auto' : materialReplyLimit(Number(e.target.value)))
        }
      >
        {replyLimits.map((limit) => (
          <option value={limit} key={limit}>
            {limitLabel(limit)}
            {limit === defaultReplyLimit ? '（默认）' : ''}
          </option>
        ))}
        <option value="auto">{limitLabel('auto')}</option>
      </select>
      <small>
        {inline
          ? '自动保存，下次提问或续答时生效。'
          : '自动保存，适用于所有资料问答。回复越长，耗时和费用可能越高。实际长度受模型限制。'}
      </small>
    </label>
  )
}
