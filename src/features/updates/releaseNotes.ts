/** Bundled release notes. Keep this entry list in sync with package.json when releasing. */
export type ReleaseNote = { version:string; title:string; announcement:string; added:string[]; fixed:string[] }
export const releaseNotes: ReleaseNote[] = [
  {
    version:'0.5.4',title:'思维导图与资料问答',
    announcement:'章节导图和正文现在可以互相定位。资料问答达到长度上限时，已收到的内容会保留，你可以直接调整上限再继续回答。',
    added:[
      '点击导图节点预览正文，也能从正文返回对应节点。支持全屏、拖动和双指缩放。',
      '用「复制上下文」带走问题和相关资料，粘贴给其他 AI。复制不消耗 Token。',
      '在「设置 → AI 渠道与参数」选择资料问答回复上限，或跟随模型默认值。',
      '题内答疑和章节笔记按需使用分段、加粗、列表与易错提醒。',
      '设置中可查看、复制和导出最近 100 条本机 AI 诊断日志。',
    ],
    fixed:[
      '长章节按问题选取相关片段，减少遗漏后半章内容的情况。',
      '资料问答失败时显示具体原因和诊断编号，支持用精简资料重试。',
    ],
  },
  {
    version:'0.5.3',title:'AI 请求状态与学习体验',
    announcement:'AI 请求跨页面保持进行中状态，避免重复扣费；修复长回复滚动，完善知识结构图操作。',
    added:['知识结构图支持独立分支折叠、全部展开/收起、横纵布局、缩放与重置视图。'],
    fixed:['AI 请求状态跨页面保持，防止相同任务重复提交，完成结果仍能查看。','聊天消息按实际内容高度展开，长回复可上下滑动至末尾，同时保持手机端 Markdown 与代码块宽度。','命运石之门世界线小数点采用独立短发光管。'],
  },
  {
    version:'0.5.2',title:'学习体验与资料可视化',
    announcement:'学习记录现在支持图表，资料可切换知识结构图。资料问答按轮次整理，长回复支持分页；本次还改进了主题人设和手机布局。更新前建议备份本地资料。',
    added:[
      '学习记录：作答分布、每日练习量柱状图、正确率趋势及日期筛选。',
      '章节资料：可点击的知识结构图，概念生成附实际示例、重点和 Markdown。',
      '角色主题默认人设，自定义优先且切换主题不覆盖；快捷 AI 模板改为小卡片。',
      '单轮结果统计色块、自定义单次刷题数，以及更新日志和启动公告。',
      'AI 回复精确关联本次费用与 Token，统一计入消费明细。',
    ],
    fixed:[
      '修复长章节名称导致手机练习设置页面被撑宽。',
      '修复 AI Markdown 回复超出气泡、Dart async* 等符号导致粗体失效。',
      '资料问答区分提问和回复，长回复按语义分页、支持页码跳转，旧问答可折叠。',
    ],
  },
  {
    version:'0.5.1',title:'更新检测与交互改进',
    announcement:'本版本完善启动更新检查和练习交互。',
    added:['每次启动检查更新，可关闭自动检查或跳过指定版本。','新增 GitHub 与 Gitee 备用项目地址；版本检查结果用颜色区分。','统一 Markdown 排版、代码复制、练习进度与答案对照。'],
    fixed:['改进移动端答题布局及 AI 等待反馈。'],
  },
  {
    version:'0.5.0',title:'复习与 AI 记忆',
    announcement:'复习流程和本地记忆管理改进。',
    added:['支持按章节与筛选条件分批复习，章节资料、长文分页、AI 查词补录。','全局 AI 记忆三模式、讲解偏好、人设选择和主题动效。','备份与数据迁移、命运石之门主题。'],
    fixed:['完善答题判定和资料导入流程。'],
  },
  {
    version:'0.4.0',title:'本地学习与消费明细',
    announcement:'支持本机记录 AI 用量和学习进度。',
    added:['新增 AI 请求用量与费用明细，区分已知费用和估算。','本地题库、复习记录及资料导入。'],
    fixed:[],
  },
]
export function releaseFor(version:string):ReleaseNote|undefined{return releaseNotes.find(r=>r.version===version)}
