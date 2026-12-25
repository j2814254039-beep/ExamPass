import { WordLookup } from '../features/dictionary/WordLookup.tsx'
import { Panel, KeyForm } from '../shared/Panels.tsx'
import type { ReactNode } from 'react'
import type { AppData } from './useAppData.ts'
import type { Navigation } from './useNavigation.ts'
import type { Study } from './useStudy.ts'

export function AppDialogs({
  app,
  nav,
  study,
  sheet,
}: {
  app: AppData
  nav: Navigation
  study: Study
  sheet: ReactNode
}) {
  const { modal, closeModal } = nav
  const { lookup, resetTarget, removing, removeBank, resetProgress } = study
  const { data, bank, stored, setStored, keys } = app
  const { ready } = keys
  const resetBankObj = data.banks.find((b) => b.id === (resetTarget || bank?.id)) || bank

  if (!modal) return null
  return (
    <Panel key={modal} title={modal} close={closeModal}>
      {modal === '单词查询' && (
        <WordLookup
          ready={ready}
          {...lookup}
          additions={stored.dictionaryAdditions ?? {}}
          usage={stored.usage??[]} usageIds={stored.dictionaryUsageIds??{}}
          onAdd={(word, explanation, usageId) =>
            setStored((d) => ({
              ...d,
              dictionaryAdditions: { ...d.dictionaryAdditions, [word]: explanation },
              ...(usageId?{dictionaryUsageIds:{...d.dictionaryUsageIds,[word]:usageId}}:{}),
            }))
          }
        />
      )}
      {modal === '答题卡' && <div className="sheet">{sheet}</div>}
      {modal === '评分设置' && (
        <>
          <p>
            AI
            判题需要提交本题、作答、参考答案和评分标准。也可以关闭此窗口，有参考答案时自行核对，无参考答案时暂存待判定。
          </p>
          <KeyForm keys={keys} />
          {ready && (
            <button className="solid" onClick={closeModal}>
              返回答题
            </button>
          )}
        </>
      )}
      {modal === '删除题库' && (
        <>
          <p>
            从本机删除「{data.banks.find((b) => b.id === removing)?.name}
            」及其资料片段、作答、对话、错题、收藏和个人笔记？
          </p>
          {removing === 'sample' && <small>以后可以恢复示例题目，已删除的练习记录无法恢复。</small>}
          <small>本机累计仍保留匿名消费记录。</small>
          <button className="danger" onClick={removeBank}>
            确认删除
          </button>
        </>
      )}
      {modal === '重置进度' && resetBankObj && (
        <>
          <p>清除「{resetBankObj.name}」本轮作答，保留历史、错题、对话、收藏和个人笔记。</p>
          <button
            className="solid"

            onClick={() => resetProgress(resetBankObj)}
          >
            重新开始
          </button>
        </>
      )}
    </Panel>
  )
}
