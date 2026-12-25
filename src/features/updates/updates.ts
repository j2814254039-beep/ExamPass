import { device, native } from '../../core/device.ts'

export const downloadPage = 'https://orzzz.ltd/exampass/'
export const versionURL = downloadPage + 'version.json'
export const interval = 24 * 60 * 60 * 1000
export const updateKey = 'exampass.updates.v1'
export type UpdatePrefs = {
  auto: boolean
  attempt: number
  checked: number
  latest: string
  skipped: string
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
  const empty = { auto: false, attempt: 0, checked: 0, latest: '', skipped: '' }
  try {
    const saved = JSON.parse(localStorage.getItem(updateKey) || '{}')
    return {
      auto: saved.auto === true,
      attempt: Number.isSafeInteger(saved.attempt) ? saved.attempt : 0,
      checked: Number.isSafeInteger(saved.checked) ? saved.checked : 0,
      latest: validVersion(saved.latest) ? saved.latest : '',
      skipped: validVersion(saved.skipped) ? saved.skipped : '',
    }
  } catch {
    return empty
  }
}
export function due(prefs: UpdatePrefs, now: number) {
  return prefs.auto && (!prefs.attempt || now < prefs.attempt || now - prefs.attempt >= interval)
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
