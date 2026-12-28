import { damagedText } from '../../shared/formula.ts'
import { docChars } from '../../features/import/documents.ts'
import type { SourceDoc } from '../../type/import.ts'
import { Trash2 } from 'lucide-react'
import { MarkdownText } from '../common/MarkdownText.tsx'

interface ImportDocListProps {
  validDocs: SourceDoc[]
  failedDocs: SourceDoc[]
  skip: ReadonlySet<string>
  onClearFailed: () => void
  onClearAll: () => void
  onRemoveDoc: (path: string) => void
  onTogglePage: (docPath: string, pageId: string, checked: boolean) => void
}

export function ImportDocList({
  validDocs,
  failedDocs,
  skip,
  onClearFailed,
  onClearAll,
  onRemoveDoc,
  onTogglePage,
}: ImportDocListProps) {
  if (failedDocs.length === 0 && validDocs.length === 0) return null

  return (
    <>
      {failedDocs.length > 0 && (
        <div className="soft-note stack">
          <div className="between">
            <span>
              以下 {failedDocs.length} 份文件未读取到文字：
              <b>{failedDocs.map((d) => d.path.split('/').pop()).join('、')}</b>
            </span>
            <button type="button" className="link" onClick={onClearFailed}>
              清除
            </button>
          </div>
          <details>
            <summary>查看原因</summary>
            <div className="stack">
              {failedDocs.map((doc) => (
                <small key={doc.path}>
                  {doc.path}：{doc.error}
                </small>
              ))}
            </div>
          </details>
        </div>
      )}

      {validDocs.length > 0 && (
        <div className="doc-list stack">
          <div className="between">
            <small>已导入资料（{validDocs.length}）</small>
            <button type="button" className="link" onClick={onClearAll}>
              清空文件
            </button>
          </div>
          {validDocs.map((doc) => {
            const warnings = doc.pages.filter((p) => damagedText(p.text) || /[\ue000-\uf8ff]/.test(p.text))
            const blank = doc.pages.filter((p) => !p.text).length
            const selectedInDoc = doc.pages.filter((p) => p.text && !skip.has(`${doc.path}::${p.id}`)).length
            return (
              <div key={doc.path} className="doc-item">
                <div className="between">
                  <div className="doc-meta">
                    <strong>{doc.path}</strong>
                    <small>
                      已选 {selectedInDoc} / {doc.pages.length} 页 · {docChars(doc).toLocaleString()} 字
                    </small>
                    {warnings.length > 0 && (
                      <small className="bad">
                        {warnings
                          .slice(0, 3)
                          .map((p) => p.label)
                          .join('、')}
                        {warnings.length > 3 ? ' 等' : ''}有未识别的公式或特殊字符，请核对原文。
                      </small>
                    )}
                    {blank > 0 && <small>{blank} 页未提取到文字。若为扫描页，请转成图片后识别。</small>}
                  </div>
                  <button
                    type="button"
                    className="icon"
                    aria-label={'移除 ' + doc.path}
                    onClick={() => onRemoveDoc(doc.path)}
                  >
                    <Trash2 />
                  </button>
                </div>
                {doc.pages.length > 0 && (
                  <details>
                    <summary>
                      核对并选择范围（{selectedInDoc} / {doc.pages.length} 页）
                    </summary>
                    <div className="stack">
                      {doc.pages.map((p) => (
                        <label key={p.id} className="row excerpt">
                          <input
                            type="checkbox"
                            disabled={!p.text}
                            checked={!!p.text && !skip.has(`${doc.path}::${p.id}`)}
                            onChange={(e) => onTogglePage(doc.path, p.id, e.target.checked)}
                          />
                          <span>
                            <b>{p.label}</b>　<MarkdownText text={p.text || '未识别到文字'} copy={false} />
                          </span>
                        </label>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
