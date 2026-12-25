# ExamPass 源码导航

找一个功能时，先看 `features/` 下的同名目录。页面、业务规则和专属样式放在一起。涉及多个页面的导航与状态切换，从 `app/App.tsx` 追踪。

| 想改什么 | 去哪里 | 主要入口 |
| --- | --- | --- |
| 首页、新手引导 | `features/home/` | HomeView、QuickStart |
| 题库管理、示例、合并与去重 | `features/banks/` | BankManageView、example、merge、dedupe |
| 文件选择、解析、批量出题、核对入库 | `features/import/` | ImportView、picker、files、batch、tasks |
| 练习设置、抽题、进度和历史记录 | `features/practice/` | PracticeSetupView、session、progress、StudyViews |
| 资料库、章节考点和原文定位 | `features/materials/` | MaterialsView |
| 阅读设置、关键词、标注与笔记 | `features/reading/` | Reading、Annotations、PagedStudyText、readingPages |
| 查词、词库和授权 | `features/dictionary/` | WordLookup、dictionary、ecdict.tsv.gz |
| AI 请求、全局记忆、助手和资料问答 | `features/ai/` | ai、globalMemory、memoryRuntime、GlobalMemorySettings、AssistantView、StudyAiPanel |
| API 配置教程 | `features/settings/` | ApiGuide |
| 计费与用量 | `features/usage/` | usage、UsageView |
| 更新检查与提醒 | `features/updates/` | updates、UpdateNotice |

## 跨功能文件

- `app/` 包含应用入口、主答题界面、全局样式和构建注入的类型声明。
- `core/` 包含题目数据与校验规则、存储、备份导出和设备通信。
- `shared/` 包含跨页面面板、剪贴板操作和 Markdown 渲染。设置页、密钥表单、题目出处和题内导师目前在 `Panels.tsx`。
- `themes/` 包含主题组件、动效和主题样式。图片、图标及引导截图统一在 `art/`。
- 首页的统计面板、刷题报告和分页工具目前在 `features/practice/StudyViews.tsx`。

## 修改后检查

新增样式表或移动静态资源时，检查 `../scripts/build.mjs` 中的嵌入路径和样式顺序。项目生成单文件应用，移动文件也要检查测试、词库生成和下载页脚本中的路径。

从项目根目录依次运行 `npm run build`、`npm test` 和 `npm run test:ui`。界面测试使用刚构建的页面。
