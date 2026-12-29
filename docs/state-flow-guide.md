# ExamPass 状态流转与代码模块流转指南

本文按 0.5.21 的功能和分层后的源码编写。应用使用 React 与 TypeScript，网页、Android 和 Windows 共用一套界面。文中目录以 `src/` 为起点，文件名可点击跳转。

## 要改什么，先看哪里

| 任务 | 界面入口 | 状态和业务逻辑 | 数据或请求 |
| --- | --- | --- | --- |
| 调整导航和返回路径 | [AppShell](../src/app/AppShell.tsx) | [useNavigation](../src/hooks/useNavigation.ts) | [页面与弹窗类型](../src/type/app.ts) |
| 导入课件、调整选页 | [ImportView](../src/pages/ImportView.tsx) · [ImportSourceFiles](../src/components/import/ImportSourceFiles.tsx) | [useImportFiles](../src/hooks/useImportFiles.ts) · [documents](../src/features/import/documents.ts) | [导入类型](../src/type/import.ts) · [图片识别](../src/api/images.ts) |
| 修改出题、核对答案、处理漏题 | [ReviewView](../src/pages/ReviewView.tsx) · [TaskDock](../src/components/import/TaskDock.tsx) | [任务调度](../src/features/import/tasks.ts) · [补答](../src/features/import/answers.ts) | [出题请求](../src/api/questions.ts) · [原题提示词](../src/features/ai/extractionRules.txt) |
| 调整题库管理和错题筛选 | [BankManageView](../src/pages/BankManageView.tsx) · [BankFilterBar](../src/components/banks/BankFilterBar.tsx) | [分类整理](../src/hooks/useBankOrganization.ts) · [题库编辑](../src/features/banks/edit.ts) | [题库类型](../src/type/banks.ts) · [章节请求](../src/api/chapters.ts) |
| 修改练习、解析和历史记录 | [PracticeView](../src/pages/PracticeView.tsx) · [LearningHistory](../src/pages/LearningHistory.tsx) · [RoundDetail](../src/pages/RoundDetail.tsx) | [usePractice](../src/hooks/usePractice.ts) · [答题进度](../src/features/practice/progress.ts) | [练习类型](../src/type/practice.ts) · [问答与判题](../src/api/study.ts) |
| 修改资料库目录、原文和章节 | [MaterialsView](../src/pages/MaterialsView.tsx) · [ChapterList](../src/components/materials/ChapterList.tsx) | [目录和检索](../src/hooks/useMaterialCatalog.ts) · [局部整理](../src/hooks/useChapterGeneration.ts) | [资料类型](../src/type/materials.ts) · [章节请求](../src/api/chapters.ts) |
| 修改助手、图片和记忆 | [AssistantView](../src/pages/AssistantView.tsx) · [ChatImagePicker](../src/components/ai/ChatImagePicker.tsx) | [会话](../src/hooks/useAssistantChat.ts) · [跨页面请求](../src/hooks/useAssistantRequests.ts) | [助手](../src/api/assistant.ts) · [记忆管理](../src/api/memory.ts) · [向量](../src/api/embedding.ts) |
| 修改模型配置或备份 | [SettingsView](../src/pages/SettingsView.tsx) · [模型](../src/components/settings/ModelSettings.tsx) · [备份](../src/components/settings/BackupSettings.tsx) | [渠道切换](../src/hooks/useAiProfiles.ts) · [持久化](../src/core/storage.ts) | [连接配置](../src/api/config.ts) · [模型列表](../src/api/models.ts) |
| 检查更新 | [更新提示](../src/components/updates/UpdateNotice.tsx) | [useUpdates](../src/hooks/useUpdates.ts) · [版本比较](../src/features/updates/updates.ts) | [版本请求](../src/api/updates.ts) |
| 全局修改分页 | [Pagination](../src/components/common/Pagination.tsx) | [翻页状态](../src/hooks/usePage.ts) · [页码计算](../src/features/practice/pagination.ts) | [分页类型](../src/type/practice.ts) |

第一次读代码，可以从 [App](../src/app/App.tsx) 看页面是怎样挂载的，然后挑上表中的一行，从左到右跟一次点击。只想调整某一块界面时，直接打开它对应的组件。

---

## 1. 技术栈清单（学习与维护速查）

| 层次 | 技术 / 依赖 | 在本项目中的具体用途 | 关键入口 |
| --- | --- | --- | --- |
| **前端框架与语言** | React `19.2` + TypeScript `5.9`（严格类型检查 `tsc --noEmit`） | 组件化 UI、Hooks 编排、`useSyncExternalStore` 订阅全局 AI 请求锁与用量状态 | [App.tsx](../src/app/App.tsx)、[quiz.ts](../src/core/quiz.ts) |
| **样式与主题系统** | 原生 CSS 变量 + 分层样式表（无 Tailwind/组件库） | 多主题（晴空/樱花/星夜/漫画/极简黑白/命运石之门）、响应式布局、阅读字号/深浅/配色变量 | `src/themes/*.css`、[build.mjs](../scripts/build.mjs) |
| **图标与可视化** | `lucide-react` `0.577` + `d3-hierarchy` `3.1` + 原生 SVG | 界面图标、章节知识导图/思维导图布局、练习历史趋势图 | [ChapterKnowledgeMap.tsx](../src/components/materials/ChapterKnowledgeMap.tsx)、[HistoryCharts.tsx](../src/components/practice/HistoryCharts.tsx) |
| **本地文件解析** | `pdfjs-dist` `5.4`（内嵌 worker 与 CMap）+ `fflate` `0.8` + `cfb` `1.2` | 离线解析 PDF、解压解析 DOCX/PPTX XML（含自动编号与表格）、ZIP 打包下载页与备份。PPT（PowerPoint 97-2003）和 PPTX 单文件最多 40 MB，均在本地逐页提取文字，幻灯片中的图片不会自动 OCR。 | [files.ts](../src/features/import/files.ts)、[ppt.ts](../src/features/import/ppt.ts)、[picker.ts](../src/features/import/picker.ts) |
| **离线词典** | ECDICT 精简词表（gzip 压缩内嵌 `ecdict.tsv.gz`） | 阅读区划词查词优先本地命中；未命中才允许用户手动点 AI 补全并收录 | [dictionary.ts](../src/features/dictionary/dictionary.ts)、[WordLookup.tsx](../src/components/dictionary/WordLookup.tsx) |
| **富文本与公式渲染** | 自研轻量化 Markdown / 代码围栏 / 公式展示器 | 渲染解析、助手回复、章节总结的标题、列表、表格、引用块、代码块与公式 | [markdown.ts](../src/shared/markdown.ts)、[MarkdownText.tsx](../src/components/common/MarkdownText.tsx) |
| **AI 接口与多模态** | OpenAI 兼容 HTTP API（默认 DeepSeek `deepseek-flash`） | 出题/复查/去重、单题重导、解析生成、答疑追问、站内助手、图片附件压缩直传、记忆整理与 Embeddings 向量检索 | [request.ts](../src/api/request.ts)、[chatImages.ts](../src/features/ai/chatImages.ts)、[extractionRules.txt](../src/features/ai/extractionRules.txt) |
| **状态与本地持久化** | IndexedDB（`exampass`）+ `localStorage` 配置快照 + JSON 备份 | 多 store 事务存储学习数据、文字/向量记忆、自定义字体二进制；升级自动迁移；JSON 备份导出/导入 | [storage.ts](../src/core/storage.ts)、[backup.ts](../src/core/backup.ts) |
| **安全与隐私边界** | CSP（`script-src 'sha256-...'`）+ 原生系统密钥库 | 单文件离线 HTML 零外链脚本；Android Keystore AES-GCM 与 Windows DPAPI 加密保存 API Key；预览版密钥仅存内存 | [device.ts](../src/api/device.ts)、[MainActivity.java](../android/MainActivity.java)、[ExamPass.cs](../windows/ExamPass.cs) |
| **构建与图标生成** | `esbuild` `0.28` + `@napi-rs/canvas` | 打包单文件 `dist/ExamPass.html`（网页）与 `dist/index.html`（原生壳），栅格化生成各主题图标 PNG/ICO | [build.mjs](../scripts/build.mjs)、[icon.mjs](../scripts/icon.mjs) |
| **跨端壳与分发** | Android WebView（Java）+ Windows WebView2（C#/.NET 4.8 + NSIS） | 提供系统密钥存储、原生 HTTPS 请求（绕过 CORS）、SAF 文件夹选择、系统相机拍照与安装包打包 | [android.sh](../scripts/android.sh)、[windows.sh](../scripts/windows.sh)、[release.sh](../scripts/release.sh)、[deploy-download.py](../scripts/deploy-download.py) |
| **测试体系** | Node 原生 `node:test`（`--experimental-strip-types`）+ `playwright-core` | 纯函数单元测试（`tests/*.test.mjs`）与离线/模拟 AI 端到端浏览器回归（`tests/*browser.mjs`） | [package.json](../package.json) |

### 目录和职责

| 目录 | 放什么 | 维护约定 |
| --- | --- | --- |
| [app](../src/app) | 启动、导航外壳、页面挂载、跨页面弹窗 | 在 `App.tsx` 和 `StudyPages.tsx` 连接全局数据与页面 |
| [pages](../src/pages) | 用户可以进入的页面 | 组合组件、连接事件，页面切换由导航状态决定 |
| [components](../src/components) | 按功能分组的界面部件 | 通用弹窗、分页和 Markdown 在 `common/`，通过参数和回调与页面交互 |
| [hooks](../src/hooks) | React 状态、异步操作、订阅和清理 | 按操作查找 `useXxx.ts`，避免在 Hook 里拼接界面 |
| [api](../src/api) | 请求参数、接口调用、响应检查和设备通信 | 浏览器请求和原生通信统一留在这里，按业务选择入口 |
| [type](../src/type) | 跨文件数据模型和请求约定 | 通过 `import type` 引用。单个组件的私有参数、算法内部的临时类型就近定义 |
| [features](../src/features) | 导入分批、题库合并、练习进度、记忆检索等业务逻辑 | 业务规则可以单独测试。各模块原有样式、词典和提示词仍在这里 |
| [core](../src/core) | 存储、备份、校验、默认值和章节排序 | 修改持久化结构时一并检查迁移和旧备份 |
| [shared](../src/shared) · [themes](../src/themes) | 文字处理、通用样式与主题资源 | 样式加载顺序见 [构建脚本](../scripts/build.mjs) |

```mermaid
flowchart TD
    APP["app · 挂载与导航"] --> P["pages · 页面"]
    P --> C["components · 子组件"]
    P --> H["hooks · 交互状态"]
    C --> H
    H --> B["features · 业务处理"]
    H --> API["api · 请求"]
    B -->|"任务调度"| API
    C -->|"单个控件的操作"| API
    API --> NET["浏览器或原生桥接"]
    B --> CORE["core · 校验与存储"]
    APP --> CORE
    T["type · 共享类型"] -.-> P
    T -.-> API
```

**旧入口迁移**。原来集中在 `Panels.tsx` 的功能分别位于 [弹窗](../src/components/common/Panel.tsx)、[设置](../src/components/settings/Settings.tsx)、[密钥表单](../src/components/settings/KeyForm.tsx)、[题目追问](../src/components/practice/Tutor.tsx) 和 [出处](../src/components/practice/Sources.tsx)。原 `StudyViews.tsx` 的分页、统计和历史记录已分开。原 `ai.ts` 的请求入口见第 7 节。

---

## 2. 核心数据模型与存储分布

| 数据对象 | 定义位置 | 作用说明 |
| --- | --- | --- |
| `Data` | [data.ts](../src/type/data.ts) | 全局应用状态集合：题库列表、当前题库、独立资料、助手与记忆、计费记录、主题与阅读偏好、词典增补 |
| `Bank` | [quiz.ts](../src/type/quiz.ts) | 单个题库：原文片段 `pages`、题目 `questions`、作答记录 `entries`、当前轮次 `run`、历史轮次 `rounds`、章节笔记 `notes`、个人标注 `annotations` |
| `Page` | [quiz.ts](../src/type/quiz.ts) | 原文片段（`id` 为 `P1/P2...`），保存 `label`、`text`、`file`；所有题干/答案/解析引用均指向这里 |
| `Question` | [quiz.ts](../src/type/quiz.ts) | 题目定义（**静态定义，不混入用户作答**）：题干、题型、选项、`source`、`answer`、`explanation`、`rubric`、`display` |
| `Entry` | [quiz.ts](../src/type/quiz.ts) | 用户对单题的动态记录（`draft`、`result`、`history`、`wrong`、`saved`、`messages`、`annotations`、`uid`） |
| `Run` / `Round` | [practice.ts](../src/type/practice.ts) | 当前轮次游标与候选题目下标集合 `run`；已提交记录的历史汇总 `rounds` |
| `MaterialDoc` | [materials.ts](../src/type/materials.ts) | 独立存入资料库的文档（不属于任何题库），支持目录筛选与个人标注 |
| `AssistantState` | [assistant.ts](../src/type/assistant.ts) | 多会话聊天记录 `sessions`、用户画像、全局记忆配置及多套 AI 渠道配置 |
| `Usage` | [usage.ts](../src/type/usage.ts) | 单次 AI 请求的 Token、费用与状态账本 |

| 存储位置 | 存放内容 | 生命周期 |
| --- | --- | --- |
| IndexedDB `study` / `memory-text` / `memory-vector` | `Data` 主数据、文字记忆与向量记忆（同一事务读写） | 持久保存；支持版本迁移与 JSON 备份 |
| IndexedDB `fonts` | 用户导入的自定义字体二进制（TTF/OTF/WOFF/WOFF2） | 持久保存，启动时通过 `FontFace` 注册 |
| `localStorage` 配置快照 | 主题、隐藏主题解锁状态、阅读偏好、引导进度等轻配置 | 同步秒存，启动优先合并恢复 |
| 内存 `requestState.ts` / `TaskManager` | 并发 AI 请求锁 Map、后台出题任务状态、导入草稿 | 跨页面不丢失，彻底关闭应用后清空 |
| 组件局部 `useState` | 输入框草稿、弹窗开关、筛选词、阅读页码 | 随组件卸载重置 |

---

## 3. 启动与页面导航（状态 ↔ 模块流转）

```mermaid
flowchart TD
    START["应用启动"] --> R["storage.ts: restore() / migrateData()"]
    R --> APP["app/App.tsx<br/>挂载全局 Context 与 Hook"]
    APP --> DATA["hooks/useAppData.ts<br/>加载数据 / 同步 AI 配置 / 监听用量"]
    APP --> NAV["hooks/useNavigation.ts<br/>维护 PageView 状态（无 URL 路由）"]
    DATA -->|"introDismissed=false"| TOUR["hooks/useTour.ts + components/home/QuickStart.tsx<br/>七步新手引导（蒙版聚焦）"]
    TOUR -->|"完成/跳过"| HOME["pages/HomeView.tsx"]
    DATA -->|"已引导"| HOME
    HOME --> SETUP["pages/PracticeSetupView.tsx"]
    SETUP --> PRAC["pages/PracticeView.tsx"]
    PRAC -->|"来源跳转"| MAT["pages/MaterialsView.tsx"]
    MAT -->|"returnFromSource"| PRAC
    HOME --> BANKS["pages/BankManageView.tsx"]
    HOME --> IMPORT["pages/ImportView.tsx"]
    IMPORT --> REVIEW["pages/ReviewView.tsx"]
    HOME --> AST["pages/AssistantView.tsx"]
    HOME --> SET["pages/SettingsView.tsx"]
    HOME --> FAV["pages/FavoritesView.tsx"]
```

**代码阅读路径**：[storage.ts](../src/core/storage.ts) → [App.tsx](../src/app/App.tsx) → [useAppData.ts](../src/hooks/useAppData.ts) → [useNavigation.ts](../src/hooks/useNavigation.ts) → [useStudy.ts](../src/hooks/useStudy.ts) → [StudyPages.tsx](../src/app/StudyPages.tsx)。

---

## 4. 资料导入、后台出题与合并去重

**Word 与新版 PPT 公式**　[officeMath.ts](../src/features/import/officeMath.ts) 读取 DOCX、PPTX 的原生公式和上下标。同一对象有多个兼容表示时优先读取原生公式，避免重复。文件内嵌的旧公式由 [embeddedEquation.ts](../src/features/import/embeddedEquation.ts) 解析。图片中的公式仍需单独识别。导入预览会提示未提取到文字的页、疑似乱码和未识别的公式。已有残缺题目需要从原文件重新导入。

**格式保护**　[cut.ts](../src/features/import/cut.ts) 在长文本切分时尽量避开公式和成对编码的字符。题号识别跳过小数点，Markdown 表格保留公式和行内代码里的竖线。图片识别因输出上限中断时会提示重试。

**旧版 PPT 公式**　[ppt.ts](../src/features/import/ppt.ts) 解析幻灯片与对象索引。[pptEquations.ts](../src/features/import/pptEquations.ts) 按形状引用找到嵌入对象，再将文字和公式按坐标排回同一行。[equation.ts](../src/features/import/equation.ts) 读取 Equation Native 中常见的 MTEF 3 和 5 结构，[pptText.ts](../src/features/import/pptText.ts) 处理文本框里的上下标。遇到暂不支持的公式结构会留下核对提示。图片里的公式仍需单独识别，旧题库已丢失的公式需要从原文件重新导入。

**公式展示**　[MarkdownFormula.tsx](../src/components/common/MarkdownFormula.tsx) 使用 KaTeX 在本机生成 MathML，保留原始公式用于复制和标注。无法排版的内容回退到原文。公式渲染和课件文件解析相互独立。

### 4.1 业务与模块调用链

```mermaid
sequenceDiagram
    participant U as 用户
    participant IV as pages/ImportView.tsx
    participant PF as picker.ts / files.ts
    participant BP as batch.ts / partition.ts / budget.ts
    participant TK as features/import/tasks.ts
    participant AI as api/questions.ts + extractionRules.txt
    participant QZ as core/quiz.ts + answers.ts
    participant MT as banks/merge.ts + dedupe.ts
    participant DB as useImportTasks.ts → useAppData

    U->>IV: 选文件/文件夹/粘贴（可选图片 OCR）
    IV->>PF: readDocuments → readFile / recognizeImageToText
    PF-->>IV: SourceDoc[]（成功页或失败原因）
    IV->>IV: documents.ts 的 flattenPages 统一页码
    U->>IV: 选择模式、策略与目标题库
    IV->>BP: prepare(Page[], Plan)（长卷自动分批与预算控制）
    BP-->>IV: Job[]
    IV->>TK: enqueue(Job[])
    TK->>AI: processJob 按批次请求，超长时由任务调度拆分重试
    AI->>QZ: checkBatch → validate（空解析亦保留有效题）
    QZ-->>TK: Result（questions / review / chapterNotes）
    TK->>BP: combine 汇总并核对原文答案
    opt 开启补答且仍缺答案
        TK->>AI: fillMissingAnswers 调用 requestMissingAnswers
    end
    TK-->>U: TaskDock 实时显示进度/重试/停止
    U->>MT: ReviewView（新建或指定已有题库合并 + 可选 AI 去重）
    MT->>DB: buildBankFromTask → mergeBank → saveBank
    DB-->>U: 写入 Data.banks 并触发 IndexedDB 保存
```

### 4.2 后台任务状态机 ↔ 代码位置

```mermaid
stateDiagram-v2
    [*] --> running: tasks.ts enqueue()
    running --> planning: 多文件先规划章节大纲
    planning --> running: 完成或回退
    running --> retrying: 零题文件满足重试条件
    running --> answering: 开启自动补答且仍缺答案
    retrying --> answering: 重试完成后仍需补答
    answering --> done: 更新补答进度并保留原题
    retrying --> done: 全部完成且有有效题
    retrying --> partial: 部分题可保存
    retrying --> error: 无有效题
    retrying --> stopped: 用户停止且无可保存题
    running --> done: 全部 Job 完成且有题
    running --> partial: 有题但部分 Job 失败/停止
    running --> error: 无有效题
    running --> stopped: 用户停止且无可保存题
    done --> organizing: 可选整理章节/生成笔记
    partial --> organizing: 可选整理章节/生成笔记
    organizing --> done: 恢复完成状态
    organizing --> partial: 恢复部分状态
    error --> running: 手动重试失败项
    partial --> running: 手动重试失败/零题项
    stopped --> running: 手动续跑待处理项
    done --> [*]: 核对保存 / 合并入库
    partial --> [*]: 保存可用部分
```

### 4.3 代码入口

- 文件选择和读取进度由 [useImportFiles](../src/hooks/useImportFiles.ts) 管理。仅保存讲义时，[App](../src/app/App.tsx) 通过 [catalog](../src/features/materials/catalog.ts) 核对重复文件，可调用 [standalone](../src/features/materials/standalone.ts) 整理资料，无需创建题库。
- [任务状态定义](../src/type/tasks.ts) 区分整次任务和每批结果。[导入计划](../src/type/import.ts) 描述选项、原始页和模板。离线解析入口在 [localExtract](../src/features/import/localExtract.ts)。
- 文件读取与预处理：[picker.ts](../src/features/import/picker.ts)、[files.ts](../src/features/import/files.ts)、[ImportReadToast.tsx](../src/components/import/ImportReadToast.tsx)
- 分批、答案表与预算控制：[batch.ts](../src/features/import/batch.ts)、[partition.ts](../src/features/import/partition.ts)、[budget.ts](../src/features/import/budget.ts)、[answers.ts](../src/features/import/answers.ts)、[recovery.ts](../src/features/import/recovery.ts)
- 异步协程调度：[tasks.ts](../src/features/import/tasks.ts)、[TaskDock.tsx](../src/components/import/TaskDock.tsx)、[useImportTasks.ts](../src/hooks/useImportTasks.ts)
- 合并与可控去重：[merge.ts](../src/features/banks/merge.ts)、[dedupe.ts](../src/features/banks/dedupe.ts)、[DuplicateReview.tsx](../src/components/banks/DuplicateReview.tsx)、[BankRepairPreview.tsx](../src/components/banks/BankRepairPreview.tsx)

---

## 5. 刷题练习、判题、单题重导与 AI 解析

### 5.1 练习抽题与作答状态机

```mermaid
stateDiagram-v2
    [*] --> Setup: PracticeSetupView (SessionConfig)
    Setup --> Empty: session.ts filterPool/pickSessionIds → progress.newRun
    Empty --> Draft: usePractice.choose()
    Empty --> Wrong: markUnknown()（不会）
    Draft --> Correct: 本地判对 / 自行核对正确
    Draft --> Wrong: 本地判错 / 自行核对错误
    Draft --> Grading: 问答题/无答案题调用 api/study.ts 中的 grade()
    Grading --> Correct: correct=true
    Grading --> Wrong: correct=false
    Grading --> Pending: correct=null（待判定）
    Grading --> Draft: 请求失败，保留输入
    Correct --> Draft: 重做本题（保留历史）
    Wrong --> Draft: 重做本题（保留历史）
    Pending --> Draft: 重做本题（保留历史）
    Correct --> Next: advance / go()
    Wrong --> Next: advance / go()
    Pending --> Next: advance / go()
    Next --> Finished: Run.ids 全部答完 → Round.ended
```

### 5.2 代码入口
- 组卷筛选：[PracticeSetupView.tsx](../src/pages/PracticeSetupView.tsx) → [session.ts](../src/features/practice/session.ts)（`filterPool` / `pickSessionIds`）→ [progress.ts](../src/features/practice/progress.ts)（`newRun`）
- 作答与判题：[PracticeView.tsx](../src/pages/PracticeView.tsx) → [usePractice.ts](../src/hooks/usePractice.ts)（`choose` / `submit` / `finish`）→ [quiz.ts](../src/core/quiz.ts)（`correctAnswer`）或 [study.ts](../src/api/study.ts)（`grade`）→ [progress.ts](../src/features/practice/progress.ts)（`record`）
- 计时与答题卡：[useQuestionTimer.ts](../src/hooks/useQuestionTimer.ts)、[AnswerSheet.tsx](../src/components/practice/AnswerSheet.tsx)、[HistoryCharts.tsx](../src/components/practice/HistoryCharts.tsx)
- **解析生成与作答反馈解耦**：[AnswerFeedback.tsx](../src/components/practice/AnswerFeedback.tsx) → [generateQuestionExplanation](../src/api/study.ts) → [questionExplanation.ts](../src/features/practice/questionExplanation.ts)（`saveGeneratedExplanation` 校验题目身份后写入 `Question.explanation`）
- **本题主题**　生成解析时，`questionTopicContext` 将题库名、章节、来源文件名和最多三个同章且关联本题出处页的知识点标题放入同一次请求。模型依据题干与引用原文解释，主题用于区分不同课程里的同名术语。不会附加其他题目列表或章节笔记正文。
- **答案与解析排版**　[study.css](../src/features/practice/study.css) 限制反馈区的列宽，长标识符和代码在卡片内自动换行。复制代码时仍读取原文，宽表格与公式可在各自区域内横向滚动。
- **单题重录**：[QuestionReimport.tsx](../src/components/practice/QuestionReimport.tsx) + [questionReimport.ts](../src/features/practice/questionReimport.ts)（支持按原文引用重提取并核对替换单题）

---

## 6. 资料库、阅读体验、标注与离线词典

[目录规则](../src/features/materials/catalog.ts) 按题库 ID 或导入批次 `batchId` 归组，旧记录仅按连续写入规律推断。去重依据逐页提取的文字，带笔记、标注或正在使用的资料保留原来的 ID。[目录选择器](../src/components/materials/MaterialPicker.tsx) 只管切换和分页。[原文阅读器](../src/components/materials/MaterialFileReader.tsx) 使用来源和页码定位出处。[useMaterialReader](../src/hooks/useMaterialReader.ts) 在资料库页面保留原文页码，切换到笔记再返回可继续阅读。

[存入文件](../src/hooks/useMaterialFiles.ts) 和 [章节整理](../src/hooks/useChapterGeneration.ts) 分开处理。题库章节写回 `Bank.notes`，独立资料写回 `MaterialDoc.notes`。

```mermaid
flowchart TD
    MAT["pages/MaterialsView.tsx"] --> PICK["MaterialPicker.tsx + catalog.ts<br/>资料目录筛选与独立资料管理"]
    MAT --> GEN["useChapterGeneration.ts + chapterGeneration.ts<br/>确定范围并合并选中章节"]
    GEN --> AI["api/chapters.ts · generateChapterNotes"]
    AI --> NOTE["Bank.notes: ChapterNote[]"]
    NOTE --> MAP["ChapterKnowledgeMap.tsx + MindMap.tsx<br/>d3-hierarchy + mapLayout.ts"]
    NOTE --> TEXT["PagedStudyText.tsx + StudyText.tsx<br/>字号/深浅/字体/关键词着色"]
    PICK --> TEXT
    MAP -->|"点击节点定位"| TEXT
    TEXT --> ANNO["components/reading/Annotations.tsx + annotations.ts<br/>就近可拖动悬浮窗 · 底色/下划线 · 多色板 · 时间戳历史"]
    TEXT --> QA["components/ai/StudyAiPanel.tsx + studyContext.ts<br/>当前资料/章节范围问答"]
    TEXT --> DICT["components/dictionary/WordLookup.tsx + dictionary.ts<br/>先查本地 ECDICT → 可选 AI 补词并收录"]
```

---

## 7. AI 共享请求层、多模态图片与三模式全局记忆

### 7.1 请求入口与生命周期

| 功能 | 请求入口 | 关注点 |
| --- | --- | --- |
| 提取原题、补答、去重、单题重录 | [questions.ts](../src/api/questions.ts) | `processJob`、`requestMissingAnswers`、`checkDuplicates`、`reimportQuestion` |
| 大纲、章节归类、讲义和题库笔记 | [chapters.ts](../src/api/chapters.ts) | `inferSyllabus`、`organizeSections`、`generateDocumentNotes`、`generateChapterNotes` |
| 题目追问、解析、资料问答、判题 | [study.ts](../src/api/study.ts) | `ask`、`generateQuestionExplanation`、`studyContextAsk`、`grade` |
| 助手、记忆和词典 | [assistant.ts](../src/api/assistant.ts) · [memory.ts](../src/api/memory.ts) · [dictionary.ts](../src/api/dictionary.ts) | 对话历史、记忆更新、词典补录 |
| 独立请求 | [images.ts](../src/api/images.ts) · [embedding.ts](../src/api/embedding.ts) · [models.ts](../src/api/models.ts) · [updates.ts](../src/api/updates.ts) | 图片识别、向量、模型列表与更新检查各有自己的请求和响应格式 |

以资料问答为例，点发送后先进入 [StudyAiPanel](../src/components/ai/StudyAiPanel.tsx)。[useAiRequest](../src/hooks/useAiRequest.ts) 订阅 [requestState](../src/features/ai/requestState.ts) 的任务状态，相同作用域的请求可防止重复提交。离开页面后任务仍可运行。全文怎样选取、压缩和续答，见 [studyContext](../src/features/ai/studyContext.ts) 和 [study](../src/api/study.ts)。

```mermaid
flowchart TD
    CALL["业务请求函数"] --> REQ["api/request.ts · request"]
    REQ --> CTX["api/context.ts · 人设与记忆"]
    CTX --> USE["features/usage/usage.ts · beginUsage"]
    USE --> NET["api/transport.ts · sendCompletion"]
    NET --> WEB["浏览器 fetch"]
    NET --> DEV["api/device.ts · 原生宿主"]
    WEB --> RES["api/completion.ts · readCompletion"]
    DEV --> RES
    RES --> CHECK["按业务校验结果"]
    CHECK --> END["记录用量和诊断"]
    NET -->|"连接失败"| END
```

通用对话请求使用 [AiRequest](../src/type/api.ts) 对象。必填字段为 `source`、`system`、`messages` 和 `structured`。渠道覆盖用 `override`，费用通知用 `onCost`，校验返回内容用 `checkResult`。新增业务时先找相应的 API 文件，复用 [request](../src/api/request.ts) 和 [消息工具](../src/api/messages.ts)。调整超时、请求头或网络错误时查看 [transport](../src/api/transport.ts)。

[进行中的 AI 任务](../src/components/ai/AiActivity.tsx) 在页面和弹窗顶部提供停止入口。[连接管理](../src/features/ai/connections.ts) 按任务分组，网页中止网络请求，Android 和 Windows 按请求编号关闭连接。迟到的回复会被忽略。中断记录不计入异常数，服务商可能仍对已处理的内容计费。一次导入中的并发请求与队列一起停止，已完成的批次可以保留。

[题目来源标签](../src/components/common/QuestionTags.tsx) 读取原有字段，不改写备份。题目看 `source.kind`，答案看 `answer.origin`，问答题的评分点单看 `rubric.origin`。AI 判题、生成解析不会改变来源。缺少评分点时由 [grade](../src/api/study.ts) 独立核对，依据不足时允许待判定。

[平板布局](../src/themes/surfaces.css) 按可用宽度调整。小于 1000 像素时从按钮打开答题卡，较宽时与题目并排。横竖屏切换和分屏沿用当前作答。

[本机 AI 诊断日志](../src/components/settings/DiagnosticsPanel.tsx) 默认收起，摘要显示总记录数和异常数（失败与部分完成）。展开后每页显示 5 条，每条可单独查看详情。复制全部和导出包含所有分页的记录。

HTTP 成功之后仍需检查回复是否完整、JSON 是否可解析以及结果是否符合题目要求。失败或零题也可能产生费用。可分别查看 [用量](../src/features/usage/usage.ts) 与 [脱敏诊断](../src/features/ai/diagnostics.ts)。

### 7.2 全局记忆三模式状态流转

```mermaid
flowchart LR
    BIZ["已成功的对话/判题/聚合导入"] --> MR["ai/memoryRuntime.ts"]
    MR --> MODE{"记忆模式"}
    MODE -->|text| TXT["文字记忆 records（免费本地检索）"]
    MODE -->|hybrid| TXT
    MODE -->|hybrid| EMB["尝试调用 Embeddings<br/>（失败不阻塞）"]
    MODE -->|vector| PEND["pending 待同步队列"]
    PEND -->|"Embedding 成功"| VEC["向量记忆 records"]
    PEND -->|"失败"| BLOCK["保留 pending，不静默降级"]
    TXT --> RET["globalMemory.ts: retrieveGlobal()"]
    EMB --> RET
    VEC --> RET
    RET --> PROMPT["注入对话类 AI 上下文"]
```

**相关模块**：[GlobalMemorySettings.tsx](../src/components/ai/GlobalMemorySettings.tsx)、[globalMemory.ts](../src/features/ai/globalMemory.ts)、[memoryRuntime.ts](../src/features/ai/memoryRuntime.ts)、[userProfile.ts](../src/features/ai/userProfile.ts)、[themePersona.ts](../src/features/ai/themePersona.ts)、[AssistantView.tsx](../src/pages/AssistantView.tsx)。

---

## 8. 构建、版本同步与发布部署流转

设置中的[版本更新记录](../src/components/updates/UpdateNotice.tsx)默认收起，展开后显示当前版本的详情。首页提醒和启动公告中的更新日志入口会直接展开并定位到该区域。

**直接更新**　[更新检查](../src/features/updates/updates.ts)只从 `version.json` 读取三段数字版本号。发现新版后，首页和设置显示「立即更新」。用户点击后，Android 和 Windows 分别通过系统浏览器下载固定站点的 APK 或 x64 EXE，安装仍由用户确认。网页无法确定平台时提供两个下载入口。发布时保持 [download.mjs](../scripts/download.mjs) 的文件名，先上传两个安装包，再更新 `version.json`，避免客户端提前访问尚未上传的文件。

```mermaid
flowchart LR
    SRC["src/ · src/art/ · extractionRules.txt · ecdict.tsv.gz"] --> BUILD["npm run build<br/>tsc --noEmit + scripts/build.mjs"]
    BUILD --> HTML["dist/ExamPass.html（网页）<br/>dist/index.html（原生壳）"]
    HTML --> AND["scripts/android.sh → APK"]
    HTML --> WIN["scripts/windows.sh → EXE"]
    AND --> REL["scripts/release.sh<br/>校验 + SHA256SUMS + download.mjs"]
    WIN --> REL
    REL --> DEP["scripts/deploy-download.py<br/>上传至服务器 Nginx 静态目录"]
    DEP --> UPD["hooks/useUpdates.ts + components/updates/UpdateNotice.tsx<br/>检测 version.json 与更新公告"]
```

- **版本号同步**：`npm run version:set -- <x.y.z>`（[version-set.mjs](../scripts/version-set.mjs)）统一更新 `package.json`、`package-lock.json`、`android/AndroidManifest.xml`（自增 `versionCode`）、`windows/ExamPass.cs`、`windows/ExamPass.manifest` 与 `releaseNotes.ts`。
- **常用自检命令**
  ```bash
  npm run build        # 类型检查 + 单文件打包
  npm test             # 单元测试、分层约束和文档链接检查
  npm run test:ui      # 全量 Playwright 端到端浏览器回归
  npm run release      # 双端打包 + 校验 + 生成下载页与校验和
  ```
