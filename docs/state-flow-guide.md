# ExamPass 状态流转与代码模块流转指南

> 适用基线：`0.5.14`（离线单文件 HTML + Android WebView + Windows WebView2）。  
> 本文档是仓库**唯一保留的业务文档**，集中记录两件事：**状态与代码模块流转**、**完整技术栈清单**。

---

## 1. 技术栈清单（学习与维护速查）

| 层次 | 技术 / 依赖 | 在本项目中的具体用途 | 关键入口 |
| --- | --- | --- | --- |
| **前端框架与语言** | React `19.2` + TypeScript `5.9`（严格类型检查 `tsc --noEmit`） | 组件化 UI、Hooks 编排、`useSyncExternalStore` 订阅全局 AI 请求锁与用量状态 | [App.tsx](../src/app/App.tsx)、[quiz.ts](../src/core/quiz.ts) |
| **样式与主题系统** | 原生 CSS 变量 + 分层样式表（无 Tailwind/组件库） | 多主题（晴空/樱花/星夜/漫画/极简黑白/命运石之门）、响应式布局、阅读字号/深浅/配色变量 | `src/themes/*.css`、[build.mjs](../scripts/build.mjs) |
| **图标与可视化** | `lucide-react` `0.577` + `d3-hierarchy` `3.1` + 原生 SVG | 界面图标、章节知识导图/思维导图布局、练习历史趋势图 | [ChapterKnowledgeMap.tsx](../src/features/materials/ChapterKnowledgeMap.tsx)、[HistoryCharts.tsx](../src/features/practice/HistoryCharts.tsx) |
| **本地文件解析** | `pdfjs-dist` `5.4`（内嵌 worker 与 CMap）+ `fflate` `0.8` | 离线解析 PDF、解压解析 DOCX/PPTX XML（含自动编号与表格）、ZIP 打包下载页与备份 | [files.ts](../src/features/import/files.ts)、[picker.ts](../src/features/import/picker.ts) |
| **离线词典** | ECDICT 精简词表（gzip 压缩内嵌 `ecdict.tsv.gz`） | 阅读区划词查词优先本地命中；未命中才允许用户手动点 AI 补全并收录 | [dictionary.ts](../src/features/dictionary/dictionary.ts)、[WordLookup.tsx](../src/features/dictionary/WordLookup.tsx) |
| **富文本与公式渲染** | 自研轻量化 Markdown / 代码围栏 / 公式展示器 | 渲染解析、助手回复、章节总结的标题、列表、表格、引用块、代码块与公式 | [markdown.ts](../src/shared/markdown.ts)、[MarkdownText.tsx](../src/shared/MarkdownText.tsx) |
| **AI 接口与多模态** | OpenAI 兼容 HTTP API（默认 DeepSeek `deepseek-flash`） | 出题/复查/去重、单题重导、解析生成、答疑追问、站内助手、图片附件压缩直传、记忆整理与 Embeddings 向量检索 | [ai.ts](../src/features/ai/ai.ts)、[chatImages.ts](../src/features/ai/chatImages.ts)、[extractionRules.txt](../src/features/ai/extractionRules.txt) |
| **状态与本地持久化** | IndexedDB（`exampass`）+ `localStorage` 配置快照 + JSON 备份 | 多 store 事务存储学习数据、文字/向量记忆、自定义字体二进制；升级自动迁移；JSON 备份导出/导入 | [storage.ts](../src/core/storage.ts)、[backup.ts](../src/core/backup.ts) |
| **安全与隐私边界** | CSP（`script-src 'sha256-...'`）+ 原生系统密钥库 | 单文件离线 HTML 零外链脚本；Android Keystore AES-GCM 与 Windows DPAPI 加密保存 API Key；预览版密钥仅存内存 | [device.ts](../src/core/device.ts)、[MainActivity.java](../android/MainActivity.java)、[ExamPass.cs](../windows/ExamPass.cs) |
| **构建与图标生成** | `esbuild` `0.28` + `@napi-rs/canvas` | 打包单文件 `dist/ExamPass.html`（网页）与 `dist/index.html`（原生壳），栅格化生成各主题图标 PNG/ICO | [build.mjs](../scripts/build.mjs)、[icon.mjs](../scripts/icon.mjs) |
| **跨端壳与分发** | Android WebView（Java）+ Windows WebView2（C#/.NET 4.8 + NSIS） | 提供系统密钥存储、原生 HTTPS 请求（绕过 CORS）、SAF 文件夹选择、系统相机拍照与安装包打包 | [android.sh](../scripts/android.sh)、[windows.sh](../scripts/windows.sh)、[release.sh](../scripts/release.sh)、[deploy-download.py](../scripts/deploy-download.py) |
| **测试体系** | Node 原生 `node:test`（`--experimental-strip-types`）+ `playwright-core` | 纯函数单元测试（`tests/*.test.mjs`）与离线/模拟 AI 端到端浏览器回归（`tests/*browser.mjs`） | [package.json](../package.json) |

### 代码分层速览

```mermaid
flowchart TB
    U["用户操作"] --> VIEW["展示层<br/>src/features/*View.tsx · src/shared/ · src/themes/"]
    VIEW --> APP["应用编排层 src/app/<br/>App.tsx · useAppData · useNavigation · useStudy · useTour"]
    APP --> BIZ["业务规则层 src/features/*<br/>import · practice · banks · materials · reading · ai · dictionary · usage · updates"]
    VIEW --> BIZ
    BIZ --> CORE["核心数据与平台层 src/core/<br/>quiz.ts · storage.ts · backup.ts · device.ts · questionDisplay.ts"]
    BIZ --> AI["AI 服务层 src/features/ai/<br/>ai.ts · completion.ts · requestState.ts · diagnostics.ts · memoryRuntime.ts"]
    AI --> DEV["core/device.ts<br/>fetch 或原生桥接"]
    DEV --> HOST["android/MainActivity.java · windows/ExamPass.cs"]
    HOST --> LLM["DeepSeek / OpenAI 兼容服务"]
```

---

## 2. 核心数据模型与存储分布

| 数据对象 | 定义位置 | 作用说明 |
| --- | --- | --- |
| `Data` | [quiz.ts](../src/core/quiz.ts) | 全局应用状态集合：题库列表、当前题库、独立资料、助手与记忆、计费记录、主题与阅读偏好、词典增补 |
| `Bank` | [quiz.ts](../src/core/quiz.ts) | 单个题库：原文片段 `pages`、题目 `questions`、作答记录 `entries`、当前轮次 `run`、历史轮次 `rounds`、章节笔记 `notes`、个人标注 `annotations` |
| `Page` | [quiz.ts](../src/core/quiz.ts) | 原文片段（`id` 为 `P1/P2...`），保存 `label`、`text`、`file`；所有题干/答案/解析引用均指向这里 |
| `Question` | [quiz.ts](../src/core/quiz.ts) | 题目定义（**静态定义，不混入用户作答**）：题干、题型、选项、`source`、`answer`、`explanation`、`rubric`、`display` |
| `Entry` | [quiz.ts](../src/core/quiz.ts) | 用户对单题的动态记录（`draft`、`result`、`history`、`wrong`、`saved`、`messages`、`annotations`、`uid`） |
| `Run` / `Round` | [progress.ts](../src/features/practice/progress.ts) | 当前轮次游标与候选题目下标集合 `run`；已提交记录的历史汇总 `rounds` |
| `MaterialDoc` | [quiz.ts](../src/core/quiz.ts) | 独立存入资料库的文档（不属于任何题库），支持目录筛选与个人标注 |
| `AssistantState` | [assistant.ts](../src/features/ai/assistant.ts) | 多会话聊天记录 `sessions`、用户画像、全局记忆配置及多套 AI 渠道配置 |
| `Usage` | [usage.ts](../src/features/usage/usage.ts) | 单次 AI 请求的 Token、费用与状态账本 |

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
    APP --> DATA["app/useAppData.ts<br/>加载数据 / 同步 AI 配置 / 监听用量"]
    APP --> NAV["app/useNavigation.ts<br/>维护 PageView 状态（无 URL 路由）"]
    DATA -->|"introDismissed=false"| TOUR["app/useTour.ts + home/QuickStart.tsx<br/>七步新手引导（蒙版聚焦）"]
    TOUR -->|"完成/跳过"| HOME["home/HomeView.tsx"]
    DATA -->|"已引导"| HOME
    HOME --> SETUP["practice/PracticeSetupView.tsx"]
    SETUP --> PRAC["practice/PracticeView.tsx"]
    PRAC -->|"来源跳转"| MAT["materials/MaterialsView.tsx"]
    MAT -->|"returnFromSource"| PRAC
    HOME --> BANKS["banks/BankManageView.tsx"]
    HOME --> IMPORT["import/ImportView.tsx"]
    IMPORT --> REVIEW["import/ImportView.tsx: ReviewView"]
    HOME --> AST["ai/AssistantView.tsx"]
    HOME --> SET["settings/SettingsView.tsx"]
    HOME --> FAV["banks/FavoritesView.tsx"]
```

**代码阅读路径**：[storage.ts](../src/core/storage.ts) → [App.tsx](../src/app/App.tsx) → [useAppData.ts](../src/app/useAppData.ts) → [useNavigation.ts](../src/app/useNavigation.ts) → [useStudy.ts](../src/app/useStudy.ts) → [StudyPages.tsx](../src/app/StudyPages.tsx)。

---

## 4. 资料导入、后台出题与合并去重

### 4.1 业务与模块调用链

```mermaid
sequenceDiagram
    participant U as 用户
    participant IV as import/ImportView.tsx
    participant PF as picker.ts / files.ts
    participant BP as batch.ts / partition.ts / budget.ts
    participant TK as import/tasks.ts
    participant AI as ai/ai.ts + extractionRules.txt
    participant QZ as core/quiz.ts + answers.ts
    participant MT as banks/merge.ts + dedupe.ts
    participant DB as useImportTasks.ts → useAppData

    U->>IV: 选文件/文件夹/粘贴（可选图片 OCR）
    IV->>PF: readDocuments → readFile / recognizeImageToText
    PF-->>IV: SourceDoc[]（成功页或失败原因）
    IV->>IV: flattenPages → Page[]（触发 ImportReadToast）
    U->>IV: 选择模式、策略与目标题库
    IV->>BP: prepare(Page[], Plan)（长卷自动分批与预算控制）
    BP-->>IV: Job[]
    IV->>TK: enqueue(Job[])
    TK->>AI: processJob（含原题答案表核对与超长重试）
    AI->>QZ: checkBatch → validate（空解析亦保留有效题）
    QZ-->>TK: Result（questions / review / chapterNotes）
    TK->>BP: combine（汇总并去重）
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
    running --> retrying: separate 模式下存在零题/截断文件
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

**关键模块分工**：
- 文件读取与预处理：[picker.ts](../src/features/import/picker.ts)、[files.ts](../src/features/import/files.ts)、[ImportReadToast.tsx](../src/features/import/ImportReadToast.tsx)
- 分批、答案表与预算控制：[batch.ts](../src/features/import/batch.ts)、[partition.ts](../src/features/import/partition.ts)、[budget.ts](../src/features/import/budget.ts)、[answers.ts](../src/features/import/answers.ts)、[recovery.ts](../src/features/import/recovery.ts)
- 异步协程调度：[tasks.ts](../src/features/import/tasks.ts)、[TaskDock.tsx](../src/features/import/TaskDock.tsx)、[useImportTasks.ts](../src/features/import/useImportTasks.ts)
- 合并与可控去重：[merge.ts](../src/features/banks/merge.ts)、[dedupe.ts](../src/features/banks/dedupe.ts)、[DuplicateReview.tsx](../src/features/banks/DuplicateReview.tsx)、[BankRepairPreview.tsx](../src/features/banks/BankRepairPreview.tsx)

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
    Draft --> Grading: 问答题/无答案题调用 ai.grade()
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

**代码模块流转**：
- 组卷筛选：[PracticeSetupView.tsx](../src/features/practice/PracticeSetupView.tsx) → [session.ts](../src/features/practice/session.ts)（`filterPool` / `pickSessionIds`）→ [progress.ts](../src/features/practice/progress.ts)（`newRun`）
- 作答与判题：[PracticeView.tsx](../src/features/practice/PracticeView.tsx) → [usePractice.ts](../src/features/practice/usePractice.ts)（`choose` / `submit` / `finish`）→ [quiz.ts](../src/core/quiz.ts)（`correctAnswer`）或 [ai.ts](../src/features/ai/ai.ts)（`grade`）→ [progress.ts](../src/features/practice/progress.ts)（`record`）
- 计时与答题卡：[useQuestionTimer.ts](../src/features/practice/useQuestionTimer.ts)、[AnswerSheet.tsx](../src/features/practice/AnswerSheet.tsx)、[HistoryCharts.tsx](../src/features/practice/HistoryCharts.tsx)
- **解析生成与作答反馈解耦**：[AnswerFeedback.tsx](../src/features/practice/AnswerFeedback.tsx) → `ai.generateQuestionExplanation` → [questionExplanation.ts](../src/features/practice/questionExplanation.ts)（`saveGeneratedExplanation` 校验题目身份后写入 `Question.explanation`）
- **单题重导修复**：[QuestionReimport.tsx](../src/features/practice/QuestionReimport.tsx) + [questionReimport.ts](../src/features/practice/questionReimport.ts)（支持按原文引用重提取并核对替换单题）

---

## 6. 资料库、阅读体验、标注与离线词典

```mermaid
flowchart TD
    MAT["materials/MaterialsView.tsx"] --> PICK["MaterialPicker.tsx + catalog.ts<br/>资料目录筛选与独立资料管理"]
    MAT --> GEN["chapterGeneration.ts<br/>生成/重生成指定章节笔记"]
    GEN --> AI["ai.generateChapterNotes"]
    AI --> NOTE["Bank.notes: ChapterNote[]"]
    NOTE --> MAP["ChapterKnowledgeMap.tsx + MindMap.tsx<br/>d3-hierarchy + mapLayout.ts"]
    NOTE --> TEXT["reading/PagedStudyText.tsx + Reading.tsx<br/>字号/深浅/字体/关键词着色"]
    PICK --> TEXT
    MAP -->|"点击节点定位"| TEXT
    TEXT --> ANNO["reading/Annotations.tsx + annotations.ts<br/>就近可拖动悬浮窗 · 底色/下划线 · 多色板 · 时间戳历史"]
    TEXT --> QA["ai/StudyAiPanel.tsx + studyContext.ts<br/>当前资料/章节范围问答"]
    TEXT --> DICT["dictionary/WordLookup.tsx + dictionary.ts<br/>先查本地 ECDICT → 可选 AI 补词并收录"]
```

---

## 7. AI 共享请求层、多模态图片与三模式全局记忆

### 7.1 请求生命周期与并发锁

```mermaid
flowchart TD
    CALL["业务入口<br/>出题 / 追问 / 助手 / 资料问答 / 判题 / 解析 / 查词 / 记忆"] --> LOCK["ai/requestState.ts<br/>runAiRequest(scope) 同步加锁"]
    LOCK --> CTX["构造上下文与人设<br/>themePersona.ts · userProfile.ts · outputFormat.ts · replyLimit.ts"]
    CTX --> IMG["可选图片附件<br/>ChatImagePicker.tsx → chatImages.ts<br/>本地压缩 + 最近3张 image_url"]
    IMG --> MEM["对话类请求检索记忆<br/>memoryRuntime.ts → globalMemory.ts"]
    MEM --> REQ["ai/ai.ts: request()"]
    REQ --> USE["usage/usage.ts: beginUsage()"]
    USE --> NET["core/device.ts<br/>fetch 或原生桥接"]
    NET --> RES["ai/completion.ts: readCompletion()"]
    RES --> DIAG["finally: 更新 usage.ts 与 diagnostics.ts"]
    DIAG --> UNLOCK["释放 scope 锁，刷新 UI"]
```

> 关键区分：**HTTP 200 成功 ≠ JSON 格式合法 ≠ 业务校验通过**。失败或零题仍可能被服务商计费，实际用量统一由 `usage.ts` 与 `diagnostics.ts` 脱敏记录。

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

**相关模块**：[GlobalMemorySettings.tsx](../src/features/ai/GlobalMemorySettings.tsx)、[globalMemory.ts](../src/features/ai/globalMemory.ts)、[memoryRuntime.ts](../src/features/ai/memoryRuntime.ts)、[userProfile.ts](../src/features/ai/userProfile.ts)、[themePersona.ts](../src/features/ai/themePersona.ts)、[AssistantView.tsx](../src/features/ai/AssistantView.tsx)。

---

## 8. 构建、版本同步与发布部署流转

```mermaid
flowchart LR
    SRC["src/ · src/art/ · extractionRules.txt · ecdict.tsv.gz"] --> BUILD["npm run build<br/>tsc --noEmit + scripts/build.mjs"]
    BUILD --> HTML["dist/ExamPass.html（网页）<br/>dist/index.html（原生壳）"]
    HTML --> AND["scripts/android.sh → APK"]
    HTML --> WIN["scripts/windows.sh → EXE"]
    AND --> REL["scripts/release.sh<br/>校验 + SHA256SUMS + download.mjs"]
    WIN --> REL
    REL --> DEP["scripts/deploy-download.py<br/>上传至服务器 Nginx 静态目录"]
    DEP --> UPD["features/updates/UpdateNotice.tsx<br/>检测 version.json 与更新公告"]
```

- **版本号同步**：`npm run version:set -- <x.y.z>`（[version-set.mjs](../scripts/version-set.mjs)）统一更新 `package.json`、`package-lock.json`、`android/AndroidManifest.xml`（自增 `versionCode`）、`windows/ExamPass.cs`、`windows/ExamPass.manifest` 与 `releaseNotes.ts`。
- **常用自检命令**：
  ```bash
  npm run build        # 类型检查 + 单文件打包
  npm test             # 全部纯函数单元测试
  npm run test:ui      # 全量 Playwright 端到端浏览器回归
  npm run release      # 双端打包 + 校验 + 生成下载页与校验和
  ```
