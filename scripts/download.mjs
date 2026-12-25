import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strToU8, zipSync } from 'fflate'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const directory = 'release/download-' + version
mkdirSync(directory, { recursive: true })
const assets = {}
const sums = []
const launchers = [
  ['Android', 'android.apk', 'Android 8 及以上，需较新的系统 WebView。APK 使用本地预览签名。'],
  ['Windows x64', 'windows-x64.exe', '需要 .NET Framework 4.8 和 Edge WebView2。安装程序未做商业代码签名。'],
]
const buttons = launchers
  .map(([platform, suffix, tip]) => {
    const file = 'ExamPass-' + version + '-' + suffix
    const bytes = readFileSync('release/' + file)
    assets[file] = bytes
    sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + file)
    return `<section><a download data-count-download href="./${file}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5"/></svg>下载 ${platform}</a>
  <strong>${suffix.split('.').pop().toUpperCase()} · ${(bytes.length / 1048576).toFixed(1)} MB</strong><p>${tip}</p></section>`
  })
  .join('\n')
const image = (name) => 'data:image/webp;base64,' + readFileSync('src/art/anime/' + name + '.webp', 'base64')
const icon = 'data:image/png;base64,' + readFileSync('build/logo.png', 'base64')
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'self'; connect-src 'self'; base-uri 'none'">
<title>下载 ExamPass · 期末复习</title>
<link rel="icon" href="${icon}">
<script defer src="./count.js"></script>
<style>
*{box-sizing:border-box}body{margin:0;background:#eef9ff;color:#123756;font:16px/1.65 system-ui,"Microsoft YaHei",sans-serif}
main{width:min(94%,860px);margin:clamp(12px,5vh,68px) auto}
header,header div,a{display:flex;align-items:center;gap:9px}header{justify-content:space-between;margin:0 0 18px;padding:0 6px;font-size:14px}header div{font-size:21px;font-weight:800}
article{background:white;border-radius:22px;overflow:hidden;box-shadow:0 12px 36px #06477714}
.hero{position:relative;padding:52px 33% 52px 34px;isolation:isolate;color:white;background:linear-gradient(100deg,#013861 0%,#064978e8 48%,#00549122 88%),url("${image('scene')}") center 55%/cover}
.hero img{position:absolute;right:4%;height:94%;width:30%;object-fit:contain;object-position:center bottom;bottom:0;z-index:-1}
h1{font-size:clamp(26px,4.5vw,42px);line-height:1.25;margin:0 0 16px}p{margin:0}.hero p{max-width:25em}
.packages{display:grid;grid-template-columns:1fr 1fr;gap:36px;padding:32px}
a{background:#0067bd;color:white;justify-content:center;min-height:56px;border-radius:12px;text-decoration:none;font-size:18px;font-weight:700}
a:hover{background:#004c91}a:focus-visible,summary:focus-visible{outline:3px solid #05639e;outline-offset:4px}
svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-width:2}
strong{display:block;margin:14px 0 4px}section p,footer,details{color:#45627c;font-size:14px}
.download-count{text-align:center;color:#45627c;font-size:14px;padding:0 24px 20px}.download-count b{color:#005993;font-size:16px;font-variant-numeric:tabular-nums}
footer{padding:20px 6px}details{border-top:1px solid #d6e9f7;padding:16px 32px}
summary{cursor:pointer;color:#005993;font-weight:650}code{display:block;overflow-wrap:anywhere;margin-top:10px}
@media(max-width:620px){.packages{grid-template-columns:1fr;gap:24px;padding:20px}.hero{padding:30px 36% 30px 18px}.hero h1{font-size:clamp(20px,6.2vw,28px)}.hero img{width:32%;right:1%}.hero p{font-size:14px}strong{margin:8px 0 0}details{padding:16px 20px}}
</style></head>
<body><main>
<header><div><img src="${icon}" width="38" height="38" alt="">ExamPass</div><span>预览版 ${version}</span></header>
<article><div class="hero"><h1>把课件变成练习题</h1><p>按章节刷题，随时回看原文。导入自己的资料，或先试试内置示例。</p><img alt="" src="${image('main')}"></div>
<div class="packages">${buttons}</div>
<p class="download-count">累计下载次数 · <b data-download-count>暂不可用</b></p>
<details><summary>核对安装包 · SHA-256</summary>${sums.map((line) => `<code>${line}</code>`).join('')}</details></article>
<footer>安装后，可在「设置 → 应用更新」开启自动检查。更新时请保留原应用，先备份再覆盖安装。<br>题库和进度保存在当前设备。离线练习无需账号。需要 AI 出题、追问或判题时，请在设置里按指引配置自己的 API 密钥，费用由服务商收取。</footer>
</main></body></html>`
assets['index.html'] = strToU8(html)
assets['count.js'] = readFileSync('scripts/download-counter/count.js')
// Publish this last, after both versioned installers are available.
assets['version.json'] = strToU8(JSON.stringify({ version }) + '\n')
for (const [name, bytes] of Object.entries(assets)) writeFileSync(directory + '/' + name, bytes)
writeFileSync('release/ExamPass-' + version + '-download-page.zip', zipSync(assets, { level: 0 }))
