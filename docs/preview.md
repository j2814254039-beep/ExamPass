# ExamPass 0.1.0 试用与构建

[项目首页](../README.md) · [产品需求](requirements.md) · [验收场景](acceptance.md)

## 选择版本

| 设备 | 本机构建产物 | 使用方式 |
| --- | --- | --- |
| Android | `release/ExamPass-0.1.0-android.apk` | 本地预览签名，最低 Android 8，需较新的系统 WebView。以后覆盖安装须保留同一签名。 |
| Windows x64 | `release/ExamPass-0.1.0-windows-x64.exe` | 面向当前用户安装，依赖 .NET Framework 4.8 和 Edge WebView2 运行时。安装包未做商业代码签名。 |
| 免安装 | `dist/ExamPass.html` | 用较新的 Chrome 或 Edge 打开。浏览器可能限制跨域 AI 请求，建议用安装版验证 AI。 |

各版本独立保存练习记录。浏览器预览使用当前文件所在的浏览器存储，移动文件或清除站点数据可能导致进度不可见。预览版只在本次打开时保留密钥。Android 和 Windows 安装版分别通过 Android Keystore 和 Windows DPAPI 保护密钥。Windows 卸载时清除密钥，保留本地题库和练习数据。

## 使用自己的课件

- 支持 PPTX、文字版 PDF、DOCX、TXT 和 Markdown，单文件最多 40 MB，PDF 最多 500 页。导入后先核对片段，取消勾选不需要的页面。单次 AI 任务最多选 4 万字。
- 在本机设置中填入自己的密钥，选择「使用 DeepSeek 提取原题」。只有开启「允许补充非原题」才会请求补题。预览核对后保存，原文以导入时的文字片段为准。当前不还原版面、图片、复杂公式，也没有扫描件 OCR。
- 点「问 AI」可以围绕当前题目追问。讲解偏好、可编辑的学习备忘在设置中管理，备忘默认关闭。问答题未得满分时先收进错题本，可手动标记掌握。填空按顺序匹配答案，以文字解析为准。
- 本版用 [DeepSeek Chat Completions](https://api-docs.deepseek.com/zh-cn/) 的 `deepseek-flash`。密钥仅用于鉴权。AI 结果需要核对，特别是答案跨页、图表、否定词和未给标准答案的题。待核对项在导入预览显示，暂不支持手动修题或独立的无资料出题模式。

## 验证记录

| 测试范围 | 本版结果 |
| --- | --- |
| 核心逻辑 | 7 个自动化用例通过，涵盖来源与选项、去重、解析、判分、请求范围和密钥错误。 |
| 浏览器 | 测过桌面与手机宽度、查原文、收藏、重练、重载、离线导入、模拟 AI 调用。离线场景没有检测到页面 HTTP 请求。 |
| Android | 在 Android 17 模拟器安装并启动，实测答题、文字解析、回看题干和答案页、覆盖安装保留作答，以及题目标签快捷入口。 |
| Windows | 完成编译、安装包完整性检查和内嵌资源比对。尚未在 Windows 上实际运行。 |
| AI 与网络 | 测试使用模拟回复。真实密钥、长课件质量及系统 WebView 的网络行为仍需在目标设备上复核。 |

## 从源码构建

开发机为 Linux x64，使用 Node.js 26、npm、JDK 25、Android SDK 和 Chrome。安装构建依赖需要联网，应用的离线练习不需要本地服务器。

```bash
npm ci
npm test
npm run build
npm run test:ui
```

测试默认从 `/usr/bin/google-chrome` 启动隔离浏览器，可用 `CHROME` 指定路径。桌面和手机截图输出到 `release`。移动与桌面安装包共用 `dist/index.html`，修改界面后先重新执行 `npm run build`。

- **Android**。配置 `ANDROID_HOME`，安装 Android SDK 平台 37.0 及 Build Tools 36.0.0 后执行 `npm run android`。可通过 `ANDROID_PLATFORM` 和 `ANDROID_TOOLS` 指定其他已安装目录名。预览签名位于 `build/preview.keystore`，仅供本地试用，勿提交或用于正式发布。
- **Windows**。先执行 `bash scripts/windows-tools.sh` 下载并校验固定版本的微软编译工具、WebView2 和 NSIS，随后执行 `npm run windows`。工具目录可用 `EXAMPASS_WIN_TOOLS` 指定。构建脚本需要 curl、unzip、dpkg-deb 和 sha256sum。
