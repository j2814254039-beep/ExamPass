# ExamPass 0.4.0 试用与构建

[项目首页](../README.md) · [产品需求](requirements.md) · [验收场景](acceptance.md)

## 安装与升级

| 设备 | 本机构建产物 | 使用方式 |
| --- | --- | --- |
| Android | `release/ExamPass-0.4.0-android.apk` | Android 8 及以上，需要较新的系统 WebView。使用本地预览签名，覆盖安装需保留同一签名。 |
| Windows x64 | `release/ExamPass-0.4.0-windows-x64.exe` | 当前用户安装，依赖 .NET Framework 4.8 和 Edge WebView2 运行时。安装包未做商业代码签名。 |
| 免安装 | `release/ExamPass.html` | 用较新的 Chrome 或 Edge 打开。与 `dist/ExamPass.html` 内容相同。 |

本版继续使用原应用标识与本地数据库。更新前请保留旧版数据和签名。浏览器移动文件、换浏览器或清除站点数据可能导致原进度不可见。本机三个版本不互相同步。浏览器预览仅在当前页面会话保留密钥，网络策略只允许访问 `https://api.deepseek.com`，跨域请求仍可能受浏览器限制。安装版通过 Android Keystore 或 Windows DPAPI 保护密钥。Windows 卸载会清除密钥，保留本地题库和练习数据。

完整发布由 `npm run release` 一次生成，`release/SHA256SUMS.txt` 列出本版两个安装包和一份 HTML 的 SHA-256。Linux 下可进入 `release` 执行 `sha256sum -c SHA256SUMS.txt`。Windows 下用 PowerShell 执行 `Get-FileHash .\ExamPass-0.4.0-windows-x64.exe -Algorithm SHA256` 并与清单对应项比较。

## 分享下载页

本地构建会生成 `release/download-0.4.0/` 以及 `release/ExamPass-0.4.0-download-page.zip`。包内只有下载页、APK 和 EXE，不含用户资料、密钥和签名私钥。保留这三个文件的相对位置。构建不会发布到公网。

可由发布者登录 [Cloudflare Pages 直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)，在控制台创建项目并上传这个 ZIP，部署后将生成的网址发给同学。收件人只需浏览器。也可解压后放在已有静态网站的同一目录。

## 初次设置与费用

- 新手引导可随时跳过，在首页或设置里重看。点「配置 API」可以直接跟着图解配置，也可跳过配置继续导入。点「API是什么，要怎么获得？」可切换手机和电脑图解。手机先打开左上角菜单，电脑直接查看侧栏。也可直达 [DeepSeek 密钥页](https://platform.deepseek.com/api_keys)。创建时必须立即复制，关掉窗口后不能重新查看完整密钥。请使用密码管理器保存。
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

## 验证范围

| 范围 | 0.4.0 的检查 |
| --- | --- |
| 核心逻辑 | 28 项检查覆盖消费统计、题目来源、题型、去重、评分、抽题、模板隔离、并发和重试。模拟 HTTP 请求，分别核对合并模式成功、空结果、越界返回、网络失败和手动重试的请求数。 |
| 浏览器 | 在 320 至 1366 像素宽度检查布局。抽查四套主题的操作按钮文字，默认和悬停时与底色的对比度均达到 4.5∶1。验证 44 张主题图片、10 张引导图、跳过与重看、删除与恢复、消费明细、显示开关、专注模式、首页、题内追问、资料库、题库管理、导入、模板、保存与重载。超长合并资料不会自动切换或发送。 |
| Android | Android 17 模拟器断网从 0.3.1 覆盖安装，首题收藏和未提交选项保留。检查删除最后一个题库、设置和图解翻页。未在实体设备上测试。 |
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
- 发布前同步 `package.json`、锁文件和两端版本信息，递增 Android 的 versionCode。运行 `npm run release` 执行单元测试、构建页面和双端安装包，核对内嵌页面，复制 HTML 并更新校验清单。单端调试命令不刷新完整发布清单。
