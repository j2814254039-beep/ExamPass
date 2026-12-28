import type { useImportFiles } from '../../hooks/useImportFiles.ts'
import type { Page } from '../../type/quiz.ts'
import { androidFolder, dropped, accept, fromFiles } from '../../features/import/picker.ts'
import { compareNatural } from '../../core/sections.ts'
import { FileText, FileUp, FolderOpen } from 'lucide-react'
import { ImportDocList } from './ImportDocList.tsx'

export function ImportSourceFiles({
  files,
  contentPages,
  pasted,
  setPasted,
}: {
  files: ReturnType<typeof useImportFiles>
  contentPages: Page[]
  pasted: string
  setPasted: (text: string) => void
}) {
  const {
    reading,
    docs,
    skip,
    enableImageOcr,
    setEnableImageOcr,
    ingest,
    pickFolder,
    removeDoc,
    togglePage,
    setDocs,
    setSkip,
  } = files
  const contentChars = contentPages.reduce((s, p) => s + p.text.length, 0)
  const validDocs = docs.filter((d) => !d.error).sort((a, b) => compareNatural(a.path, b.path))
  const failedDocs = docs.filter((d) => !!d.error).sort((a, b) => compareNatural(a.path, b.path))
  return (
    <section className="card stack">
      <div className="between">
        <h3>
          <FileText />
          学习资料
        </h3>
        <span className="muted">
          {validDocs.length} 个文件 · {contentPages.length} 页 · {contentChars.toLocaleString()} 字
        </span>
      </div>

      <div
        className="upload"
        data-pose={validDocs.length ? 'cheer' : 'books'}
        onDragOver={(e) => e.preventDefault()}
        onDrop={async (e) => {
          e.preventDefault()
          if (!reading) await ingest(await dropped(e.dataTransfer), 'content')
        }}
      >
        <FileUp />
        <strong>拖拽文件或整个文件夹到这里</strong>
        <small>
          PPT、PPTX、文字版 PDF、DOCX、TXT、MD 每份最多 40 MB。开启图片识别后可添加 PNG、JPG、WebP、BMP，每张最多
          15 MB。
        </small>
        <div className="row upload-btns">
          <label className="solid picker-btn">
            选择文件
            <input
              aria-label="选择文件"
              type="file"
              multiple
              accept={accept}
              onChange={(e) => {
                if (e.target.files?.length) ingest(fromFiles(e.target.files), 'content')
                e.target.value = ''
              }}
            />
          </label>
          {androidFolder ? (
            <button data-pose="books" type="button" className="outline" onClick={() => pickFolder('content')}>
              <FolderOpen size={17} />
              选择文件夹
            </button>
          ) : (
            <label data-pose="books" className="outline picker-btn">
              <FolderOpen size={17} />
              选择文件夹
              <input
                aria-label="选择文件夹"
                type="file"
                multiple
                {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                onChange={(e) => {
                  if (e.target.files?.length) ingest(fromFiles(e.target.files), 'content')
                  e.target.value = ''
                }}
              />
            </label>
          )}
        </div>
      </div>

      <div className="soft-note stack">
        <label className="row check-row">
          <input
            type="checkbox"
            checked={enableImageOcr}
            onChange={(e) => setEnableImageOcr(e.target.checked)}
          />
          启用图片 AI 识别转文本（可选）
        </label>
        <small className="muted">
          {enableImageOcr
            ? '选入的每张图片都会发给当前 AI 服务识别并按量计费。请确认模型支持识图。'
            : '默认跳过图片，不会产生识图费用。'}
        </small>
        <small className="muted">
          文档只提取文字。课件里的插图和扫描页请先另存为图片，再与文档一起导入。
        </small>
      </div>

      <ImportDocList
        validDocs={validDocs}
        failedDocs={failedDocs}
        skip={skip}
        onClearFailed={() => setDocs((prev) => prev.filter((d) => !d.error))}
        onClearAll={() => {
          setDocs([])
          setSkip(new Set())
        }}
        onRemoveDoc={(path) => removeDoc(path, 'content')}
        onTogglePage={togglePage}
      />

      <label className="field">
        或粘贴课件、笔记与原题文字
        <textarea
          placeholder="可直接粘贴文字，也可以和上方已选文件一起使用…"
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
      </label>
    </section>
  )
}
