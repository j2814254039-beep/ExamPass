# ExamPass 源码导航

先看 [中文版产品需求与模块追踪](../docs/product-requirements-0.5.7.md) 和 [状态流转与源码阅读指南](../docs/state-flow-guide.md)，再用本页查找具体文件。

找一个功能时，先看 `features/` 下的同名目录。页面、业务规则和专属样式放在一起。跨页面交互从 [App.tsx](app/App.tsx) 和 [StudyPages.tsx](app/StudyPages.tsx) 追踪。

| 想改什么 | 去哪里 | 主要入口 |
| --- | --- | --- |
| 首页、新手引导 | `features/home/` | HomeView、QuickStart |
| 题库管理、收藏、示例、合并与去重 | `features/banks/` | BankManageView、FavoritesView、example、merge、dedupe |
| 文件选择、解析、批量出题、核对入库 | `features/import/` | ImportView、picker、files、batch、tasks、useImportTasks |
| 练习设置、抽题、进度和历史记录 | `features/practice/` | PracticeSetupView、session、progress、StudyViews |
| 答题、切题、判分与计时 | `features/practice/` | PracticeView、currentQuestion、usePractice、useQuestionTimer |
| 输入控件、提交按钮、答案解析与答题卡 | `features/practice/` | AnswerFields、AnswerControls、AnswerFeedback、AnswerSheet |
| 资料库、章节考点、思维导图和原文定位 | `features/materials/` | MaterialsView、ChapterKnowledgeMap、MindMap、mapLayout |
| 阅读设置、关键词、标注与笔记 | `features/reading/` | Reading、Annotations、PagedStudyText、readingPages |
| 查词、词库和授权 | `features/dictionary/` | WordLookup、dictionary、ecdict.tsv.gz |
| AI 请求、全局记忆、助手和资料问答 | `features/ai/` | ai、globalMemory、memoryRuntime、GlobalMemorySettings、AssistantView、StudyAiPanel |
| 资料选段、复制上下文与回复格式 | `features/ai/` | studyContext、studyPrompt、questionContext、CopyContextButton、outputFormat |
| 请求诊断与回复解析 | `features/ai/` | diagnostics、completion |
| 设置页、诊断日志与 API 配置教程 | `features/settings/` | SettingsView、DiagnosticsPanel、ApiGuide |
| 计费与用量 | `features/usage/` | usage、UsageView |
| 更新检查与提醒 | `features/updates/` | updates、UpdateNotice |

## 应用入口与跨页状态

- [AppShell](app/AppShell.tsx) 负责主题、导航栏、消费明细和页面布局。[AppDialogs](app/AppDialogs.tsx) 负责弹窗。
- [useAppData](app/useAppData.ts) 连接本地存储和 AI 配置。新手引导有独立的示例数据，[useTour](app/useTour.ts) 保存步骤和回退快照。
- [useNavigation](app/useNavigation.ts) 负责页面、弹窗、资料定位和返回目标。[useStudy](app/useStudy.ts) 负责开始练习、切换题库、查看报告和恢复滚动位置。
- 练习和导入任务的 Hook 在应用层调用。临时离开练习页时，计时暂停，返回后可继续。导入页关闭后，后台任务也能继续运行。

## 跨功能文件

- `app/` 还包含基础布局、响应式样式、页面动效和构建注入的类型声明。
- `core/` 包含题目数据与校验规则、存储、备份导出和设备通信。
- `shared/` 包含共用样式、跨页面面板、剪贴板操作和 Markdown 渲染。设置表单、密钥表单、题目出处和题内导师目前在 `Panels.tsx`。
- `themes/` 包含主题组件、动效和主题样式。图片、图标及引导截图统一在 `art/`。
- 首页的统计面板、刷题报告和分页工具目前在 `features/practice/StudyViews.tsx`。

## 修改后检查

新增样式表或移动静态资源时，检查 `../scripts/build.mjs` 中的嵌入路径和样式顺序。项目生成单文件应用，移动文件也要检查测试、词库生成和下载页脚本中的路径。

从项目根目录依次运行 `npm run build`、`npm test` 和 `npm run test:ui`。界面测试使用刚构建的页面。
