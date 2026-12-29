import type { UpdatePrefs } from '../../type/updates.ts'

export const downloadPage = 'https://orzzz.ltd/exampass/'

export const versionURL = downloadPage + 'version.json'

// Use the filenames produced by scripts/download.mjs. Never accept URLs from version.json.
export function installerURL(version: string, platform: 'android' | 'windows') {
  if (!validVersion(version)) throw Error('无效的安装包版本号')
  const suffix = platform === 'android' ? 'android.apk' : 'windows-x64.exe'
  return downloadPage + 'ExamPass-' + version + '-' + suffix
}

export const repositories = {
  GitHub: 'https://github.com/j2814254039-beep/ExamPass',
  Gitee: 'https://gitee.com/itMy_go/exam-pass',
}

export const updateKey = 'exampass.updates.v1'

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
