# ExamPass 0.5.11 试用与构建

[项目首页](../README.md) · [产品需求](requirements.md) · [验收场景](acceptance.md)

## 安装与升级

| 设备 | 本机构建产物 | 使用方式 |
| --- | --- | --- |
| Android | `release/ExamPass-0.5.11-android.apk` | Android 8 及以上，需要较新的系统 WebView。使用本地预览签名，覆盖安装需保留同一签名。 |
| Windows x64 | `release/ExamPass-0.5.11-windows-x64.exe` | 当前用户安装，依赖 .NET Framework 4.8 和 Edge WebView2 运行时。安装包未做商业代码签名。 |
| 免安装 | `release/ExamPass.html` | 用较新的 Chrome 或 Edge 打开。与 `dist/ExamPass.html` 内容相同。 |

本版继续使用原应用标识与本地数据库。更新前请保留旧版数据和签名。浏览器移动文件、换浏览器或清除站点数据可能导致原进度不可见。本机三个版本不互相同步。浏览器预览仅在当前页面会话保留密钥，AI 请求只允许访问 `https://api.deepseek.com`，跨域请求仍可能受浏览器限制。安装版通过 Android Keystore 或 Windows DPAPI 保护密钥。Windows 卸载会清除密钥，保留本地题库和练习数据。

完整发布由 `npm run release` 一次生成，`release/SHA256SUMS.txt` 列出本版两个安装包和一份 HTML 的 SHA-256。Linux 下可进入 `release` 执行 `sha256sum -c SHA256SUMS.txt`。Windows 下用 PowerShell 执行 `Get-FileHash .\ExamPass-0.5.11-windows-x64.exe -Algorithm SHA256` 并与清单对应项比较。

## 分享下载页

本地构建会生成 `release/download-0.5.11/` 以及 `release/ExamPass-0.5.11-download-page.zip`。包内有下载页、APK、EXE、下载计数脚本和版本文件，不含用户资料、密钥和签名私钥。保留这五个文件的相对位置。构建不会发布到公网。

可由发布者登录 [Cloudflare Pages 直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)，在控制台创建项目并上传这个 ZIP，部署后将生成的网址发给同学。收件人只需浏览器。也可解压后放在已有静态网站的同一目录。

### 更新提醒

下载地址为 [ExamPass 下载页](https://orzzz.ltd/exampass/)。部署时先上传两个安装包和首页，检查链接可下载，最后更新同目录的 `version.json`。它应返回与安装包相同的版本号，例如 `{"version":"0.5.11"}`。只对公开版本文件允许跨域读取（`Access-Control-Allow-Origin: *`），方便离线 HTML 检查更新。旧版没有检查功能的用户仍需手动安装一次。

自动检查更新默认开启，每次启动应用自动检查一次，不设每日限制。应用内普通切页以及短暂切到后台再回到前台不会重复触发检查。用户可在设置关闭自动检查，仍可随时手动检查；首页发现新版本时可前往下载页，或跳过此次版本的提醒。

手动检查后，已是最新版本显示绿色，发现新版本或检查失败显示红色。设置页同时提供 [GitHub](https://github.com/j2814254039-beep/ExamPass) 和 [Gitee](https://gitee.com/itMy_go/exam-pass) 备用项目链接。

自动与手动检查都只读取下载站公开版本文件，不发送题库、资料、笔记、对话或 API Key，不接入遥测。检查失败不影响离线练习，应用只提示并跳转下载页，不会自行下载或替换安装包。

## 初次设置与费用

- 新手引导可随时跳过，在首页或设置里重看。示例不计入学习记录。要配置密钥请打开设置。点「API是什么，要怎么获得？」可切换手机和电脑图解。手机先打开左上角菜单，电脑直接查看侧栏。也可直达 [DeepSeek 密钥页](https://platform.deepseek.com/api_keys)。创建时必须立即复制，关掉窗口后不能重新查看完整密钥。请使用密码管理器保存。
- 「校验并获取模型」只查询可用模型，不检查实际余额。先用小文件出题，打开「AI 消费明细」比对 DeepSeek 的「用量信息」。几万字花几毛钱是使用默认 Flash 的可能情况，实际费用还受生成长度、缓存、时段和重试影响。
- 只统计本机从 0.4.0 开始发出的请求。优先采用服务商返回的已知币种金额，人民币与美元分开统计。无报价时按返回用量和对应单价估算，依据不足则标为未知。历史记录按请求发生时的价格保留。删除题库不会抹去消费，明细不保存正文、对话或密钥。
- 默认估价参考 [DeepSeek 价格表](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) 和[缓存计费说明](https://api-docs.deepseek.com/zh-cn/guides/kv_cache/)，按北京时间和内置的 2026、2027 年节假日计算。软件不会联网刷新价格，报价变化时可以手动填单价。最终金额以官方账单为准。

## 导入与调用范围

1. 导入文件夹、多份文件或粘贴文本。支持 PPTX、文字版 PDF、DOCX、TXT、Markdown。单文件上限 40 MB，PDF 最多 500 页。可取消勾选无关页。可选用支持识图的 AI 模型处理单张不超过 15 MB 的 PNG、JPEG、WebP、BMP 图片。内嵌插图或扫描页需要单独导出为图片。
2. 在「设置」填写自己的 API Key，默认模型为 `deepseek-flash`。安装版可设置兼容的对话接口与模型。校验密钥会请求模型列表，请先确认服务地址及密钥归属。
3. 默认只提取原题。空结果不能授权新编。需要新题时手动选择「补充非原题」或「按模板风格」。只给模板也可仿题，同时给出课件时模板仅控制风格。新编题标明非原题。
4. 合并模式最多 4 万字，包含本次使用的模板。每次提交限一次出题请求，无自动复查或单独笔记请求。过长时请减少所选内容或主动切换到逐文件模式。模型若因输出过长截断，需缩小范围后提交。
5. 逐文件模式每个任务最多三路并行，可选大文件分段（仿题除外）。多个批次可共用大纲，空结果会沿用原模式复查一轮。汇总后可自动归类章节和生成笔记。以上步骤有额外调用开销。部分成功可先保存或按原设置重试失败和无题批次。未保存的后台任务不会跨重启恢复。
6. 在「核对题目」查看原题、非原题和待核对项。保存后可用「资料库」查原文、找相关题目和手动生成章节笔记。原题的 AI 参考答案与题目来源分别标注。已有明确答案的客观题可直接离线提取。

## 章节复习与长文阅读

章节复习资料按章节、主要知识点、细分要点组织成可折叠的树。手动生成仍按每章一次 AI 请求，扩大章节资料与题目摘要覆盖，校验原文出处。已有简单章节笔记也能正常展开阅读；单章生成失败时保留已有笔记；没有旧笔记时明确标记为原题摘要，而非称作完整 AI 总结。长内容优先在段落、句末和代码块边界分页，保留原文字符及标注偏移。分页器支持输入目标页码后回车或点击「跳转」。


「学习记录」可按所选范围查看作答分布、每日练习量和正确率趋势，图表按最多 14 天一段浏览，待判定不计入正确率，未判定日期不画 0% 点。「资料库」的思维导图与正文共用章节笔记和展开状态。点击节点可预览内容，点「阅读正文」跳到原段落，正文旁的定位按钮可返回对应节点。收起导图后仍可独立阅读和标注。已有笔记离线可用，不额外请求 AI。生成资料时要求概念配实际用途或简短示例，补充示例明确标记，重点结合 Markdown 与已有关键词标注。

## 全局 AI 记忆与备份

三种记忆模式、全局摘要、周期整理、人设和向量服务说明见[全局 AI 记忆](ai-memory.md)。安装版数据导出会打开系统文件保存位置，只有写入成功才提示已保存；取消导出不更改数据。

## 验证范围

| 范围 | 0.5.11 的检查 |
| --- | --- |
| 核心逻辑 | 包括新题不足、错题补充、跨章节限制、历史保留与计时。详见[重构验收场景](refactor-0.5.md)。 |
| 浏览器 | 在手机和电脑宽度上走完示例、实际练习、原文返回、完成页和记录。测试使用离线题库及模拟请求。 |
| Android | 预览包需要在真机上复查系统复制菜单、键盘遮挡、返回键与覆盖安装。 |
| Windows x64 | 校验安装包完整性、内含程序和嵌入的页面。尚未在 Windows 上实际运行。 |
| AI | 使用模拟回复，未用真实密钥测试模型质量。真实课件漏题、引用语义准确性与安装版网络行为仍需专项验证。 |

## 从源码构建

开发机为 Linux x64，使用 Node.js 26、npm、JDK 25、Android SDK 和 Chrome。首次安装依赖和工具需要联网。

```bash
npm ci
npm test
npm run build
npm run test:ui
```

浏览器测试默认使用 `/usr/bin/google-chrome`，可通过 `CHROME` 指定路径。测试截图保存在 `release`。单独调试安装版时，先重新执行 `npm run build` 生成 `dist/index.html`。

- Android 构建需要 `ANDROID_HOME`、SDK 平台 37.0 及 Build Tools 36.0.0，可用 `ANDROID_PLATFORM`、`ANDROID_TOOLS` 指定其他已安装版本。运行 `npm run android`。妥善保管 `build/preview.keystore`，仅供本地预览，勿提交。
- Windows 首次执行 `bash scripts/windows-tools.sh` 下载并校验指定版本的编译工具、WebView2 和 NSIS，需要 curl、unzip、dpkg-deb 和 sha256sum。运行 `npm run windows`，工具目录可用 `EXAMPASS_WIN_TOOLS` 指定。
- 发布前运行 `npm run version:set <新版本号>`，版本号使用主版本、次版本和修订号三段数字。命令会同步项目、锁文件、Android、Windows 和下载说明。Android 的 versionCode 只在升级时递增一次。首次设置新版本会在 `src/features/updates/releaseNotes.ts` 添加对应条目，请补充本次更新说明。运行 `npm run release` 执行单元测试、构建页面和双端安装包，核对内嵌页面，复制 HTML 并更新校验清单。单端调试命令不刷新完整发布清单。

### 手机独立验收包

为了让验收包不覆盖已有正式版或影响其学习数据，可在构建页面后使用 Android SDK（平台 36 亦可）：

```bash
npm run build
ANDROID_PLATFORM=android-36 EXAMPASS_PREVIEW=1 npm run android
```

生成 `release/ExamPass-0.5.11-android-preview.apk`，独立包名 `app.exampass.local.preview`，应用名称「ExamPass 验收版」。默认使用独立开发签名（`build/acceptance-preview.keystore`），可用 `EXAMPASS_KEYSTORE` 指向私有、持续保留的验收签名。签名文件不提交、不上传。每次预览采用递增时间戳 versionCode（可通过 `EXAMPASS_PREVIEW_CODE` 指定），同签名验收包可覆盖升级；原有正式版保持独立。验收版首次安装需重新配资料与 AI Key，正式版更新及发布流程不变。

### Android 高刷新率验收

在支持 90/120 Hz 的真机上，关闭省电模式并在系统显示设置中允许应用使用高刷新率。开启开发者选项的「显示刷新率」，进入 ExamPass 后滚动题目、资料库和首页，确认交互期间刷新率可回升到设备允许的高刷新率；静止后降频正常。对照 60 Hz 设备检查显示、点击和返回正常。刷新率请求是系统提示，不保证覆盖厂商按应用限帧、用户设置或温控策略。系统刷新率与 WebView 实际绘制 FPS 是两个指标。

浏览器测试可用 `CHROME=/path/to/chrome UI_TIMEOUT_MS=15000 npm run test:ui` 指定 Chromium 和超时，适合较慢的构建机器。
