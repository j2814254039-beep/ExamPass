# ExamPass 产品需求说明（中文版）

> **版本基线**：0.5.7（并补充 0.5.8 图片问答、0.5.9 默认人设），2026-12-26，基于 `775e27d`（0.5.6）及同次的按题保存 AI 解析改动（验收分支）。本文描述当前源码实现的功能与约束，不代表所有功能已在用户实际手机、所有文档及真实模型上完成验收。
> **配套**：[状态流转与源码阅读指南](state-flow-guide.md) · [源码目录导航](../src/README.md) · [原始产品需求](requirements.md)

## 1. 产品定位

ExamPass 是一个面向学生的**本地优先、AI 辅助的复习工具**。它把课件或试卷变成有出处的题库，记录练习情况，并帮助学生根据薄弱点复习。

最重要的主流程：

**导入资料 → 提取题目 → 核对并保存 → 配置练习 → 答题与反馈 → 查看记录及复习资料。**

核心原则：

- 原题优先，不能把编造的题目伪装为原题；参考答案、解析和资料出处可区分来源。
- 软件中的题库、作答、学习资料与设置主要保存在本机，无需注册 ExamPass 账户；不提供跨端云同步。
- AI 是可选的辅助能力，用户配置自己的接口和密钥；已有题库的离线练习不需要 AI。
- 保留有价值的部分结果，不因为无答案、无解析等非必要信息而整批丢弃完整原题。无答案题待判定，已有答案题正常判分。
- 消费透明：调用 AI 可产生费用，应用应防重复提交，显示请求用量及费用（无法精确计价时明确标识估算或未知）。
- 界面支持手机/桌面与不同主题；功能和数据规则不应因主题改变。

## 2. 用户与应用边界

| 角色 / 系统 | 责任 |
|---|---|
| 学生 | 选资料、配置学习范围、作答、核对题目、管理本地数据 |
| ExamPass | 文档解析、提示词构建、模型结果校验、练习状态管理、数据保存、主题与用户交互 |
| 用户配置的 AI 服务 | 接收有范围的请求，生成候选题、讲解、复习资料、判题、记忆摘要或向量 |
| Android / Windows 原生容器 | 承载同一套 Web 界面；提供原生请求、密钥或文件等设备能力 |
| 下载站 | 提供安装包、公开版本信息和累计下载量；不承载学习数据库 |

不是传统的前后端分离项目：**主要业务逻辑在 React + TypeScript 应用中运行。** 两个安装包复用同一个构建出的 HTML。模型服务与公开下载站不是 ExamPass 的业务后端。

## 3. 功能需求与源码追踪表

编号 M01–M15 是本阅读指南的模块索引，与旧版 R01–R20 的需求编号并存。点击文件路径可跳到代码。

### M01 — 应用启动、页面、题库选择

**用户需求**：启动后见到已有学习数据；新用户可体验引导。首页进入题库/章节，底栏可切换首页、练习、记录、资料库、助手、收藏，另有设置、导入、核对、题库管理、刷题设置和完成页。

**重要规则**：引导演示数据与持久学习数据分开；离开当前页面不等于删除学习进度；题目出处允许跳至资料并返回原位置。没有题库时可以导入或主动恢复示例，不自动重建用户删除的示例。

| 入口 | 实现 |
|---|---|
| 应用编排 | [App.tsx](../src/app/App.tsx)、[AppShell.tsx](../src/app/AppShell.tsx)、[StudyPages.tsx](../src/app/StudyPages.tsx)、[AppDialogs.tsx](../src/app/AppDialogs.tsx) |
| 数据与页面 | [useAppData.ts](../src/app/useAppData.ts) / `update`、`edit`；[useNavigation.ts](../src/app/useNavigation.ts) / `PageView`、`navigate` |
| 引导、首页 | [useTour.ts](../src/app/useTour.ts)、[QuickStart.tsx](../src/features/home/QuickStart.tsx)、[HomeView.tsx](../src/features/home/HomeView.tsx) |

验收思路：开始一轮、离开练习、再返回；进度与当前题仍存在。参考 [flow-browser.mjs](../tests/flow-browser.mjs)。

### M02 — 文件导入与文字提取

**用户需求**：选择文件/文件夹、拖拽、粘贴资料，支持 DOCX、PPTX、文字型 PDF、TXT、MD；图片需明确开启 OCR。可预览/排除资料页，看到各文件进度。成功读入提示约 4.5 秒消失，未成功不显示成功。

**规则**：读文件和 AI 出题是两个步骤；普通文档读取不产生模型费用。每份文件限制 40 MB（图片 OCR 15 MB）；扫描型 PDF 不等于已经做 OCR，旧版 .doc/.ppt 不属于支持格式。Word 一级数字自动编号按定义恢复，题目及末尾答案表使用独立编号；不是对所有复杂 Word 多级列表的承诺。

| 入口 | 实现 |
|---|---|
| 交互 | [ImportView.tsx](../src/features/import/ImportView.tsx) / `ingest`、`flattenPages`、`togglePage` |
| 文件选择/解码 | [picker.ts](../src/features/import/picker.ts) / `readDocuments`；[files.ts](../src/features/import/files.ts) / `readFile`、`officePages` |
| 提示 | [ImportReadToast.tsx](../src/features/import/ImportReadToast.tsx)，由 App 层监听 `import-read` |

测试：[files.test.mjs](../tests/files.test.mjs)、[docx-numbering-browser.mjs](../tests/docx-numbering-browser.mjs)。

### M03 — 题目识别与出题任务

**用户需求**：三种模式任选：
1. 只提取原题（默认），不新编。
2. 补充非原题，先保留完整原题，再按目标数与资料依据补题。
3. 按模板风格新编，有独立学习资料时模板仅提供风格。

用户可开启“为无答案原题生成 AI 参考答案”。支持一次合并调用（不超过 40,000 字）或逐文件处理（默认最多三路）。文件分段需尽量保持题干与答案表关联；逐文件模式可先规划章节、复查零题文件，再归并章节/生成笔记。停止剩余任务、重试、核对、保存或合并到已有题库。另提供不调用 AI 的本地提取。

**不能误解**：合并模式只有一次出题调用，不自动转成多文件。逐文件模式可能产生大纲、二次提取等额外调用。只提原题的约束贯穿所有重试。候选题和实际通过校验的题数不一定一致。

| 实现环节 | 文件与符号 |
|---|---|
| 用户设置 | [ImportView.tsx](../src/features/import/ImportView.tsx) / `importInput`、`submitAI`、`runLocal` |
| 拆分/提示词/合并 | [batch.ts](../src/features/import/batch.ts) / `Plan`、`Job`、`prepare`、`instruction`、`checkBatch`、`combine`；[出题规则](deepseek.md) |
| 请求与调度 | [ai.ts](../src/features/ai/ai.ts) / `processJob`；[tasks.ts](../src/features/import/tasks.ts) / `createTaskManager`、`runConcurrent`、`buildBankFromTask` |
| 进度与入库 | [TaskDock.tsx](../src/features/import/TaskDock.tsx)、[useImportTasks.ts](../src/features/import/useImportTasks.ts) / `saveBank` |
| 校验/离线提取 | [quiz.ts](../src/core/quiz.ts) / `validate`、`problem`、`localExtract` |

校验原则：题干和题型、原题来源、出处、选项、答案结构仍然严格核对。允许完整无答案原题（`answer.origin = missing`）；有效题目没有解析时也能保存，解析为空，按需追问。无可信内容不建空题库。问答题的有效评分标准仍有独立校验要求。

相关测试：[combined.test.mjs](../tests/combined.test.mjs)、[tasks.test.mjs](../tests/tasks.test.mjs)、[import-diagnostics.test.mjs](../tests/import-diagnostics.test.mjs)、[import-optional-explanation-browser.mjs](../tests/import-optional-explanation-browser.mjs)。

### M04 — 题库、修改、去重与合并

**用户需求**：按题库和章节管理资料；修改章节归属、补答案、删除题目、收藏、错题管理，合并新旧题库。

**规则**：先做本地确定性重复判定，可由用户主动启用 AI 查重。合并保留既有练习记录，重新映射资料页 ID 和引用；不能因新题覆盖用户的旧作答。删除/重置是明确的用户操作。

- [BankManageView.tsx](../src/features/banks/BankManageView.tsx)、[FavoritesView.tsx](../src/features/banks/FavoritesView.tsx)
- [merge.ts](../src/features/banks/merge.ts) / `mergeBank`；[dedupe.ts](../src/features/banks/dedupe.ts)、[DuplicateReview.tsx](../src/features/banks/DuplicateReview.tsx)
- [quiz.ts](../src/core/quiz.ts) / `manualAnswer`、`sectionOf`、`citations`。

### M05 — 练习配置、抽题与单轮状态

**用户需求**：按章节、题型、来源、已做情况筛选；顺序、随机、均衡抽题；预设或自定义题量（也可全部）。一轮完结后可重练错题、在同章继续下一批或主动切至下一章。

**规则**：目标量大于候选数量，取候选实际数量，不重复凑数。新题优先模式先选未做题，之后补符合条件的错题；同章连续批次按 UID 排除已做题，保留原筛选及数量。

- [PracticeSetupView.tsx](../src/features/practice/PracticeSetupView.tsx)
- [session.ts](../src/features/practice/session.ts) / `SessionConfig`、`filterPool`、`pickSessionIds`、`nextChapterBatch`
- [useStudy.ts](../src/app/useStudy.ts) / `begin`；[progress.ts](../src/features/practice/progress.ts) / `newRun`

### M06 — 答题、判题、题内 AI 和错题

**用户需求**：六类题（单选、多选、判断、填空、问答、配对），可切换即时判题；不会可以加入错题，跳过可继续练习；题目下方可查看答案/解析、问 AI、收藏、笔记及出处；无解析题在提交后可主动点击生成 AI 解析并保存到题目，作答反馈单独显示。

**规则**：单选、判断在有答案且即时判题开启时点击即提交；有标准答案的客观题由本机判分；填空支持严格、忽略大小写、仅首字母大小写差异。问答或无标准答案题依配置进入 AI 判定、自行核对或待判定。AI 未判定不冒充错题。已经提交的题不重复提交，显式重做例外。提交前的题内 AI 应提示思路，不提前提供答案。

| 实现 | 文件 |
|---|---|
| 画面 | [PracticeView.tsx](../src/features/practice/PracticeView.tsx)、[AnswerFields.tsx](../src/features/practice/AnswerFields.tsx)、[AnswerControls.tsx](../src/features/practice/AnswerControls.tsx)、[AnswerFeedback.tsx](../src/features/practice/AnswerFeedback.tsx)、[AnswerSheet.tsx](../src/features/practice/AnswerSheet.tsx) |
| 状态、判分 | [currentQuestion.ts](../src/features/practice/currentQuestion.ts)、[usePractice.ts](../src/features/practice/usePractice.ts)、[quiz.ts](../src/core/quiz.ts) / `correctAnswer`、`gradeResult`；[ai.ts](../src/features/ai/ai.ts) / `grade` |
| AI 对话 | [Panels.tsx](../src/shared/Panels.tsx) / `Tutor`；[ai.ts](../src/features/ai/ai.ts) / `ask`、`generateQuestionExplanation`；[questionExplanation.ts](../src/features/practice/questionExplanation.ts) / `saveGeneratedExplanation` |
| 记录 | [progress.ts](../src/features/practice/progress.ts) / `record`、`summary`；[useQuestionTimer.ts](../src/features/practice/useQuestionTimer.ts) |

### M07 — 学习记录与可视化

**用户需求**：查看题库/章节进度、轮次报告、正确率、错题、学习趋势、每日练习量、时间筛选；完成页面提供重新练习与 AI 学习总结。

**统计口径**：待判定计入已作答但不计入正确率分母；错题本是独立标记，不等于最近一次作答必错。单轮与累计数据不同，不能直接混用。

源码：[StudyViews.tsx](../src/features/practice/StudyViews.tsx)、[HistoryCharts.tsx](../src/features/practice/HistoryCharts.tsx)、[historyCharts.ts](../src/features/practice/historyCharts.ts)、[progress.ts](../src/features/practice/progress.ts)、[StudyAiPanel.tsx](../src/features/ai/StudyAiPanel.tsx)。测试：[round-result-browser.mjs](../tests/round-result-browser.mjs)。

### M08 — 资料库、章节笔记、知识图与阅读

**用户需求**：独立导入资料，按章节查看原文与关联出处；AI 可生成章节→知识点→细分要点的总结，列定义、实际例子、重点和易错点。知识图可展开/折叠、变换视图、缩放、定位正文；支持检索、分页跳转、阅读样式、选中文本标注及笔记。

**规则**：资料引用必须来自对应页。长内容分段，以 Markdown 和代码块展示，代码与普通文字应区别。资料生成失败不应影响已经保存的题库；图是笔记的视图，不是另一个独立知识数据库。

- [MaterialsView.tsx](../src/features/materials/MaterialsView.tsx) / `ingest`、`runGenerateNotes`、`toggleChapter`
- [ChapterKnowledgeMap.tsx](../src/features/materials/ChapterKnowledgeMap.tsx)、[MindMap.tsx](../src/features/materials/MindMap.tsx)、[mapLayout.ts](../src/features/materials/mapLayout.ts)
- [ai.ts](../src/features/ai/ai.ts) / `generateChapterNotes`；[batch.ts](../src/features/import/batch.ts) / `chapterNote`
- [Reading.tsx](../src/features/reading/Reading.tsx)、[Annotations.tsx](../src/features/reading/Annotations.tsx)、[PagedStudyText.tsx](../src/features/reading/PagedStudyText.tsx)、[readingPages.ts](../src/features/reading/readingPages.ts)
- [MarkdownText.tsx](../src/shared/MarkdownText.tsx)、[markdown.ts](../src/shared/markdown.ts)、[proseLayout.ts](../src/shared/proseLayout.ts)。

### M09 — AI 助手、资料问答与学习总结

**用户需求**：独立助手会话、本题追问、针对资料提问、学习总结、复制上下文、继续回答。对话按范围区分，切页后仍保留运行状态，不因重挂载发起重复请求。

**规则**：资料问答根据选段控制上下文、使用当前回复长度设置；仅该用途允许保留达到输出上限的可读部分并手动续写。学习总结根据已有学习记录，不编造统计。题目解析是题目级生成结果，区别于单次追问；生成后写回题库，并保留本次费用关联。0.5.8 增加可选的图片附件（上传、Android 拍照、预览、移除、压缩、每次最多 3 张），用户点击发送才传给支持图像输入的模型。图片和文字属于同一次请求；最近 3 张历史/新图片可能随对话发送，计算输入 Token。助手完整会话与题内对话（含压缩图片）可持久化；资料问答与学习总结的临时结果保留到本次应用会话结束。

- [AssistantView.tsx](../src/features/ai/AssistantView.tsx) / `useAssistantRequests`、`send`
- [StudyAiPanel.tsx](../src/features/ai/StudyAiPanel.tsx) / `run`；[studyContext.ts](../src/features/ai/studyContext.ts)、[studyPrompt.ts](../src/features/ai/studyPrompt.ts)、[questionContext.ts](../src/features/ai/questionContext.ts)
- [ai.ts](../src/features/ai/ai.ts) / `chatWithAssistant`、`studyContextAsk`、`ask`
- [requestState.ts](../src/features/ai/requestState.ts)、[useAiRequest.ts](../src/features/ai/useAiRequest.ts)、[completion.ts](../src/features/ai/completion.ts)。
- 图片：[ChatImagePicker.tsx](../src/features/ai/ChatImagePicker.tsx)、[chatImages.ts](../src/features/ai/chatImages.ts)；Android 相机由 [MainActivity.java](../android/MainActivity.java) 的临时文件 Provider 与系统相机交互。

### M10 — AI 配置、人设、讲解偏好与全局记忆

**用户需求**：配置 API 地址、模型、密钥配置槽、采样参数及资料回复长度；人设（默认开启、可关闭）与讲解偏好分开。角色主题提供默认人设，用户自己写的优先，不因换主题丢失。对话类请求可产生简短记忆摘要及实际提问线索；大批量导入、章节笔记和归类只在完成时记一条概要。用户画像不仅含学习目标/薄弱点，还含提问方式、习惯、兴趣、回答及总结偏好；明确或反复出现的证据才归纳，手动字段优先。支持管理、整理及三种记忆模式。

| 模式 | 行为 |
|---|---|
| 普通文本 text | 本机检索文本记忆，不请求向量 |
| 双库混合 hybrid | 文本与兼容向量联合检索，新增记忆先存文本，再尝试向量；开启不批量重建旧记忆 |
| 完全向量 vector | 确认迁移、验证全部成功后切换；向量不可用时依赖记忆的对话请求不能直接回退文字 |

向量模型可配置（界面有千问推荐），实际免费额度取决于服务商当期账户政策。不要把文本助手对话、向量库和模型本身混为一谈。记忆均为本机保存的简短内容与索引，不是训练模型。

- [SettingsView.tsx](../src/features/settings/SettingsView.tsx)、[Panels.tsx](../src/shared/Panels.tsx) / `Settings`、`KeyForm`
- [themePersona.ts](../src/features/ai/themePersona.ts) / `resolvePersona`；[TutorTemplateSettings.tsx](../src/features/settings/TutorTemplateSettings.tsx)
- [GlobalMemorySettings.tsx](../src/features/ai/GlobalMemorySettings.tsx)、[globalMemory.ts](../src/features/ai/globalMemory.ts)、[memoryRuntime.ts](../src/features/ai/memoryRuntime.ts)、[assistant.ts](../src/features/ai/assistant.ts)、[ai.ts](../src/features/ai/ai.ts)。
- [专门说明](ai-memory.md)及[请求状态约定](ai-requests.md)。

### M11 — 单词查询

**用户需求**：选中英文或者输入单词查询内置词典；若找不到，可显式让 AI 解释并收录到本地词库。

**规则**：词条命中时可离线查词；AI 不确认词义时不收录，不自动花费额度。词条扩充进入备份，可在之后重复使用。

源码：[WordLookup.tsx](../src/features/dictionary/WordLookup.tsx)、[dictionary.ts](../src/features/dictionary/dictionary.ts)、[ai.ts](../src/features/ai/ai.ts) / `lookupMissingWord`、`lookupWord`；[词典说明](dictionary.md)。

### M12 — AI 消费与日志

**用户需求**：显示各次回复消费、题库及总消费，可复制/导出诊断日志。费用没有提供计费数据时不伪造精确金额。

**规则**：用量记录（请求中、已返回、失败等）与诊断日志（success、partial、error）不同。HTTP 200 不代表通过业务校验；出题日志记录候选与通过数量。失败调用也可能实际产生 Token，不能假设免费。诊断日志不保存密钥、原始请求体或正文，最多保留 100 条。

源码：[usage.ts](../src/features/usage/usage.ts) / `beginUsage`、`measure`、`updateUsage`、`summarize`、`accountOf`；[UsageView.tsx](../src/features/usage/UsageView.tsx)；[diagnostics.ts](../src/features/ai/diagnostics.ts)；[DiagnosticsPanel.tsx](../src/features/settings/DiagnosticsPanel.tsx)。

### M13 — 本地存储与迁移、导出备份

**用户需求**：重启保留题库、资料、练习、设置和长期记忆；支持 JSON 备份和恢复。安装升级应尽量保留同一应用的数据。

**规则**：应用主要数据放在 IndexedDB，记忆的文字和向量使用独立 object store；设备配置与日志等另有 localStorage；保存密钥与普通学习备份分开。后台未保存的任务和临时 AI 请求不等于持久业务数据，退出应用并不自动恢复。原 APK 签名、应用 ID 与 Android versionCode 匹配才可能覆盖升级；先备份，不依靠换包名迁移。

- [storage.ts](../src/core/storage.ts) / `restore`、`migrateData`、`exportBackupJson`、`parseBackupJson`；[backup.ts](../src/core/backup.ts) / `saveBackupFile`；[device.ts](../src/core/device.ts)
- [AndroidManifest.xml](../android/AndroidManifest.xml)、[MainActivity.java](../android/MainActivity.java)、[ExamPass.cs](../windows/ExamPass.cs)。
- [backup-browser.mjs](../tests/backup-browser.mjs)。

### M14 — 主题、响应式与动效

**用户需求**：常规主题、隐藏命运石之门明/暗主题；角色贴纸、启动/主题转换/加载反馈；支持减少装饰。不同主题下文章、代码、按钮应具备可读对比度，移动端不横向溢出。

**规则**：样式不改变业务，尽量使用 CSS 主题变量（`--paper`、`--ink`、`--accent`、`--mint`、`--green` 等），避免硬编码白底与浅色文字撞色。用户希望 90Hz 体验，但真实手机帧率不是静态代码就能保证。

源码：[Artwork.tsx](../src/themes/Artwork.tsx)、[LabMeter.tsx](../src/themes/LabMeter.tsx)、[Motion.tsx](../src/themes/Motion.tsx)、[theme-system.css](../src/themes/theme-system.css)、[lab.css](../src/themes/lab.css)、[theme-polish.css](../src/themes/theme-polish.css)、[responsive.css](../src/app/responsive.css)；素材 `src/art/`。测试：[lab-browser.mjs](../tests/lab-browser.mjs)、[chat-width-browser.mjs](../tests/chat-width-browser.mjs)。

### M15 — 更新检查、公告、发布与下载

**用户需求**：安装后启动检查新版本，设置内可手动检查、看更新日志；公告可以本次关闭或当前版本不再显示。提供 Android 与 Windows 安装包和下载页面。用户明确取消日活统计，仅保留下载次数。

**规则**：更新检查只读公开 version.json；更新失败不影响离线练习。下载安装实际上是新包安装，不是服务端替换手机程序。部署脚本保留旧版本文件和服务器 downloads.txt，下载量通过 Nginx 日志与定时统计，不新增独立监听服务。

源码：[updates.ts](../src/features/updates/updates.ts)、[UpdateNotice.tsx](../src/features/updates/UpdateNotice.tsx)、[releaseNotes.ts](../src/features/updates/releaseNotes.ts)；[build.mjs](../scripts/build.mjs)、[version-set.mjs](../scripts/version-set.mjs)、[release.sh](../scripts/release.sh)、[download.mjs](../scripts/download.mjs)、[deploy-download.py](../scripts/deploy-download.py)、`scripts/download-counter/`。[部署说明](deploy.md)。

## 4. 非功能需求与当前边界

| 方面 | 合格条件 / 当前限制 |
|---|---|
| 稳定性 | 异常文件报告具体失败原因，合格题仍可使用；应用层锁定进行中的任务，对重复提交不应再次扣费 |
| 可验证性 | 原题与资料引用可查；AI 结果须按本机规则检验，不将模型返回直接当成可靠题库 |
| 可用性 | 320–430 px 手机宽度优先，代码块局部横向滚动，长回复可纵向滚动，主题文本可读 |
| 隐私 | 本地优先，不等于完全无联网：用户启动 AI 操作会发送范围内资料、提问或记忆摘要；开启图片 OCR、向量化、自动整理可能额外联网 |
| 兼容性 | 双端安装、备份、版本迁移需用真实设备验证；模型支持/返回质量与所配接口有关 |
| 容量 | 大文件、长上下文和超长输出有上限；后台任务仅应用会话内保持，不是联网服务器常驻任务 |
| 发布 | APK、EXE 和下载页需经过打包验证；GitHub/Gitee 发布与本人服务器部署是不同步骤 |

## 5. 如何用本文阅读代码

先不要背目录，而要问：**现在用户点了什么？变了哪个状态对象？谁把它保存下来？**

- 今天先 M02、M03、M04；读懂一次文件从 File 变成 Page、Question、Bank。
- 下一步 M05、M06、M07；读懂 Bank、Run、Entry、Attempt、Round 的关系。
- 最后 M09、M10、M12；读懂 AI 的请求状态、记忆和诊断。
- 其他功能等用到再查：M08 阅读资料、M11 字典、M13 备份、M14 样式、M15 发版。

具体调用路径、状态表、流程图及建议的断点位置见 [状态流转与源码阅读指南](state-flow-guide.md)。

## 0.5.10：单题重录与题面格式

- `features/practice/QuestionReimport.tsx`：练习题顶部入口，原索引缺失则禁用；输入可选要求，调用 `ai.ts/reimportQuestion`，状态按题目身份保存。
- 状态：原题 → 输入要求 → 请求中（禁止重复）→ 候选校验 → 原新题对照 → 保留原题 / 确认替换。失败保留原题。`questionReimport.ts` 校验引用与题型，确认时再检查题目身份及资料；保留历史，实际题面或答案变化时重置本次作答。
- `core/questionDisplay.ts`：AI 在原始 stem、options、left 之外可提交 display。只接受可还原原文的代码围栏、行内代码、数学公式标记；原文、答案与引用不受展示字段影响。非法展示回退原文。题面渲染沿用主题 Markdown 样式。

## 0.5.11 原题核对、场次和局部章节整理

- AI 优先录入题面、代码、答案及原有解析。原题和补充模式在本机核对有明确答案的内容，不追加请求。补充要求可能限定范围时，额外原题只进入核对提示。模板仿题不补原题。
- 旧题库可在「管理题库 → 检查漏题」预览并确认追加。已有题目的位置、作答、收藏和笔记保留。格式不明、跨页或答案冲突的资料仍需核对。
- 「记录」汇总各题库的未完成场次，按原题序、位置和草稿继续。每个题库保留一个进行中的场次。重刷时先确认，已提交历史保留。新场次保存题目成员及顺序，旧记录仅能重刷可对应的现存题目。场次每页显示 20 条。
- 错题本可组合筛选关键词、章节、题型与来源，按筛选结果开练。
- 「资料库 → 整理范围」可勾选一章或多章。按所选章节请求，保留未选和生成失败章节的旧笔记。章节关键词来自正文，缺省时使用已有强调短语和简短标题，独立于手动标注。
- 恢复备份前核对文件、题库和题目数量，确认后才覆盖本机数据。API Key 与自定义字体文件不随备份迁移。
