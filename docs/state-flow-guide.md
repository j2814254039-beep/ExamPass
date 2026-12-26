# ExamPass 状态流转与源码阅读指南

> 配套：[产品需求及模块追踪表](product-requirements-0.5.7.md)  
> 阅读基线：0.5.6（`775e27d`）以及 0.5.7 按题保存 AI 解析、0.5.8 图片问答改动。图中英文标识对应实际代码，中文标注解释业务意义。图使用 Mermaid（GitHub Markdown 可渲染）。无 Mermaid 预览时直接阅读每图下方的步骤和状态表。

## 1. 源码整体架构：不要从第一行读到最后一行

```mermaid
flowchart TB
    U["学生：点击/输入/选文件"] --> UI["页面组件 features/*<br/>显示、收集操作"]
    UI --> A["应用编排 app/<br/>App、导航、数据、跨页任务"]
    A --> F["业务规则 features/*<br/>导入、抽题、记忆、统计"]
    UI --> F
    F --> Q["core/quiz.ts<br/>数据类型、题目校验"]
    F --> AI["features/ai/ai.ts<br/>AI 请求、提示词、校验"]
    A --> S["core/storage.ts<br/>IndexedDB"]
    AI --> D["core/device.ts<br/>原生设备桥接或 fetch"]
    D --> M["用户配置的 AI 服务"]
    M --> D --> AI
    AI --> F
    AI --> L["usage.ts / diagnostics.ts"]
    L --> A
    A --> UI
```

| 层 | 目录 | 你需要弄懂的事情 |
|---|---|---|
| 展示层 | `features/*View.tsx`、`shared/`、`themes/` | 页面显示的数据从哪来？用户操作调用哪个函数？ |
| 编排层 | `src/app/` | 哪个题库被选中？当前页面是什么？如何修改全局数据？ |
| 业务层 | `features/import/`、`practice/`、`ai/` 等 | 什么条件允许做什么？失败时如何处理？ |
| 数据与平台层 | `src/core/`、`android/`、`windows/` | 数据结构、保存/读取、设备桥接、原生外壳 |
| 构建 | `scripts/` | 怎样把 React、CSS、资源打成单 HTML，再打包和部署？ |

核心入口：[App.tsx](../src/app/App.tsx)。不要先读贴纸素材、CSS 或完整 AI 提示词；先读 [quiz.ts](../src/core/quiz.ts) 的类型声明，再读对应业务。

## 2. 核心数据及生命周期

### 2.1 数据对象关系

```mermaid
flowchart TB
    DATA["Data 全局学习数据"] --> BANK["Bank[] 题库"]
    DATA --> ACTIVE["active 当前题库 ID"]
    DATA --> MAT["MaterialDoc[] 独立资料"]
    DATA --> AST["AssistantState 助手与全局记忆"]
    DATA --> US["Usage[] 计费记录"]
    DATA --> PREF["设置、主题、词典、标注"]
    BANK --> P["Page[] 原文片段（P编号）"]
    BANK --> Q["Question[] 题目定义"]
    BANK --> E["entries 按题位置记录"]
    BANK --> RUN["run 当前练习范围"]
    BANK --> ROUNDS["rounds 历史轮次"]
    BANK --> NOTES["notes 章节笔记"]
    Q -->|"source / answer / explanation.refs"| P
    E --> AT["result / history<br/>Attempt 作答"]
    RUN -->|"ids / cursor"| Q
    ROUNDS --> RR["ResponseRecord[]<br/>本轮各次提交"]
```

| 名称 | 文件 | 一句话理解 |
|---|---|---|
| `Data` | [quiz.ts](../src/core/quiz.ts) | 整个应用的业务数据集合 |
| `Page` | 同上 | 原文片段，包含 id、label、text、file；P1/P2 是引用编号 |
| `Question` | 同上 | 题目本身：题干、题型、选项、来源、参考答案、解析、评分标准 |
| `Entry` | 同上 | 学生对一道题的动态记录：draft、result、history、wrong、saved、messages、uid |
| `Attempt` | 同上 | 一次具体提交的作答、对错、时间和反馈、可选消费 ID |
| `Bank` | 同上 | 一个题库，把原文、题目、记录、复习笔记、轮次放在一起 |
| `Run` | [progress.ts](../src/features/practice/progress.ts) | 当前这轮抽到了哪些题、游标在哪、筛选参数是什么 |
| `Round` | 同上 | 当轮历史汇总及每次实际提交；与 Run ID 关联 |
| `SessionConfig` | [session.ts](../src/features/practice/session.ts) | 想刷哪些题：章、题型、来源、数量、顺序、重复策略 |

最重要的区分：**Question 是题目，Entry 是用户的作答记录。** 重做时可清空本轮 Entry.result，但不能改变 Question.answer。生成可复用的解析则更新 Question.explanation，不把一次作答反馈写进解析。

举例：第 7 道题的下标是 6，不等于原文编号 P7，也不等于稳定 UID。原文 P 编号用于引用；题目 UID 位于 Entry；下标用于当前数组位置。插入删除题目时必须理解这一点。

### 2.2 状态存放在哪里？

| 类别 | 示例 | 生命周期 |
|---|---|---|
| 持久业务状态 | `Data.banks`、`active`、`assistant`、`usage` | App 的 useAppData 管理，修改后写入 IndexedDB；重启恢复 |
| 持久本机配置 | 更新公告、配置快照、诊断记录 | localStorage 等；不同数据是否在备份内按实际实现区分 |
| 临时但跨页的状态 | `requestState.ts` 的任务 Map、导入草稿、后台出题 TaskManager | React 页面卸载仍存在；应用完全关闭不保证恢复 |
| 单页临时状态 | 输入框文本、弹窗、资料展开项、阅读页码 | 组件或导航 Hook 持有；可能随页面重建而清除 |

`useAppData.ts` 中 `update(patch)` 修改全局字段、`edit(fn, bankId)` 修改某个题库。两者使用函数式更新，避免异步请求完成时用旧数据覆盖其他更新。

## 3. 启动与页面流转（M01 / M13）

```mermaid
flowchart TD
    S["打开应用"] --> R["restore()：IndexedDB / migrateData"]
    R --> A["App / useAppData"]
    A -->|"introDismissed=false"| G["独立示例引导"]
    G -->|"完成 / 跳过"| H["首页"]
    A -->|"已经引导"| H
    H --> B["题库 / 章节"]
    B --> C["刷题设置"]
    C --> P["练习"]
    P --> M["资料库：题目出处"]
    M -->|"returnFromSource 恢复原页面/位置"| P
    P --> E["完成 / 报告"]
    E --> C
    H --> I["导入资料"]
    I --> V["核对题目"]
    V -->|"保存"| H
```

代码阅读顺序：

1. [storage.ts](../src/core/storage.ts) / `restore`：查找并迁移旧数据，返回 data 和 save。
2. [App.tsx](../src/app/App.tsx)：组装 Hook、页面和 TaskDock。
3. [useAppData.ts](../src/app/useAppData.ts)：选择 stored 或独立 demo、绑定 AI 配置和用量监听。
4. [useNavigation.ts](../src/app/useNavigation.ts)：`PageView` 只是页面状态，不是传统 URL 路由；`navigate` 切页并清理临时模态、浏览定位。没有 run 时访问练习会转题库。
5. [useStudy.ts](../src/app/useStudy.ts)：操作题库与练习流程；[StudyPages.tsx](../src/app/StudyPages.tsx) 根据 view 渲染对应页面。

## 4. 导入资料到题库（最适合先读，M02–M04）

### 4.1 详细调用链

```mermaid
sequenceDiagram
    participant U as 用户
    participant I as ImportView
    participant F as picker/files
    participant T as tasks
    participant A as ai.ts
    participant V as batch/quiz
    participant D as useImportTasks/useAppData
    U->>I: 选文件
    I->>F: ingest → readDocuments → readFile
    F-->>I: SourceDoc[]（成功或具体错误）
    Note over I: flattenPages 形成 Page[]，提示读取完成
    U->>I: 选模式、点击 AI 提取
    I->>V: prepare(Page[], Plan)
    V-->>I: Job[]
    I->>T: enqueue
    T->>A: processJob
    A->>A: instruction + request + readCompletion
    A->>V: checkBatch → validate
    V-->>T: Result（有效题、核对项、笔记）
    T->>V: combine（汇总并再次校验）
    T-->>U: TaskDock 完成/部分完成/错误
    U->>D: 核对/保存/合并
    D->>D: buildBankFromTask → saveBank
    Note over D: Data.banks 更新，useAppData 保存
```

也可以按目录直接跟：
- [ImportView.tsx](../src/features/import/ImportView.tsx)：`ingest`、`flattenPages`、`importInput`、`submitAI`。此时只有资料，不代表已有可练习题。按本地提取会调用 `localExtract` 并直接打开 ReviewView，不调用模型。
- [picker.ts](../src/features/import/picker.ts) / `readDocuments`：处理文件读取、格式、重复、异常；[files.ts](../src/features/import/files.ts) / `readFile`、`officePages` 把 Word/PDF/PPT 转成 Page。
- [batch.ts](../src/features/import/batch.ts)：`Plan` 是用户选项；`Job` 是某次请求的材料；`Result` 是校验结果。`prepare` 按策略构建任务，`instruction` 拼接规则。
- [ai.ts](../src/features/ai/ai.ts) / `processJob`：向模型发送结构化请求、解析 JSON；[quiz.ts](../src/core/quiz.ts) / `validate` 对每题检查。
- [useImportTasks.ts](../src/features/import/useImportTasks.ts)：构造 Bank、保存新库或用 mergeBank 合并。此时才真正进入持久题库。

### 4.2 后台任务状态机

```mermaid
stateDiagram-v2
    [*] --> running: enqueue
    running --> planning: 多文件先规划大纲
    planning --> running: 成功或回退
    running --> retrying: separate 且有零题文件
    retrying --> done: 汇总成功
    retrying --> partial: 部分题可保存
    retrying --> error: 无有效题
    retrying --> stopped: 用户停止且无可保存题
    running --> done: 全部任务结束且有有效题
    running --> partial: 有有效题但部分任务失败/未执行
    running --> error: 无有效题
    running --> stopped: 用户停止且无可保存题
    done --> organizing: separate 可整理章节/笔记
    partial --> organizing: separate 可整理章节/笔记
    organizing --> done: 恢复原完成状态
    organizing --> partial: 恢复原部分状态
    error --> running: 按原设置重试
    stopped --> running: 重试待处理文件
    partial --> running: 重试失败/未出题文件
    done --> running: 有可重试的零题文件
    done --> [*]: 保存/关闭
    partial --> [*]: 保存可用部分/关闭
```

对应 [tasks.ts](../src/features/import/tasks.ts) / `TaskStatus`、`JobState`、`createTaskManager`、`execute`、`runBatch`。

每个 Job 自己的状态：`pending → running → done(result) / error(error)`。注意 job 的 done 只表示 runner 返回了 Result；**Result.questions.length 可以等于 0**。任务总状态根据全部 Job 结果重新汇总。部分可用时允许保存，不因少数文件失败否定其余文件。

“停止剩余”设置停止标记，阻止继续取新任务，已经发出的网络请求不保证中止。重试只选择失败、待处理或零题的 job，保留 Plan 原来的限制。

### 4.3 用真实 bug 学会找文件

| 症状 | 实际检查位置 | 该改哪一层 |
|---|---|---|
| Word 看见题号，程序读出来没有 | `files.ts / officePages`，Word 的编号不在正文 w:t 中 | 文件解析 |
| HTTP 200，日志说无题 | `ai.ts / processJob` 的候选与通过数量 | 请求返回 + 校验 |
| 缺少文字解析导致有效题被拒绝 | `quiz.ts / validate / problem` | 业务判定；0.5.6 已允许空解析 |
| 上面文件成功、底部任务无题 | `TaskDock` 展示状态，查看 `tasks.ts` 的 states | 调度/结果 |
| 有效题未出现在首页 | `useImportTasks.saveBank`、`Data.banks` | 入库/持久化 |

这个案例告诉你：不要看到导入页面出错就先改 CSS 或模型。沿 File → Page → Job → Result → Bank 一段一段定位。

## 5. 练习和判题（M05–M07）

### 5.1 抽取一轮

```mermaid
flowchart LR
    A["PracticeSetupView<br/>SessionConfig"] --> B["filterPool<br/>章节/题型/来源/重复"]
    B --> C{"候选是否为空"}
    C -->|是| D["提示无符合条件题"]
    C -->|否| E["pickSessionIds<br/>数量=min(需求,候选)"]
    E --> F["useStudy.begin"]
    F --> G["progress.newRun<br/>Run: ids,cursor,config"]
    G --> H["PracticeView / currentQuestion"]
```

从 [session.ts](../src/features/practice/session.ts) 读 `filterPool` 和 `pickSessionIds`；再看 [progress.ts](../src/features/practice/progress.ts) 的 `newRun`。新一轮重置所选 Entry 的 draft/result，保留历史。Run.ids 是候选题下标集合，cursor 是当前题的下标。

### 5.2 单题作答状态（派生状态，不是单个 enum）

```mermaid
stateDiagram-v2
    state "未作答" as Empty
    state "有草稿" as Draft
    state "AI 判题中" as Grading
    state "已判对" as Correct
    state "已判错" as Wrong
    state "待判定" as Pending
    state "下一题" as Next
    [*] --> Empty
    Empty --> Draft: choose / change
    Empty --> Wrong: 不会
    Draft --> Correct: 本地或自行核对
    Draft --> Wrong: 本地或自行核对
    Draft --> Grading: 问答或无答案
    Grading --> Correct: 正确
    Grading --> Wrong: 错误
    Grading --> Pending: AI 返回 correct=null
    Grading --> Draft: 请求失败，保留输入
    Draft --> Pending: 主动暂存无答案作答
    Correct --> Draft: 重做
    Wrong --> Draft: 重做
    Pending --> Draft: 重做
    Correct --> Next: advance
    Wrong --> Next: advance
    Pending --> Next: advance
```

状态的真实表示：

| 业务状态 | 代码在哪里 |
|---|---|
| 未作答/草稿 | Entry.result 未设置，Entry.draft 为空或含输入 |
| 已经答完 | Entry.result 存在（`answered = !!result`） |
| 正确 / 错误 / 待判定 | Attempt.correct = true / false / null |
| 错题本 | Entry.wrong 独立标记；判错和标记不会设置 true |
| 轮次完成 | Run.ids 中的所有题有 result；Round.ended 保存完结时间；complete 清空 run |
| 计时 | useQuestionTimer 在练习可见、未答且非 busy 时计时 |

**对应调用路径**：[PracticeView.tsx](../src/features/practice/PracticeView.tsx) → [usePractice.ts](../src/features/practice/usePractice.ts) / `choose`、`submit`、`finish` → [quiz.ts](../src/core/quiz.ts) / `correctAnswer` 或 [ai.ts](../src/features/ai/ai.ts) / `grade` → [progress.ts](../src/features/practice/progress.ts) / `record` → `edit` 持久化。下一题的动作 `go` 修改游标；跳过不会自动算错。报告由 `summary`、`progress` 统计，待判定从正确率分母排除。

### 5.3 新增的 0.5.7：解析与作答反馈分开

- `markUnknown()` 保存 Attempt.values = ['不会']、correct = false、feedback = 本地提示。这是**当次作答反馈**，不是解析。
- `Question.explanation.text` 为空是该题无可保存的通用解析，不影响是否能做题。
- 生成按钮在提交后显示，用户主动点击才产生请求。请求内容是题目、题型、参考答案、相关资料，不把本次“不会”当成通用解释。
- 专用 `generateQuestionExplanation` 返回 Markdown 解析和消费 ID；`saveGeneratedExplanation` 按题目稳定标识（存在 UID 时）和关键字段核对后写回题库，不能覆盖新编辑的解析或把结果写到已切换/删除的题目。
- 下次作答从 Question.explanation 读取已有解析，不发起重复请求。无答案时说明依据不足，不覆盖参考答案。

```mermaid
flowchart LR
    F["AnswerFeedback<br/>暂无解析"] -->|"点击生成"| R["useAiRequest 按题加锁"]
    R --> A["ai.generateQuestionExplanation"]
    A -->|失败| E["显示错误，可手动重试"]
    A -->|成功| S["saveGeneratedExplanation<br/>检查题目身份/现有解析"]
    S --> Q["Question.explanation<br/>text, origin, refs, usageId"]
    Q --> D["Data 保存"]
    D --> F2["下次显示 AI 解析与消费"]
```

文件：[AnswerFeedback.tsx](../src/features/practice/AnswerFeedback.tsx)、[usePractice.ts](../src/features/practice/usePractice.ts)、[questionExplanation.ts](../src/features/practice/questionExplanation.ts)、[ai.ts](../src/features/ai/ai.ts)。通用解析与 Tutor 临时提问是不同功能。

## 6. AI 请求、费用与日志（M09 / M12）

### 6.1 共用调用路径

```mermaid
flowchart TD
    B["用户主动发起某个 AI 功能"] --> SC["业务范围 scope / 加锁"]
    SC --> C["业务函数构造上下文、规则"]
    C --> P["ai.ts / request"]
    P --> M["配置、选中的密钥槽、可用的记忆与人设"]
    M --> U["beginUsage 请求中"]
    U --> N["sendCompletion<br/>fetch 或 device"]
    N --> X{"readCompletion"}
    X -->|错误| E["记录失败和安全诊断"]
    X -->|正文| V["业务校验 / 格式处理<br/>出题还需 checkBatch"]
    V -->|无效| E
    V -->|有效或允许部分| W["写入业务结果 / 摘要"]
    E --> Z["finally: 用量和诊断"]
    W --> Z
    Z --> F["解锁，页面显示状态"]
```

[ai.ts](../src/features/ai/ai.ts) 是共享 AI 服务层。先看 `request` 与 `sendCompletion`；再从具体页面找到调用的函数。结构化业务默认要求 JSON（如导入、判题），讲解类返回 Markdown。

| AI 入口 | 上层页面 | 共用服务函数 | 结果存放 |
|---|---|---|---|
| 出题 | ImportView / tasks | processJob | 临时 Result；保存后 Bank |
| 本题追问 | Panels.tsx / Tutor | ask | Entry.messages |
| 保存题目解析 | AnswerFeedback | generateQuestionExplanation | Question.explanation |
| 问答题判分 | usePractice | grade | Entry.result / Round |
| 资料问答/学习总结 | StudyAiPanel | studyContextAsk | session scope 的 Turn[] |
| 助手 | AssistantView | chatWithAssistant | AssistantState.sessions |
| 章节资料 | MaterialsView / tasks | generateChapterNotes | Bank.notes |
| 缺词/查词 | WordLookup | lookupMissingWord / lookupWord | dictionaryAdditions |
| 记忆整理/向量 | GlobalMemorySettings 等 | organizeGlobalMemory / createEmbedding | AssistantState.globalMemory |

请求锁：[requestState.ts](../src/features/ai/requestState.ts) / `runAiRequest` 同步检查 busy 并占用 key，Map 里的快照由 useSyncExternalStore 订阅。页面切换不会清空这个 Map；普通组件 state 则可能被卸载。因此**AI 是否在运行不能只看按钮局部 state**。助手、判题、导入另有 App 层锁或任务管理。

### 6.2 三种“成功”不能混为一谈

| 层次 | 例子 |
|---|---|
| HTTP 成功 | 服务商返回 200 + finish_reason=stop |
| 内容格式成功 | 返回可解析的 JSON 或非空正文 |
| 业务成功 | 有通过题目校验的记录、可用的译义、合法判题结果 |

出题 200 但无题，可能是业务校验失败。不能把一次失败自动视为未收费；应读取服务商返回的 usage。

`usage.ts` 记录每次请求，`Usage.id` 用来关联具体回复，`accountOf(bank)` 返回题库计费归属。诊断 [diagnostics.ts](../src/features/ai/diagnostics.ts) 记录脱敏结果、耗时、字符及 Token，和业务正文分开。部分结果及失败可能仍被计费。

## 7. 全局记忆三模式（M10）

```mermaid
flowchart LR
    R["已成功的业务请求"] --> S["同次响应附短摘要<br/>memoryRuntime"]
    S --> MODE{"记忆模式"}
    MODE -->|text| T["文字记忆 records"]
    MODE -->|hybrid| T
    MODE -->|hybrid| E["尝试 Embedding<br/>兼容向量与原文"]
    MODE -->|vector| P["pending 待同步"]
    P -->|"向量成功"| V["向量记忆 records"]
    P -->|"失败"| B["保留待同步<br/>依赖记忆的问答受阻"]
    T --> Q["相关性检索<br/>retrieveGlobal"]
    E --> Q
    V --> Q
    Q --> C["记忆内容和偏好<br/>进入相关 AI 对话上下文"]
```

**写入与读取不同**：有效答疑、判题和学习总结等可产生摘要；题目录入、章节整理等批量请求不逐项写入，保存/完成后由 recordStudyAggregate 生成一条已整理的记录。真实助手、题目追问与资料提问的短 userCue 可供整理画像，userProfile.ts 依据独立提问/明确偏好及真实判题证据更新画像字段；手动字段优先。，当前 `isConversational` 中的对话类请求（助手、本题追问、资料问答、学习总结、生成题目解析）才检索记忆及讲解偏好。记忆整理、向量化、校验模型不递归产生业务摘要。

| 切换 | 状态 / 保护 |
|---|---|
| text → hybrid | 不全量向量化旧记忆；保留旧文本，新增开始尝试索引 |
| hybrid → text | 停止向量检索和写入；已有向量保留用于之后兼容检索 |
| 其他模式 → vector | 先明确确认，再生成/复用向量；全部匹配才切至 vector |
| vector 迁移失败 | 保留原模式；已生成的阶段性向量可用于下次确认后的续用，不参与搜索 |
| vector 新写入失败 | 保留 pending，不能静默回退文本 |
| vector → text/hybrid | 从向量记录的原文恢复文本记录 |

向量配置用 indexKey（endpoint、模型、维度）标识，不同索引不应混用。自动整理条件见 `organizationDue`：开启且有事件，当未整理 >=20 条或达到约 24 小时时间条件，App 可见且有密钥时定期检查；有失败尝试冷却时间，非后台常驻服务。整理可能收费。

入口：[GlobalMemorySettings.tsx](../src/features/ai/GlobalMemorySettings.tsx) → [ai.ts](../src/features/ai/ai.ts) → [memoryRuntime.ts](../src/features/ai/memoryRuntime.ts) / `appendMemory`、`changeMode`、`recordBusinessMemory` → [globalMemory.ts](../src/features/ai/globalMemory.ts) / `queueRecord`、`attachVector`、`retrieveGlobal`。  
角色人设由 [themePersona.ts](../src/features/ai/themePersona.ts) / `resolvePersona` 决定，人设默认开启（可关闭）；用户自写优先于主题默认。讲解偏好与用户画像是其他字段。

## 8. 资料、阅读与字典（M08 / M11）

```mermaid
flowchart TD
    A["资料库"] --> B["独立资料 MaterialDoc / 题库资料 Page"]
    A --> C["点击生成章节资料"]
    C --> D["generateChapterNotes"]
    D --> E["Bank.notes：ChapterNote[]"]
    E --> F["ChapterKnowledgeMap / MindMap"]
    E --> G["正文 / PagedStudyText"]
    F -->|"节点定位"| G
    G --> H["标注与笔记"]
    G --> I["资料问答 StudyAiPanel"]
    G --> J["选词 WordLookup"]
    J --> K{"本地词典是否命中"}
    K -->|命中| L["免费展示"]
    K -->|未命中且用户点击AI| M["lookupMissingWord"]
    M -->|确认| N["dictionaryAdditions 持久收录"]
    M -->|不确认/失败| O["不收录"]
```

[MaterialsView.tsx](../src/features/materials/MaterialsView.tsx) 汇集入口；章节笔记按 section 匹配，节点引用 refs 连接原文 Page。知识导图负责可视化与节点跳转，不另造知识内容。阅读分页与渲染逻辑见 [readingPages.ts](../src/features/reading/readingPages.ts)、[PagedStudyText.tsx](../src/features/reading/PagedStudyText.tsx)、[MarkdownText.tsx](../src/shared/MarkdownText.tsx)。
资料问答的 scope 随页面/章节上下文区分；回复过长时以续写、语义分页管理。词典有效收录保存于 Data，而查询按钮 busy 状态是临时的。

## 9. 保存、退出、更新和发版（M13–M15）

```mermaid
flowchart LR
    S["修改 Data"] --> W["useAppData save(next)"]
    W --> IDB["IndexedDB: study/state"]
    W --> TXT["memory-text"]
    W --> VEC["memory-vector"]
    W --> CFG["本机配置快照"]
    IDB --> B["exportBackupJson / JSON 备份"]
    B --> P["parseBackupJson / migrateData"]
    P --> S
    IDB -->|"重启"| R["restore"]
    TXT --> R
    VEC --> R
    R --> S
```

[storage.ts](../src/core/storage.ts) 同一事务读写 study、memory-text 与 memory-vector。字体二进制使用 fonts store；更新偏好不混进学习备份。普通退出后已保存的 Bank、Entry、Run、记忆能恢复，未保存的后台任务不自动重发；迁移时把旧的请求中用量标成已中断。

### 更新检测

`useUpdates`（[UpdateNotice.tsx](../src/features/updates/UpdateNotice.tsx)）状态：idle → checking → done(latest)/failed；done 后 compare version，决定是否发现新版本。公告由本机版本和当前版本的“不要再显示”控制，和下载统计无关。

### 发布链路

```mermaid
flowchart LR
    A["TypeScript + React + CSS + art"] --> B["npm run build<br/>build.mjs"]
    B --> H["dist/index.html 和 ExamPass.html"]
    H --> AND["android.sh → APK"]
    H --> WIN["windows.sh → EXE"]
    AND --> REL["release.sh<br/>校验、安装包、下载页面"]
    WIN --> REL
    REL --> DEP["deploy-download.py<br/>SSH 部署 ZIP"]
    DEP --> N["已有 Nginx 静态目录"]
    N --> V["version.json / 下载文件"]
```

`npm run version:set -- 0.5.7` 同步应用包版本、Android versionCode、Windows 版本及日志占位。签名由本机已有 keystore 决定，不是安装包 SHA-256 文件校验值。部署不是 git push，也不是安装更新。分别验收构建、签名、部署和下载。下载量只靠现有 Nginx/cron，不存在 DAU 后端。

## 10. 建议用三个半小时以内的小练习建立掌控感

| 次数 | 只读这些文件 | 亲手验证 |
|---|---|---|
| 第 1 次：45 分钟 | quiz.ts 的类型；ImportView.tsx、files.ts、batch.ts、tasks.ts | 先导入只有两题的 TXT，观察原文 Page、Job、Result 和最终 Bank 关联；再比较答案表与逐题答案 |
| 第 2 次：35 分钟 | session.ts、currentQuestion.ts、usePractice.ts、progress.ts | 抽 2 道题，一道答对一道标不会；看 Entry、Attempt 和 Round，理解错题和本轮统计 |
| 第 3 次：45 分钟 | ai.ts 的 request、completion.ts、requestState.ts、usage.ts | 利用模拟 AI 测试，观察请求中、已返回、HTTP 200 但业务失败；不用消耗真实 API Key |
| 第 4 次：30 分钟 | useAppData.ts、storage.ts、globalMemory.ts | 找出数据保存位置，导出一份备份并阅读 JSON，理解 text / hybrid / vector 的差别 |

不用一晚上全读完。每读一个函数，回答三件事：**输入是什么、输出是什么、改动哪个状态。** 真正复杂的调用才读细节，纯 UI 组件先看 props，不需要背 CSS。

### 本地辅助命令

在项目根目录运行：

```bash
# 找到函数及所有调用处
rg -n 'processJob\(' src
rg -n 'saveGeneratedExplanation|generateQuestionExplanation' src
rg -n 'function record|function newRun' src/features/practice

# 单独运行核心业务测试
node --experimental-strip-types --test tests/quiz.test.mjs tests/tasks.test.mjs
node --experimental-strip-types --test tests/question-explanation.test.mjs
```

测试中的输入和预期输出是理解业务规则的最好示例。浏览器开发者工具使用 React 界面、Console 和 IndexedDB（Application）观察自建示例，不要拿真实 API Key 或重要题库直接修改；先用备份或独立测试环境。

### 11. 0.5.8 图片问答补充

```mermaid
flowchart LR
    A["选择图片 / Android 拍照"] --> B["ChatImagePicker<br/>读取、压缩、预览"]
    B --> C["本地图片草稿<br/>最多3张"]
    C -->|"移除"| B
    C -->|"点击发送 + scope 锁"| D["DialogMessage.images"]
    D --> E["chatImages.messagePayload<br/>text + image_url"]
    E --> F["ai.request"]
    F -->|"模型支持图像"| G["模型回答 / 用量与诊断"]
    F -->|"不支持/接口异常"| H["提示切换模型<br/>不自动重试"]
    G --> I["消息历史或临时资料问答"]
```

图片选择本身不联网、不扣费；每张原始文件最多 15 MB，本机压缩到适合发送的 JPEG 并限制尺寸。问答历史仍按会话/题目范围隔离，模型请求最多包含最近 3 张兼容图片；更早图片不重复发送。正文和附件共用原有 Token 消费账本。图片不会进入全局记忆向量库作为原始照片，仍仅通过业务摘要参与记忆。官方 `deepseek-flash` 支持图像输入，`deepseek-v4-pro` 不支持；第三方兼容接口按其实际能力处理。

文件：[ChatImagePicker.tsx](../src/features/ai/ChatImagePicker.tsx)、[chatImages.ts](../src/features/ai/chatImages.ts)、[ai.ts](../src/features/ai/ai.ts)、[Panels.tsx](../src/shared/Panels.tsx) 的 Tutor、[AssistantView.tsx](../src/features/ai/AssistantView.tsx)、[StudyAiPanel.tsx](../src/features/ai/StudyAiPanel.tsx)。[Android MainActivity.java](../android/MainActivity.java) 相机通过临时缓存文件与系统相机连接，不把图片上传给模型之外的服务。实际手机相机仍需真机验收。
