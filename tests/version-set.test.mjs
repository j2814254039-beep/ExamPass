import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const script = fileURLToPath(new URL('../scripts/version-set.mjs', import.meta.url))
const copiedFiles = [
  'package.json',
  'package-lock.json',
  'android/AndroidManifest.xml',
  'windows/ExamPass.cs',
  'windows/ExamPass.manifest',
  'README.md',
  'docs/preview.md',
  'src/features/updates/releaseNotes.ts',
]
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

const read = (cwd, file) => readFileSync(join(cwd, file), 'utf8')
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const run = (cwd, version) => execFileSync(process.execPath, [script, version], { cwd, stdio: 'ignore' })

function bumpPatch(version) {
  const match = version.match(semver)
  assert.ok(match, `package.json version must be x.y.z: ${version}`)
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`
}

function previousVersion(version) {
  const [, major, minor, patch] = version.match(semver).map(Number)
  if (patch > 0) return `${major}.${minor}.${patch - 1}`
  if (minor > 0) return `${major}.${minor - 1}.0`
  if (major > 0) return `${major - 1}.0.0`
  return ''
}

function tempRepo(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'exampass-version-set-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const file of copiedFiles) {
    const target = join(cwd, file)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(join(root, file), target)
  }
  return cwd
}

function releaseVersions(text) {
  return [...text.matchAll(/version\s*:\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
}

function versionOccurrences(text, version) {
  const pattern = new RegExp(`version\\s*:\\s*['"]${escape(version)}['"]`, 'g')
  return [...text.matchAll(pattern)].length
}

test('version-set synchronizes versions, increments Android code once, and keeps release history', (t) => {
  const cwd = tempRepo(t)
  const current = JSON.parse(read(cwd, 'package.json')).version
  const next = bumpPatch(current)
  const androidCode = Number(
    read(cwd, 'android/AndroidManifest.xml').match(/android:versionCode="(\d+)"/)?.[1],
  )
  assert.ok(Number.isSafeInteger(androidCode), 'AndroidManifest should contain a numeric versionCode')
  const oldReleases = releaseVersions(read(cwd, 'src/features/updates/releaseNotes.ts'))
  assert.ok(oldReleases.length > 0, 'releaseNotes should contain existing release records')

  run(cwd, next)

  assert.equal(JSON.parse(read(cwd, 'package.json')).version, next)
  const lock = JSON.parse(read(cwd, 'package-lock.json'))
  assert.equal(lock.version, next)
  assert.equal(lock.packages[''].version, next)

  const manifest = read(cwd, 'android/AndroidManifest.xml')
  assert.equal(Number(manifest.match(/android:versionCode="(\d+)"/)?.[1]), androidCode + 1)
  assert.match(manifest, new RegExp(`android:versionName="${escape(next)}"`))
  assert.match(
    read(cwd, 'windows/ExamPass.cs'),
    new RegExp('\\[assembly:\\s*AssemblyVersion\\("' + escape(next) + '\\.0"\\)\\]'),
  )
  assert.match(
    read(cwd, 'windows/ExamPass.manifest'),
    new RegExp(`<assemblyIdentity[^>]*version="${escape(next)}\\.0"[^>]*name="ExamPass"`),
  )

  assert.match(read(cwd, 'README.md'), new RegExp(`\\*\\*${escape(next)} 预览版\\*\\*`))
  assert.match(read(cwd, 'docs/preview.md'), new RegExp(`# ExamPass ${escape(next)} 试用与构建`))

  const notes = read(cwd, 'src/features/updates/releaseNotes.ts')
  assert.equal(versionOccurrences(notes, next), 1)
  for (const version of oldReleases)
    assert.ok(versionOccurrences(notes, version) >= 1, `old release ${version} must remain`)

  run(cwd, next)
  const repeated = read(cwd, 'android/AndroidManifest.xml')
  assert.equal(Number(repeated.match(/android:versionCode="(\d+)"/)?.[1]), androidCode + 1)
  assert.equal(JSON.parse(read(cwd, 'package.json')).version, next)
  assert.equal(JSON.parse(read(cwd, 'package-lock.json')).packages[''].version, next)
  assert.equal(versionOccurrences(read(cwd, 'src/features/updates/releaseNotes.ts'), next), 1)
})

test('version-set rejects invalid and downgrade versions without changing files', (t) => {
  const cwd = tempRepo(t)
  const current = JSON.parse(read(cwd, 'package.json')).version
  const next = bumpPatch(current)
  const before = new Map(copiedFiles.map((file) => [file, read(cwd, file)]))
  const invalid = ['not-a-version', '1.2', `v${next}`]
  const downgrade = previousVersion(current)
  if (downgrade) invalid.push(downgrade)

  for (const version of invalid) {
    assert.throws(
      () => run(cwd, version),
      (error) => typeof error?.status === 'number' && error.status !== 0,
      `${version} should be rejected`,
    )
    for (const file of copiedFiles)
      assert.equal(read(cwd, file), before.get(file), `${file} changed after rejecting ${version}`)
  }
})
