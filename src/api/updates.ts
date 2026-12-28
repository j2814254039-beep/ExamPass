import { versionURL, validVersion } from '../features/updates/updates.ts'
import { native, device } from './device.ts'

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
