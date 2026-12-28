import type { Data } from './data.ts'
import type { useAppData } from '../hooks/useAppData.ts'
import type { useNavigation } from '../hooks/useNavigation.ts'
import type { useStudy } from '../hooks/useStudy.ts'

export type AppProps = { data: Data; save?: (value: Data) => Promise<void> }

export type AppData = ReturnType<typeof useAppData>

export type Tab = '首页' | '练习' | '记录' | '资料库' | '助手' | '收藏'

export type PageView = Tab | '题库' | '导入资料' | '设置' | '完成' | '核对题目' | '题库管理' | '刷题设置'

export type Modal = '单词查询' | '答题卡' | '重置进度' | '删除题库' | '评分设置' | '场次确认' | null

export type Navigation = ReturnType<typeof useNavigation>

export type Study = ReturnType<typeof useStudy>
