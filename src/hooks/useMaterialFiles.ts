import type { MaterialDoc, DocEntry } from '../type/materials.ts'
import { useState } from 'react'
import { fileContent } from '../features/materials/catalog.ts'
import type { Picked } from '../type/import.ts'
import {
  readDocuments,
  releaseFolder,
  androidFolder,
  chooseAndroidFolder,
} from '../features/import/picker.ts'
import { message } from '../shared/message.ts'

export function useMaterialFiles(
  materials: MaterialDoc[],
  entries: DocEntry[],
  onImported: (docs: MaterialDoc[]) => void,
  setInfo: (s: string) => void,
  setError: (s: string) => void,
) {
  const [reading, setReading] = useState('')
  async function ingest(picked: Picked[]) {
    if (!picked.length || reading) return
    setError('')
    setInfo('')
    setReading('正在读取资料文件…')
    try {
      const existing = materials.map((m) => ({ path: m.name, pages: m.pages }))
      const {
        docs: added,
        ignored,
        skippedImages,
      } = await readDocuments(
        picked,
        existing,
        (s) => setReading(s),
        () => false,
      )
      const seen = new Set(entries.map((e) => fileContent(e.pages)))
      const valid = added.filter((d) => !d.error && d.pages.length > 0)
      const failed = added.filter((d) => d.error)
      const batchId = crypto.randomUUID()
      const addedAt = Date.now()
      const docs: MaterialDoc[] = []
      for (const d of valid) {
        const key = fileContent(d.pages)
        if (seen.has(key)) continue
        seen.add(key)
        docs.push({ id: crypto.randomUUID(), name: d.path, pages: d.pages, addedAt, batchId })
      }
      if (docs.length) {
        onImported(docs)
      }
      const notices = []
      if (docs.length) notices.push(`已存入 ${docs.length} 份资料文件。`)
      if (valid.length > docs.length) notices.push(`已跳过 ${valid.length - docs.length} 份内容相同的文件。`)
      if (skippedImages)
        notices.push(
          `已跳过 ${skippedImages} 张图片。资料库只提取文档文字。请到「导入」开启图片识别后重新选择图片。`,
        )
      if (ignored) notices.push(`已忽略 ${ignored} 个重复或不支持的文件。`)
      setInfo(notices.join(''))
      if (failed.length) {
        setError(
          `以下 ${failed.length} 份文件未读取到文字：${failed.map((f) => f.path.split('/').pop()).join('、')}`,
        )
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setReading('')
      releaseFolder()
    }
  }

  async function pickFolder() {
    if (!androidFolder || reading) return
    try {
      const picked = await chooseAndroidFolder()
      if (picked.length) await ingest(picked)
    } catch (e) {
      setError(message(e))
    }
  }

  return { reading, ingest, pickFolder }
}
