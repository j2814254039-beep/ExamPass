import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  Check,
  FileUp,
  KeyRound,
  List,
  Play,
} from 'lucide-react'
import type { Bank } from './quiz.ts'
import { serviceOrigin } from './ApiGuide.tsx'
import type { KeyProps } from './Panels.tsx'

const topics = ['首页', '练习', '资料库', '题库', '收藏', '设置', '导入资料', '助手'] as const
export type IntroPage = (typeof topics)[number]
export function isIntroPage(page: unknown): page is IntroPage {
  return topics.some((name) => name === page)
}

type Props = {
  page: IntroPage
  bank?: Bank
  keys: KeyProps
  go: (page: IntroPage) => void
  openSetup: (action: 'guide' | 'secret' | 'guide-check') => void
  dismiss: () => void
  answered: boolean
  canSubmit: boolean
  short: boolean
  cited: boolean
}

const titles: Record<IntroPage, string> = {
  首页: '选择起点',
  练习: '做题与解析',
  资料库: '原文与笔记',
  题库: '错题重练',
  收藏: '收藏与回顾',
  设置: '配置 API',
  导入资料: '导入与合并',
  助手: 'AI 助手',
}

export function QuickStart({
  page,
  bank,
  keys,
  go,
  openSetup,
  dismiss,
  answered,
  canSubmit,
  short,
  cited,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const route = useRef<IntroPage[]>([])
  useEffect(() => {
    const history = route.current
    if (page === '首页') route.current = ['首页']
    else if (history.at(-2) === page) history.pop()
    else if (history.at(-1) !== page) history.push(page)
    setExpanded(false)
    heading.current?.focus({ preventScroll: true })
  }, [page])
  const official = serviceOrigin(keys.apiUrl) === 'https://api.deepseek.com'
  const home = page === '首页'
  const title = page === '资料库' ? '资料' : page === '设置' ? 'API' : page === '导入资料' ? '导入' : page
  const steps: Record<IntroPage, [string, string, IntroPage?, string?]> = {
    首页: [
      bank ? '从一道题开始复习' : '从一份练习资料开始',
      bank
        ? '先试试「' + bank.name + '」，做完就能看解析、查原文。无需密钥，也不花钱。'
        : '可以导入自己的资料，或在下方恢复示例题库，离线试做。',
    ],
    练习: !bank
      ? ['还没有练习题', '导入资料或恢复示例题库后，就能做题、查原文。', '导入资料', '导入我的资料']
      : [
          answered
            ? '读完解析，回到原文核对'
            : canSubmit
              ? short
                ? '选一种判题方式'
                : '提交后就能看到解析'
              : '先试着回答下面这道题',
          answered
            ? '点「查看题目出处」定位课件。想再练一次，点书签收藏这道题。'
            : short
              ? '写下答案后可自行核对，或使用已配置的 AI 判题。点「不会」会将题目加入错题本。'
              : canSubmit
                ? '点「提交答案」查看结果和文字解析。想追问时，点题目右上角的「问 AI」。'
                : '选出或填入答案，点「提交答案」。拿不准时可以点「不会」，这道题会进入错题本。',
          '资料库',
          '下一步，查资料',
        ],
    资料库: [
      cited ? '找到这道题的原文了' : '看考点，也能记下自己的理解',
      cited
        ? '找到标有「当前题出处」的原文，长按或拖选一段文字就能标注。点「返回当前题」继续做题。'
        : '切换到「原始文件与出处页」查看课件。长按或拖选文字添加标注，也可以直接写笔记。',
      '题库',
      '下一步，看题库',
    ],
    题库: [
      '把错过的题集中再练一次',
      '在题库下点「错题本」重练错题。点「管理题库」按章节、题型整理，也能查看每个题库的 AI 费用。',
      '收藏',
      '下一步，看收藏',
    ],
    收藏: [
      '考前回看收藏的题',
      '做题时点书签收藏，再点一次就能取消。这里可以按题库或题干搜索，直接回到练习。',
      '设置',
      '下一步，配置 API',
    ],
    设置: [
      keys.ready ? '密钥已保存，可以检查连接' : official ? '用 DeepSeek 出题和讲题' : '连接当前 AI 服务',
      keys.ready
        ? '校验只查询可用模型，不会发送课件。想了解每次用了多少钱，可以打开「AI 消费明细」。'
        : official
          ? 'API Key 是软件调用 AI 的专用密钥。创建后立即复制，关闭窗口就无法再次查看。AI 按用量计费，离线刷题可以跳过。'
          : '请填写当前服务商的密钥。离线练习无需配置。',
      '导入资料',
      keys.ready ? '下一步，导入资料' : '暂不配置，去导入',
    ],
    导入资料: [
      '先用一份小文件试试',
      '选文件、文件夹或粘贴文字。选择新建或合并到已有题库，再提取原题。生成后还可以改选题库，AI 去重由你决定。' +
        (keys.ready ? '' : ' 有标准答案时可用下方的离线提取。'),
    ],
    助手: [
      '给每门课开一个会话',
      '可以向助手提问或制定复习计划。想针对原题追问，在练习页点「问 AI」。在设置中管理助手使用的密钥、记忆与人设。',
      '设置',
      '配置 API',
    ],
  }
  const [headline, copy, next, label] = steps[page]
  return (
    <section
      className={'card quick-start' + (home ? ' intro-home' : '')}
      aria-label="新手引导"
      data-guide={page}
      data-state={answered ? 'answered' : canSubmit ? 'ready' : 'start'}
    >
      <div className="intro-top">
        <button
          type="button"
          className="intro-topics"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <List />
          新手引导 <span aria-current="step">{title}</span>
          <ChevronDown />
        </button>
        <button type="button" className="link" onClick={dismiss}>
          跳过引导
        </button>
      </div>
      {expanded && (
        <div className="intro-list" role="group" aria-label="选择引导步骤">
          {topics.map((topic, i) => (
            <button
              key={topic}
              type="button"
              aria-pressed={topic === page}
              aria-label={'引导第 ' + (i + 1) + ' 步，' + topic}
              onClick={() => {
                setExpanded(false)
                go(topic)
              }}
            >
              {titles[topic]}
            </button>
          ))}
        </div>
      )}
      <div className="intro-copy">
        <h2 ref={heading} tabIndex={-1} aria-live="polite">
          {headline}
        </h2>
        <p>{copy}</p>
      </div>
      {home ? (
        <div className="intro-routes">
          {bank && (
            <button type="button" className="solid" onClick={() => go('练习')}>
              <Play />
              先做一道题
              <ArrowRight />
            </button>
          )}
          <button type="button" className={bank ? 'outline' : 'solid'} onClick={() => go('导入资料')}>
            <FileUp />
            导入我的资料
          </button>
          <button type="button" className="outline" onClick={() => go('设置')}>
            <KeyRound />
            配置 API
          </button>
        </div>
      ) : (
        <div className="intro-actions">
          <button
            type="button"
            className="link intro-prev"
            aria-label="引导上一步"
            onClick={() => go(route.current.at(-2) ?? '首页')}
          >
            <ArrowLeft />
            上一步
          </button>
          {page === '设置' && (
            <>
              {!keys.ready && official && (
                <button type="button" className="outline" onClick={() => openSetup('guide')}>
                  <BookOpen />
                  看图获取密钥
                </button>
              )}
              <button
                type="button"
                className="solid"
                onClick={() => openSetup(keys.ready ? 'guide-check' : 'secret')}
              >
                {keys.ready ? '去校验' : '已有密钥，去填写'}
              </button>
            </>
          )}
          {page === '导入资料' && (
            <button type="button" className="link" onClick={() => go('助手')}>
              认识 AI 助手
            </button>
          )}
          {next && (
            <button type="button" className={page === '设置' ? 'link' : 'outline'} onClick={() => go(next)}>
              {label}
              <ArrowRight />
            </button>
          )}
          {(!next || page === '助手' || (page === '资料库' && cited)) && (
            <button type="button" className="solid" onClick={dismiss}>
              完成引导
              <Check />
            </button>
          )}
        </div>
      )}
    </section>
  )
}
