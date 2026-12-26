import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { DEFAULT_TUTOR_TEMPLATES, type TutorTemplate } from '../../core/quiz.ts'
import { Panel } from '../../shared/Panel.tsx'

const phases = { before: '答题前', after: '答题后', all: '任何时候' }
type Props = {
  templates?: TutorTemplate[]
  onChange: (templates: TutorTemplate[] | undefined) => void
}

export function TutorTemplateSettings({ templates = DEFAULT_TUTOR_TEMPLATES, onChange }: Props) {
  const [draft, setDraft] = useState<TutorTemplate | null>(null)
  const [confirm, setConfirm] = useState<'delete' | 'restore' | null>(null)

  function close() {
    setDraft(null)
    setConfirm(null)
  }

  function save() {
    if (!draft?.label.trim() || !draft.prompt.trim()) return
    const template = { ...draft, label: draft.label.trim(), prompt: draft.prompt.trim() }
    onChange(
      draft.id
        ? templates.map((item) => (item.id === draft.id ? template : item))
        : [...templates, { ...template, id: crypto.randomUUID() }],
    )
    close()
  }

  return (
    <section className="card stack template-settings" aria-label="快捷 AI 问答模板">
      <div className="between">
        <h3>快捷 AI 问答模板</h3>
        <button className="link" type="button" onClick={() => setConfirm('restore')}>
          恢复默认
        </button>
      </div>
      <div className="template-list">
        {templates.map((item) => (
          <button
            type="button"
            key={item.id}
            className="template-tile"
            aria-label={item.label || '未命名模板'}
            aria-haspopup="dialog"
            onClick={() => setDraft(item)}
          >
            <span>{item.label || '未命名模板'}</span>
            <Pencil size={14} aria-hidden="true" />
            <small>{phases[item.phase]}</small>
          </button>
        ))}
        <button
          className="template-add"
          type="button"
          aria-label="添加快捷问答模板"
          title="添加快捷问答模板"
          aria-haspopup="dialog"
          onClick={() => setDraft({ id: '', label: '', prompt: '', phase: 'all' })}
        >
          <Plus size={21} aria-hidden="true" />
          {!templates.length && '添加模板'}
        </button>
      </div>

      {confirm ? (
        <Panel key={confirm} title={confirm === 'restore' ? '恢复默认模板' : '删除模板'} close={close}>
          <p>
            {confirm === 'restore'
              ? '恢复后，自定义模板和对默认模板的修改都会丢失。'
              : '确定删除「' + (draft?.label || '未命名模板') + '」吗？'}
          </p>
          <div className="template-actions">
            <button type="button" className="outline" onClick={() => setConfirm(null)}>
              取消
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                onChange(
                  confirm === 'restore' ? undefined : templates.filter((item) => item.id !== draft?.id),
                )
                close()
              }}
            >
              {confirm === 'restore' ? '确认恢复' : '确认删除'}
            </button>
          </div>
        </Panel>
      ) : (
        draft && (
          <Panel key="editor" title={draft.id ? '编辑问答模板' : '添加问答模板'} close={close}>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
            >
              <label className="field">
                按钮名称
                <input
                  value={draft.label}
                  maxLength={30}
                  required
                  placeholder="例如：举个例子"
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                />
              </label>
              <label className="field">
                提问内容
                <textarea
                  value={draft.prompt}
                  maxLength={1500}
                  required
                  rows={4}
                  placeholder="例如：用一个生活中的例子解释这道题的考点。"
                  onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
                />
              </label>
              <label className="field">
                显示时机
                <select
                  value={draft.phase}
                  onChange={(e) => setDraft({ ...draft, phase: e.target.value as TutorTemplate['phase'] })}
                >
                  {Object.entries(phases).map(([key, label]) => (
                    <option value={key} key={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="template-actions">
                {draft.id && (
                  <button type="button" className="link" onClick={() => setConfirm('delete')}>
                    删除模板
                  </button>
                )}
                <button type="button" className="outline" onClick={close}>
                  取消
                </button>
                <button
                  type="submit"
                  className="solid"
                  disabled={!draft.label.trim() || !draft.prompt.trim()}
                >
                  保存
                </button>
              </div>
            </form>
          </Panel>
        )
      )}
    </section>
  )
}
