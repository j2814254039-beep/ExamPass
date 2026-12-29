import { build } from 'esbuild'
import { iconPng } from './icon.mjs'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { THEMES } from '../src/core/defaults.ts'

const text = (path) => readFileSync(path, 'utf8')
const rules = text('src/features/ai/extractionRules.txt')
const guide = Object.fromEntries(
  ['desktop', 'mobile'].map((device) => [
    device,
    Array.from({ length: 5 }, (_, i) =>
      'data:image/webp;base64,' + readFileSync(`src/art/guide/${device}-${i + 1}.webp`, 'base64'),
    ),
  ]),
)
const icons = Object.fromEntries(THEMES.map(({ id }) => {
  const iconUrl = (size) => 'data:image/png;base64,' + iconPng(size, false, id).toString('base64')
  return [id, { logo: iconUrl(128), tab: iconUrl(48) }]
}))
const result = await build({
  entryPoints: ['src/app/App.tsx'],
  format: 'iife',
  write: false,
  minify: true,
  bundle: true,
  charset: 'utf8',
  target: 'chrome110',
  legalComments: 'inline',
  define: {
    __APP_VERSION__: JSON.stringify(JSON.parse(text('package.json')).version),
    __APP_ICONS__: JSON.stringify(icons),
    __API_GUIDE__: JSON.stringify(guide),
    __DICTIONARY__: JSON.stringify(readFileSync('src/features/dictionary/ecdict.tsv.gz', 'base64')),
    __EXTRACTION_RULES__: JSON.stringify(rules),
    'import.meta.url': '"file:///index.html"',
  },
  plugins: [
    {
      name: 'offline-maps',
      setup(ctx) {
        ctx.onResolve({ filter: /^local:cmaps$/ }, () => ({ path: 'cmaps', namespace: 'local' }))
        ctx.onLoad({ filter: /.*/, namespace: 'local' }, () => {
          const dir = 'node_modules/pdfjs-dist/cmaps/'
          const entries = readdirSync(dir)
            .filter((f) => f.endsWith('.bcmap'))
            .map((f) => [f.slice(0, -6), readFileSync(dir + f, 'base64')])
          return { contents: JSON.stringify(Object.fromEntries(entries)), loader: 'json' }
        })
      },
    },
  ],
})
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const hash = createHash('sha256').update(js).digest('base64')
// Embed each image once. Theme previews reuse the same variables as the active theme.
const poses = ['main', 'go', 'write', 'books', 'read', 'chat', 'love', 'hint', 'cheer', 'oops']
// Maintain the cascade across the shared layout, feature styles and theme overrides.
const layout = [
  'src/shared/base.css',
  'src/app/style.css',
  'src/features/practice/practice.css',
  'src/shared/dialogs.css',
  'src/app/responsive.css',
].map(text).join('')
const style = [
  layout,
  text('src/features/import/import.css'),
  text('src/shared/panels.css'),
  text('src/features/import/task-dock.css'),
  text('src/features/banks/banks.css'),
  text('src/features/materials/materials.css'),
  text('src/features/practice/practice-setup.css'),
  text('src/features/home/home.css'),
  text('src/themes/manga.css'),
  text('src/themes/theme-system.css'),
  text('src/app/hierarchy.css'),
  text('src/features/usage/usage.css'),
  text('src/themes/minimal.css'),
  text('src/features/ai/assistant.css'),
  text('src/app/motion.css'),
  ...THEMES.filter((t) => !t.minimal).map((t) => {
    const dir = t.artFrom || t.id
    const images = [...poses, 'scene'].map((name) => {
      const bytes = readFileSync(`src/art/${dir}/${name}.webp`, 'base64')
      return `--art-${name}:url("data:image/webp;base64,${bytes}")`
    })
    return `:root[data-theme="${t.id}"],[data-art="${t.id}"]{${images.join(';')}}`
  }),
  ...poses.map((name) => `[data-pose="${name}"]{--pose:var(--art-${name})}`),
  text('src/themes/companions.css'),
  text('src/features/reading/reading.css'),
  text('src/themes/lab.css'),
  text('src/themes/theme-polish.css'),
  text('src/features/home/intro.css'),
  text('src/features/updates/updates.css'),
  text('src/features/settings/tutor-templates.css'),
  text('src/features/settings/diagnostics.css'),
  text('src/features/practice/study.css'),
  text('src/features/materials/mind-map.css'),
  text('src/features/ai/activity.css'),
  text('src/themes/surfaces.css'),
].join('\n')
const licenses = [
  'd3-hierarchy/LICENSE',
  'react/LICENSE',
  'react-dom/LICENSE',
  'scheduler/LICENSE',
  'lucide-react/LICENSE',
  'katex/LICENSE',
  'fflate/LICENSE',
  'cfb/LICENSE',
  'adler-32/LICENSE',
  'crc-32/LICENSE',
  'pdfjs-dist/LICENSE',
  'pdfjs-dist/cmaps/LICENSE',
]
  .map((file) => file + '\n' + text('node_modules/' + file))
  .join('\n\n')
  + '\n\nECDICT (https://github.com/skywind3000/ECDICT)\n' + text('src/features/dictionary/LICENSE')
mkdirSync('dist', { recursive: true })
for (const native of [false, true]) {
  const csp = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src ${native ? "'none'" : 'https://api.deepseek.com https://orzzz.ltd/exampass/version.json'}; base-uri 'none'; form-action 'none'`
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ExamPass · 期末复习</title><link rel="icon" type="image/png" href="${icons['minimal-light'].tab}"><style>${style}</style></head><body><div id="root"></div><script>${js}</script></body></html>\n<!--${licenses.replaceAll('--', '- -')}-->`
  writeFileSync(native ? 'dist/index.html' : 'dist/ExamPass.html', html)
}
