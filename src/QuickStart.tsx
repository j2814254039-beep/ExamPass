import { useEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, Check, KeyRound } from 'lucide-react'
import type { Bank } from './quiz.ts'
import { serviceOrigin } from './ApiGuide.tsx'
import type { KeyProps } from './Panels.tsx'

const topics = ['首页', '练习', '资料库', '题库', '收藏', '设置', '导入资料'] as const
export type IntroPage = (typeof topics)[number]
export function isIntroPage(page: unknown): page is IntroPage {
  return topics.some((name) => name === page)
}

type Props = {
  page: IntroPage
  bank?: Bank
  keys: KeyProps
  go: (page: IntroPage) => void
  openSetup: () => void
  dismiss: () => void
}

export function QuickStart({ page, bank, keys, go, openSetup, dismiss }: Props) {
  const step = topics.indexOf(page)
  const last = step === topics.length - 1
  const official = serviceOrigin(keys.apiUrl) === 'https://api.deepseek.com'
  const guide: Record<IntroPage, [string, string, string]> = {
    首页: [
      bank ? '先试一道题，看看原文和解析' : '从一份练习资料开始',
      bank
        ? '刷题不用联网，也不用填密钥。可以直接试做，或在下方选章节、题型和题量。'
        : '在下方恢复示例题库就能离线试做。也可以直接导入自己的资料，跟着引导创建题库。',
      bank ? '先做一道题' : '导入我的资料',
    ],
    练习: [
      bank ? '提交答案，查看解析' : '有了题库就能开始练习',
      '点题目上方的来源标签查原文，点书签收藏。问答题可自行核对。配置密钥后，还能用「问 AI」追问或让 AI 判分。',
      '下一步，查资料',
    ],
    资料库: [
      '跟着题目找回课件原文',
      '从题目点进来会定位到引用的内容。也可以搜索关键词、按章看笔记，再点「返回当前题」继续作答。只想存资料，可以在这里添加文件。',
      '下一步，看题库',
    ],
    题库: [
      '每个题库都有自己的错题本',
      '答错或标记「不会」的题会自动收进错题本。选中一个题库，点「错题本」集中重练，点「管理题库」查看章节和题型。',
      '下一步，看收藏',
    ],
    收藏: [
      '把考前想回看的题留在这里',
      '做题时点书签就能收藏，再点一次可以取消。在这里按题库筛选或搜索题干，点开题目就能继续练习。',
      '下一步，配置 API',
    ],
    设置: [
      keys.ready
        ? '密钥已保存，可以检查连接'
        : official
          ? '连接 DeepSeek（可选）'
          : '配置当前 AI 服务（可选）',
      (keys.ready
        ? '点「校验并获取模型」检查连接。在「AI 消费明细」查看每笔请求和题库费用。'
        : official
          ? 'API Key 是让软件调用 AI 的密钥。跟着下方图解创建，立即复制，粘贴保存后点「校验并获取模型」。AI 服务按用量计费。'
          : '请使用当前服务商的密钥。要用 DeepSeek 官方密钥，请先在下方恢复默认接口。') +
        '在设置里还可以换主题、选讲解风格、管理学习备忘。',
      keys.ready ? '下一步，导入资料' : '暂不配置，去导入',
    ],
    导入资料: [
      '用自己的课件生成练习',
      '选文件、文件夹或粘贴文字。默认只提取原题，也能补题或按样卷仿题。多份文件可合并或逐个处理，完成后核对并保存。没配密钥？用下方「离线本地提取已有题目」试试带答案的题。',
      '完成引导',
    ],
  }
  const [title, text, action] = guide[page]
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [page])

  return (
    <>
      <div className="intro-backdrop" aria-hidden="true" />
      <section className="card quick-start" aria-label="新手引导">
      <div className="between intro-top">
        <strong>
          新手引导{' '}
          <span>
            {step + 1} / {topics.length}
          </span>
        </strong>
        <button className="link" onClick={dismiss}>
          跳过引导
        </button>
      </div>
      <div role="group" className="intro-topics" aria-label="选择引导步骤">
        {topics.map((topic, i) => (
          <button
            key={topic}
            aria-label={'引导第 ' + (i + 1) + ' 步，' + topic}
            aria-current={page === topic ? 'step' : undefined}
            onClick={() => go(topic)}
          >
            {topic === '设置' ? 'API' : topic === '导入资料' ? '导入' : topic === '资料库' ? '资料' : topic}
          </button>
        ))}
      </div>
      <div className="intro-copy">
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <p>{text}</p>
      </div>
      <div className="intro-actions">
        {step === 0 ? (
          <button className="outline" onClick={() => go('设置')}>
            <KeyRound />
            配置 API
          </button>
        ) : (
          <button className="outline" aria-label="引导上一步" onClick={() => go(topics[step - 1])}>
            <ArrowLeft />
            上一步
          </button>
        )}
        {page === '设置' && (
          <button className="solid" onClick={openSetup}>
            <KeyRound />
            {keys.ready ? '去校验' : official ? '看图获取密钥' : '去填密钥'}
          </button>
        )}
        <button
          className={page === '设置' ? 'link intro-later' : 'solid'}
          onClick={last ? dismiss : () => go(!bank && step === 0 ? '导入资料' : topics[step + 1])}
        >
          {action}
          {last ? <Check /> : <ArrowRight />}
        </button>
      </div>
      </section>
    </>
  )
}
