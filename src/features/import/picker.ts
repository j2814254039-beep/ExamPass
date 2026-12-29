import { AiCancelled } from '../ai/connections.ts'
import type { Picked, SourceDoc } from '../../type/import.ts'
import type { Page } from '../../type/quiz.ts'
import { textPages, readFile } from './files.ts'

export const accept = '.ppt,.pptx,.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp'

function imageType(path: string) {
  const ext = path.match(/\.(png|jpe?g|webp|bmp)$/i)?.[1]?.toLowerCase()
  return ext ? 'image/' + (ext === 'jpg' ? 'jpeg' : ext) : ''
}

export const isImageFile = (path: string) => !!imageType(path)

export const supported = (path: string) =>
  /\.(ppt|pptx|pdf|docx|txt|md|png|jpe?g|webp|bmp)$/i.test(path) &&
  !path.split('/').some((p) => p.startsWith('.') || p.startsWith('~$'))

export function fromFiles(files: FileList) {
  return Array.from(files, (f) => ({ path: f.webkitRelativePath || f.name, file: async () => f }))
}

export async function dropped(files: DataTransfer) {
  const fallback = fromFiles(files.files)
  const entries = Array.from(files.items, (item) => item.webkitGetAsEntry?.())
  if (!entries.some((e) => e?.isDirectory)) return fallback
  const list: Picked[] = []
  async function visit(e: FileSystemEntry) {
    if (e.isFile) {
      list.push({
        path: e.fullPath.replace(/^\//, ''),
        file: () => new Promise((resolve, reject) => (e as FileSystemFileEntry).file(resolve, reject)),
      })
    } else if (e.isDirectory) {
      const reader = (e as FileSystemDirectoryEntry).createReader()
      while (true) {
        const children = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject),
        )
        if (!children.length) break
        for (const child of children) await visit(child)
      }
    }
  }
  for (const e of entries) if (e) await visit(e)
  return list
}

export async function readDocuments(
  files: Picked[],
  existing: SourceDoc[],
  progress: (s: string) => void,
  stop: () => boolean,
  options?: { ocrImage?: (file: File, path: string) => Promise<string> },
) {
  const docs: SourceDoc[] = []
  const seen = new Set(existing.map((d) => d.path))
  let ignored = 0
  let skippedImages = 0
  for (const [i, pick] of files.entries()) {
    if (stop()) break
    if (!supported(pick.path)) {
      ignored++
      continue
    }
    if (isImageFile(pick.path) && !options?.ocrImage) {
      skippedImages++
      continue
    }
    let name = pick.path
    // Same basename can come from separate picker operations.
    for (let n = 2; seen.has(name); n++) name = pick.path.replace(/(\.[^.]+)$/, ` (${n})$1`)
    progress(
      isImageFile(pick.path)
        ? `正在用 AI 识别图片 ${i + 1} / ${files.length}　${name}`
        : `正在读取 ${i + 1} / ${files.length}　${name}`,
    )
    try {
      const file = await pick.file()
      let pages: Page[]
      if (isImageFile(pick.path)) {
        if (file.size > 15 * 1024 * 1024) throw Error('单张图片请控制在 15 MB 以内。')
        // Android folder selections do not carry MIME types. Data URLs need the image type.
        const type = imageType(pick.path)
        const image = file.type === type ? file : new File([file], file.name, { type })
        const recognized = await options!.ocrImage!(image, name)
        pages = textPages(recognized)
        if (!pages.some((p) => p.text)) throw Error('AI 未能从该图片识别出文字。')
      } else {
        pages = await readFile(file)
      }
      const all = [...existing, ...docs]
      if (
        all.some(
          (d) =>
            d.path === pick.path &&
            d.pages.length === pages.length &&
            d.pages.every((p, j) => p.text === pages[j].text),
        )
      ) {
        ignored++
        continue
      }
      docs.push({ path: name, pages: pages.map((p) => ({ ...p, file: name })) })
    } catch (e) {
      const error =
        e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '文件损坏或格式不支持'
      docs.push({ path: name, pages: [], error })
      if (e instanceof AiCancelled) break
    }
    seen.add(name)
  }
  return { docs, ignored, skippedImages }
}

type FolderBridge = { chooseFolder: () => void; nextBlock: (i: number) => string; releaseFolder: () => void }

type FolderHost = { ExamPass?: FolderBridge; folderPicked?: (paths: string[] | null, error?: string) => void }

const host = globalThis as FolderHost

export const androidFolder = !!host.ExamPass?.chooseFolder

export function chooseAndroidFolder(): Promise<Picked[]> {
  const bridge = host.ExamPass!
  return new Promise((resolve, reject) => {
    host.folderPicked = (paths, error) => {
      delete host.folderPicked
      if (error) {
        reject(Error(error))
        return
      }
      resolve(
        (paths || []).map((path, i) => ({
          path,
          file: async () => {
            const parts: Uint8Array<ArrayBuffer>[] = []
            for (;;) {
              const block = bridge.nextBlock(i)
              if (block === '') break
              if (block === '!') throw Error('读取失败或超过 40 MB')
              parts.push(Uint8Array.from(atob(block), (c) => c.charCodeAt(0)))
              if (parts.length % 8 === 0) await new Promise((r) => setTimeout(r, 0))
            }
            return new File(parts, path.split('/').pop()!)
          },
        })),
      )
    }
    bridge.chooseFolder()
  })
}

export function releaseFolder() {
  host.ExamPass?.releaseFolder?.()
}
