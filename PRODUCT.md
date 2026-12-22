# ExamPass

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

用户委托技术选型。Android 和 Windows 使用本地 WebView 加载同一份离线界面，独立 HTML 供预览。

## Users

学生在期末或其他考试前，用自己的课件核对老师的原题。

## Product Purpose

首页按题库和章节展示进度，点「继续当前题目」恢复作答。支持批量导入、核对出处、按模板仿题、题内追问和错题重练。

## Operating Context

个人设备独立存储，已有练习可以离线使用。用户自备密钥，默认请求 DeepSeek，安装版可自行配置兼容服务。

## Product Principles

- 保留题目原文和选项，清楚标记非原题。
- 只提原题时遇到空结果也不补题。合并模式每次提交只请求一次，逐文件模式明确告知额外调用。
- 分开说明题目、答案和解析各自的依据。
- 作答与查阅可往返，保留作答进度。

## Evidence on Hand

[需求](docs/requirements.md)、[样例](docs/examples.md)和[当前验证范围](docs/preview.md)记录产品边界。真实模型的出题质量仍需按课程评估。
