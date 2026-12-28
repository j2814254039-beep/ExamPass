import type { TutorTemplate } from '../../type/settings.ts'
import { DEFAULT_TUTOR_TEMPLATES } from '../../core/defaults.ts'
import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Panel } from '../common/Panel.tsx'

const tutorPhaseLabels: Record<TutorTemplate['phase'], string> = {
  before: '答题前',
  after: '答题后',
  all: '任何时候',
}

export function TutorTemplateSettings({
  templates,
  save,
}: {
  templates?: TutorTemplate[]
  save: (templates?: TutorTemplate[]) => void
}) {
  const items = templates ?? DEFAULT_TUTOR_TEMPLATES
  const [draft, setDraft] = useState<TutorTemplate | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const existing = draft ? items.some((t) => t.id === draft.id) : false
  function open(t?: TutorTemplate) {
    setConfirmDelete(false)
    setDraft(t ? { ...t } : { id: crypto.randomUUID(), label: '', prompt: '', phase: 'all' })
  }
  function close() {
    setDraft(null)
    setConfirmDelete(false)
  }
  function commit() {
    if (!draft || !draft.label.trim() || !draft.prompt.trim()) return
    const next = { ...draft, label: draft.label.trim(), prompt: draft.prompt.trim() }
    save(existing ? items.map((t) => (t.id === next.id ? next : t)) : [...items, next])
    close()
  }
  return (
    <section className="card stack tutor-template-settings">
      <div className="between tutor-template-heading">
        <h3>快捷 AI 问答模板</h3>
        <button type="button" className="link" onClick={() => setConfirmReset(true)}>
          恢复默认
        </button>
      </div>
      <small>点击模板即可编辑。新增、修改后会同步到题目问答区。</small>
      <div className="tutor-template-grid">
        {items.map((t) => (
          <button
            key={t.id}
            type="button"
            className="tutor-template-card"
            aria-label={`编辑模板 ${t.label || '未命名模板'}`}
            onClick={() => open(t)}
          >
            <span className="tutor-template-name">
              <strong>{t.label || '未命名模板'}</strong>
              <Pencil size={14} aria-hidden="true" />
            </span>
            <small>{tutorPhaseLabels[t.phase] ?? '任何时候'}</small>
          </button>
        ))}
        <button
          type="button"
          className="tutor-template-card tutor-template-add"
          aria-label="添加快捷问答模板"
          onClick={() => open()}
        >
          <Plus size={22} />
          <small>添加</small>
        </button>
      </div>
      {draft && (
        <Panel title={existing ? '编辑快捷问答模板' : '添加快捷问答模板'} close={close}>
          <form
            className="stack tutor-template-editor"
            onSubmit={(e) => {
              e.preventDefault()
              commit()
            }}
          >
            <label className="field">
              按钮名称
              <input
                autoFocus
                value={draft.label}
                maxLength={30}
                placeholder="例如：给我一个例子"
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              />
            </label>
            <label className="field">
              提问内容
              <textarea
                value={draft.prompt}
                maxLength={1500}
                rows={5}
                placeholder="填写发送给 AI 的提问内容"
                onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
              />
            </label>
            <label className="field">
              显示时机
              <select
                value={draft.phase}
                onChange={(e) => setDraft({ ...draft, phase: e.target.value as TutorTemplate['phase'] })}
              >
                {Object.entries(tutorPhaseLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="between tutor-template-actions">
              {existing && (
                <button type="button" className="link" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={16} />
                  删除模板
                </button>
              )}
              <div className="row">
                <button type="button" className="outline" onClick={close}>
                  取消
                </button>
                <button
                  type="submit"
                  className="solid"
                  disabled={!draft.label.trim() || !draft.prompt.trim()}
                >
                  保存模板
                </button>
              </div>
            </div>
            {confirmDelete && (
              <div className="soft-note stack">
                <p>确定删除「{draft.label || '未命名模板'}」？</p>
                <div className="row">
                  <button type="button" className="outline" onClick={() => setConfirmDelete(false)}>
                    取消删除
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      save(items.filter((t) => t.id !== draft.id))
                      close()
                    }}
                  >
                    确认删除
                  </button>
                </div>
              </div>
            )}
          </form>
        </Panel>
      )}
      {confirmReset && (
        <Panel title="恢复默认快捷模板" close={() => setConfirmReset(false)}>
          <p>恢复默认会替换全部自定义模板。确定继续吗？</p>
          <div className="row">
            <button type="button" className="outline" onClick={() => setConfirmReset(false)}>
              取消
            </button>
            <button
              type="button"
              className="solid"
              onClick={() => {
                save(undefined)
                setConfirmReset(false)
              }}
            >
              确认恢复
            </button>
          </div>
        </Panel>
      )}
    </section>
  )
}
