import type { useBankOrganization } from '../../hooks/useBankOrganization.ts'
import { Sparkles } from 'lucide-react'
import { CharacterLoader } from '../themes/Motion.tsx'

export function BankOrganization({
  organization,
  keyReady,
  onOpenSettings,
}: {
  organization: ReturnType<typeof useBankOrganization>
  keyReady: boolean
  onOpenSettings: () => void
}) {
  const { organizing, orgPrompt, setOrgPrompt, orgErr, orgBackup, orgMsg, runOrganize, undoOrganize } =
    organization
  return (
    <details className="card ai-org-card">
      <summary className="ai-org-summary">
        <span className="row">
          <Sparkles size={16} />
          <strong>AI 提示词整理分类</strong>
          <span className="badge derived">实验性 · 可能有 Bug</span>
        </span>
      </summary>
      <div className="stack" style={{ marginTop: 14 }}>
        <form
          className="row ai-org-form"
          onSubmit={(e) => {
            e.preventDefault()
            runOrganize()
          }}
        >
          <input
            aria-label="AI 整理题库提示词"
            placeholder="例如：合并零碎章节为 10 个标准章节、统一用「第1章…」命名…"
            maxLength={400}
            disabled={organizing}
            value={orgPrompt}
            onChange={(e) => setOrgPrompt(e.target.value)}
          />
          <button type="submit" className="solid" disabled={organizing}>
            {organizing ? <CharacterLoader size={16} /> : <Sparkles size={16} />}
            {organizing ? 'AI 整理中…' : '执行 AI 整理'}
          </button>
        </form>
        <div className="row tutor-chips">
          {[
            '合并零碎章节为 3～10 个标准大章，按 1、2、3 顺序命名',
            '统一章节命名为「第1章 xxx」中文格式',
            '修正明显归错章节的题目',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              className="outline"
              disabled={organizing}
              onClick={() => setOrgPrompt(preset)}
            >
              {preset}
            </button>
          ))}
        </div>
        {orgMsg && (
          <div className="info-banner between" role="status">
            <span>{orgMsg}</span>
            {orgBackup && (
              <button type="button" className="link" onClick={undoOrganize}>
                撤销本次整理
              </button>
            )}
          </div>
        )}
        {orgErr && (
          <div className="soft-note between" role="alert">
            <span>{orgErr}</span>
            {!keyReady && (
              <button type="button" className="link" onClick={onOpenSettings}>
                去设置密钥
              </button>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
