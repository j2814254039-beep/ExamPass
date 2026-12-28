import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { isNewer, validVersion } from '../src/features/updates/updates.ts'

const read = (path) => readFileSync(path, 'utf8')

// Match exactly once so that a changed manifest format cannot silently leave a stale version.
function match(text, pattern, label) {
  const hits = [...text.matchAll(pattern)]
  if (hits.length !== 1) throw Error('无法唯一识别' + label)
  return hits[0][1]
}

function setVersion(version) {
  if (process.argv.length !== 3 || !validVersion(version) || version.split('.').some((n) => +n > 65534))
    throw Error('请提供三段数字版本号，每段不超过 65534。例如 npm run version:set 0.5.4')

  const pkg = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  const android = read('android/AndroidManifest.xml')
  const cs = read('windows/ExamPass.cs')
  const manifest = read('windows/ExamPass.manifest')
  const androidVersion = match(android, /android:versionName="([^"]+)"/g, 'Android 版本')
  const code = Number(match(android, /android:versionCode="(\d+)"/g, 'Android 版本号'))
  const versions = [
    pkg.version,
    lock.version,
    lock.packages[''].version,
    androidVersion,
    match(cs, /AssemblyVersion\("([\d.]+)\.0"\)/g, 'Windows 程序版本'),
    match(manifest, /assemblyIdentity version="([\d.]+)\.0"/g, 'Windows 清单版本'),
  ]
  for (const current of versions) {
    if (!validVersion(current) || isNewer(current, version))
      throw Error('当前版本 ' + current + ' 无效或高于目标版本 ' + version + '，未更改文件。')
  }
  const nextCode = androidVersion === version ? code : code + 1
  if (nextCode < 1 || nextCode > 2100000000) throw Error('Android versionCode 超出范围。')

  pkg.version = lock.version = lock.packages[''].version = version
  const changes = new Map([
    ['package.json', JSON.stringify(pkg, null, 2) + '\n'],
    ['package-lock.json', JSON.stringify(lock, null, 2) + '\n'],
    [
      'android/AndroidManifest.xml',
      android
        .replace(/android:versionName="[^"]+"/, 'android:versionName="' + version + '"')
        .replace(/android:versionCode="\d+"/, 'android:versionCode="' + nextCode + '"'),
    ],
    [
      'windows/ExamPass.cs',
      cs.replace(/AssemblyVersion\("[\d.]+"\)/, 'AssemblyVersion("' + version + '.0")'),
    ],
    [
      'windows/ExamPass.manifest',
      manifest.replace(/assemblyIdentity version="[\d.]+"/, 'assemblyIdentity version="' + version + '.0"'),
    ],
  ])

  // Sync optional documentation only when present in the repository.
  for (const file of ['README.md', 'docs/preview.md']) {
    if (!existsSync(file)) continue
    const doc = read(file)
    const old = match(
      doc,
      file === 'README.md' ? /^\*\*([\d.]+) 预览版/gm : /^# ExamPass ([\d.]+) /gm,
      file + ' 版本',
    )
    changes.set(file, doc.replaceAll(old, version))
  }

  const notesPath = 'src/features/updates/releaseNotes.ts'
  const notes = read(notesPath)
  const exists = [...notes.matchAll(/\bversion:\s*['"]([\d.]+)['"]/g)].some((m) => m[1] === version)
  if (!exists) {
    const marker = 'export const releaseNotes: ReleaseNote[] = ['
    if (!notes.includes(marker)) throw Error('未找到更新记录列表。')
    const entry = `
  {
    version:'${version}',title:'ExamPass ${version}',
    announcement:'已更新到 ${version}。建议定期备份本地学习资料。',
    added:[],
    fixed:[],
  },`
    changes.set(notesPath, notes.replace(marker, marker + entry))
  }
  for (const [path, text] of changes) if (read(path) !== text) writeFileSync(path, text)
  console.log('ExamPass ' + version + ' · Android versionCode ' + nextCode + ' · Windows ' + version + '.0')
  if (!exists) console.log('已添加新版公告，请在 ' + notesPath + ' 填写本次更新内容。')
}

try {
  setVersion(process.argv[2])
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
