import { device, native } from '../../core/device.ts'

export const downloadPage = 'https://orzzz.ltd/exampass/'
export const versionURL = downloadPage + 'version.json'
export const repositories = {
  GitHub: 'https://github.com/j2814254039-beep/ExamPass',
  Gitee: 'https://gitee.com/itMy_go/exam-pass',
}
export const updateKey = 'exampass.updates.v1'
export type UpdatePrefs = {
  auto: boolean
  skipped: string
  announcementDismissed?: string
}

export function validVersion(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(value)
}
export function isNewer(latest: string, current: string) {
  if (!validVersion(latest) || !validVersion(current)) return false
  const parts = current.split('.').map(Number)
  for (const [i, n] of latest.split('.').map(Number).entries()) {
    if (n !== parts[i]) return n > parts[i]
  }
  return false
}
export function loadUpdates(): UpdatePrefs {
  const defaults = { auto: true, skipped: '' }
  try {
    const saved = JSON.parse(localStorage.getItem(updateKey) || '{}')
    // Keep explicit opt-outs and skipped releases, but never reuse a prior launch's check.
    return {
      auto: saved.auto !== false,
      skipped: validVersion(saved.skipped) ? saved.skipped : '',
      ...(validVersion(saved.announcementDismissed)?{announcementDismissed:saved.announcementDismissed}:{}),
    }
  } catch {
    return defaults
  }
}

export function shouldShowAnnouncement(prefs: UpdatePrefs, current: string) {
  return validVersion(current) && prefs.announcementDismissed !== current
}

async function webVersion() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(versionURL, {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (response.status !== 200 || !response.body) throw Error()
    const reader = response.body.getReader()
    const buffer = new Uint8Array(1024)
    let offset = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (offset + value.length > buffer.length) throw Error()
      buffer.set(value, offset)
      offset += value.length
    }
    return new TextDecoder().decode(buffer.subarray(0, offset))
  } finally {
    clearTimeout(timeout)
    controller.abort()
  }
}
export async function publishedVersion(): Promise<string> {
  let text: string
  if (native) {
    const result = await device('version')
    if (result.status !== 200) throw Error()
    text = result.body
  } else {
    text = await webVersion()
  }
  if (text.length > 1024) throw Error()
  const version = JSON.parse(text)?.version
  if (!validVersion(version)) throw Error()
  return version
}
