import type { useImportFiles } from '../../hooks/useImportFiles.ts'
import type { Page } from '../../type/quiz.ts'
import { androidFolder, dropped, accept, fromFiles } from '../../features/import/picker.ts'
import { docChars } from '../../features/import/documents.ts'
import { FileUp, FolderOpen, Sparkles, Trash2 } from 'lucide-react'

export function ImportTemplates({
  files,
  templatePages,
  templateOnly,
  templateText,
  setTemplateText,
}: {
  files: ReturnType<typeof useImportFiles>
  templatePages: Page[]
  templateOnly: boolean
  templateText: string
  setTemplateText: (text: string) => void
}) {
  const { reading, templates, ingest, pickFolder, removeDoc } = files
  const templateChars = templatePages.reduce((s, p) => s + p.text.length, 0)
  return (
    <section className="card stack template-card">
      <div className="between">
        <h3>
          <Sparkles />
          出题风格模板（1～多份）
        </h3>
        <span className="muted">
          {templates.filter((t) => !t.error).length} 个文件 · {templatePages.length} 段 ·{' '}
          {templateChars.toLocaleString()} 字
        </span>
      </div>
      <p className="muted">
        上传 1 份到多份往年试卷、样题或练习作为风格参考。AI
        会分析其题型比例、口吻、难度与评分要求并生成同类新题，不会照搬模板原题。
        {templateOnly
          ? ' 当前未提供独立学习资料，将直接依据模板中的知识范围仿写新题。'
          : ' 知识点与答案严格依据上方学习资料。'}
      </p>

      <div
        className="upload compact"
        data-pose={templates.length ? 'cheer' : 'read'}
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          e.preventDefault()
          if (!reading) await ingest(await dropped(e.dataTransfer), 'template')
        }}
      >
        <FileUp />
        <span>拖拽或选择 1～多份模板文件</span>
        <div className="row upload-btns">
          <label className="outline picker-btn">
            添加模板文件
            <input
              aria-label="选择模板文件"
              type="file"
              multiple
              accept={accept}
              onChange={(e) => {
                if (e.target.files?.length) ingest(fromFiles(e.target.files), 'template')
                e.target.value = ''
              }}
            />
          </label>
          {androidFolder && (
            <button
              data-pose="books"
              type="button"
              className="outline"
              onClick={() => pickFolder('template')}
            >
              <FolderOpen size={17} />
              模板文件夹
            </button>
          )}
        </div>
      </div>

      {templates.length > 0 && (
        <div className="doc-list stack">
          {templates.map((doc) => (
            <div key={doc.path} className={doc.error ? 'doc-item bad-item' : 'doc-item'}>
              <div className="between">
                <div className="doc-meta">
                  <strong>{doc.path}</strong>
                  <small>
                    {doc.error ? doc.error : `${doc.pages.length} 页 · ${docChars(doc).toLocaleString()} 字`}
                  </small>
                </div>
                <button
                  type="button"
                  className="icon"
                  aria-label={'移除模板 ' + doc.path}
                  onClick={() => removeDoc(doc.path, 'template')}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <label className="field">
        或粘贴样题模板文字
        <textarea
          placeholder="粘贴几道例题或一份样卷，AI 会按相同风格出题…"
          value={templateText}
          onChange={(e) => setTemplateText(e.target.value)}
        />
      </label>
    </section>
  )
}
