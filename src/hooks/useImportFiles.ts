import type { SourceDoc, ImportReadResult, Picked } from '../type/import.ts'
import { useAiSessionValue, useAiRequest } from './useAiRequest.ts'
import { useEffect } from 'react'
import { getAiRequest } from '../features/ai/requestState.ts'
import {
  releaseFolder,
  readDocuments,
  androidFolder,
  chooseAndroidFolder,
} from '../features/import/picker.ts'
import { recognizeImageToText } from '../api/images.ts'
import { message } from '../shared/message.ts'

export function useImportFiles(
  destination: string,
  keyReady: boolean,
  setError: (s: string) => void,
  setInfo: (s: string) => void,
) {
  const [name, setName] = useAiSessionValue<string>('import-draft:name', '')
  const [docs, setDocs] = useAiSessionValue<SourceDoc[]>('import-draft:docs', [])
  const [skip, setSkip] = useAiSessionValue<Set<string>>('import-draft:skip', new Set<string>())
  const [enableImageOcr, setEnableImageOcr] = useAiSessionValue<boolean>('import-draft:enableImageOcr', false)
  const [templates, setTemplates] = useAiSessionValue<SourceDoc[]>('import-draft:templates', [])
  const readTask = useAiRequest<ImportReadResult>('import-read')
  const reading = readTask.state.busy ? readTask.state.progress || '正在读取文件…' : ''
  useEffect(
    () => () => {
      if (!getAiRequest('import-read').busy) releaseFolder()
    },
    [],
  )
  function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => reject(Error('无法读取图片文件。'))
      reader.readAsDataURL(file)
    })
  }

  async function ingest(picked: Picked[], target: 'content' | 'template') {
    if (!picked.length || reading) return
    setError('')
    setInfo('')
    await readTask.run(async (_, report) => {
      try {
        const current = target === 'content' ? docs : templates
        const ocrImage = enableImageOcr
          ? async (file: File, path: string) => {
              if (!keyReady) throw Error('识别图片前请先填写并保存 API Key。')
              const dataUrl = await fileToDataUrl(file)
              return recognizeImageToText(dataUrl, path, { bankId: destination || undefined })
            }
          : undefined
        const {
          docs: added,
          ignored,
          skippedImages,
        } = await readDocuments(picked, current, report, () => false, { ocrImage })
        if (target === 'content') {
          const next = [...docs, ...added]
          setDocs(next)
          if (!name && added.length) {
            const first = added.find((d) => !d.error)?.path || added[0].path
            setName(
              next.length > 1
                ? first.split('/')[0].replace(/\.[^.]+$/, '') + ` 等 ${next.length} 份资料`
                : first
                    .split('/')
                    .pop()!
                    .replace(/\.[^.]+$/, ''),
            )
          }
        } else {
          setTemplates((prev) => [...prev, ...added])
        }
        const notes: string[] = []
        if (skippedImages)
          notes.push(`已跳过 ${skippedImages} 张图片（如需 AI 识图转文本，请先勾选下方图片识别选项）`)
        if (ignored) notes.push(`已忽略 ${ignored} 个不支持或重复的文件`)
        const successful = added.filter((d) => !d.error && d.pages.some((p) => p.text.trim())).length
        const failed = added.filter((d) => d.error).length
        if (successful) notes.unshift(`成功读取 ${successful} 份${target === 'template' ? '模板' : '资料'}`)
        if (failed) notes.push(`${failed} 份文件读取失败，请查看文件列表`)
        const message = notes.length ? notes.join('；') + '。' : '未读取到新文件。'
        return {
          message,
          ...(successful
            ? {
                toast: {
                  title: `${target === 'template' ? '模板' : '资料'}导入成功 · ${successful} 份`,
                  detail: failed
                    ? `另有 ${failed} 份读取失败。已成功的文件可用于 AI 提取。`
                    : target === 'template'
                      ? '模板已经就绪，可以使用 AI 按模板提取。'
                      : '文件已读取，可以使用 AI 模型提取题目。',
                  expiresAt: Date.now() + 4500,
                },
              }
            : {}),
        }
      } finally {
        releaseFolder()
      }
    }, message)
  }

  async function pickFolder(target: 'content' | 'template') {
    if (!androidFolder || reading) return
    setError('')
    setInfo('')
    try {
      const picked = await chooseAndroidFolder()
      if (picked.length) await ingest(picked, target)
    } catch (e) {
      setError(message(e))
    }
  }

  function removeDoc(path: string, target: 'content' | 'template') {
    if (target === 'content') {
      setDocs((prev) => prev.filter((d) => d.path !== path))
      setSkip((prev) => new Set(Array.from(prev).filter((k) => !k.startsWith(path + '::'))))
    } else {
      setTemplates((prev) => prev.filter((d) => d.path !== path))
    }
  }

  function togglePage(docPath: string, pageId: string, checked: boolean) {
    const key = `${docPath}::${pageId}`
    setSkip((prev) => {
      const next = new Set(prev)
      if (checked) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return {
    docs,
    templates,
    skip,
    name,
    setName,
    enableImageOcr,
    setEnableImageOcr,
    reading,
    readTask,
    ingest,
    pickFolder,
    removeDoc,
    togglePage,
    setDocs,
    setSkip,
  }
}
