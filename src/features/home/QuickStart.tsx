import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

// Interactive targets use the real controls. Read-only steps never dispatch a request.
export const steps = [
  [
    '.bank-link',
    '选一个题库',
    '首页汇总练习进度。点亮起的示例题库，试做一题。示例不会影响学习记录。',
    '点题库',
  ],
  ['.chapter-card', '选择章节', '每章都能看到剩余题数和正确率。点开这一章。', '点章节'],
  [
    '.setup-foot .solid',
    '开始练习',
    '这里可筛选题型、来源和数量。先用 1 道新题体验，题量不足也不会跨章补题。',
    '点开始',
  ],
  ['.options', '选一个答案', '点任意选项即可判题。多选、填空和问答题需要手动提交。', '点选项'],
  ['.feedback', '核对答案', '提交按钮下方会显示判定和文字解析。答错的题会进入错题本。'],
  ['.study-tools', '留下自己的思路', '长按选中文字可以标注，点「写笔记」还能记录想法。题目和资料都支持。'],
  ['.paper .ask', '有疑问时再问 AI', '配置密钥后可在题目下方追问。这里仅介绍入口，不发送请求。'],
  ['[aria-label="查看题目出处"]', '查课件原文', '点题目出处，直接核对对应的课件页。', '点出处'],
  ['.source-back button', '回到这道题', '原文可以逐页阅读。点返回按钮，刚才的答案仍然保留。', '点返回'],
  ['.foot-right .solid', '结束本轮', '点「查看结果」，看看这轮答得怎么样。', '点结果'],
  ['.page-view .study-stats', '查看成绩', '每轮都会记录正确率和用时。以后可从「记录」按日期回看。'],
  ['[aria-label="资料库视图"]', '认识资料库', '这里可以切换章节总结和原始文件，搜索考点、阅读笔记。'],
  [
    '.page-view > .api-guide .guide-launch',
    '配置 AI',
    '在设置中打开图解，到 DeepSeek 官网创建密钥。完整密钥只显示一次，请立即复制。',
  ],
  ['#secret', '粘贴 API Key', '将密钥粘贴在这里并保存。没有密钥也可以离线练习。引导中无需填写。'],
  ['.upload-btns', '导入自己的资料', '选择文件或文件夹，提取原题后可新建或合并题库。建议先试一个小文件。'],
] as const

export function QuickStart({
  step,
  move,
  exit,
}: {
  step: number
  move: (delta: number) => void
  exit: () => void
}) {
  const [selector, title, hint, action] = steps[step]
  const ring = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(selector)
    const card = box.current!
    const frame = ring.current!
    function position() {
      if (!el) return
      const r = el.getBoundingClientRect()
      Object.assign(frame.style, {
        left: r.left - 4 + 'px',
        top: r.top - 4 + 'px',
        width: r.width + 8 + 'px',
        height: r.height + 8 + 'px',
      })
      card.style.top = r.top > innerHeight - r.bottom ? '12px' : 'auto'
      card.style.bottom = r.top > innerHeight - r.bottom ? 'auto' : '12px'
    }
    el?.scrollIntoView({ block: 'center', behavior: 'instant' })
    position()
    const watcher = new ResizeObserver(position)
    watcher.observe(document.body)
    if (el) watcher.observe(el)
    let pending = false
    function block(e: Event) {
      const node = e.target as Node
      if (card.contains(node)) return
      if (action && el?.contains(node) && (step !== 3 || (node as Element).closest('button'))) {
        if (e.type === 'click' && !pending) {
          pending = true
          // React must apply the actual target's click before measuring the next step.
          setTimeout(() => {
            if (card.isConnected) move(1)
          }, 0)
        }
        return
      }
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        exit()
        return
      }
      if (e.key === 'Tab') {
        const buttons = Array.from(card.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
        if (action && el)
          buttons.push(...(el instanceof HTMLButtonElement ? [el] : el.querySelectorAll('button')))
        const idx = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[(idx + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus()
        e.preventDefault()
      } else if (!card.contains(e.target as Node)) block(e)
    }
    card.focus({ preventScroll: true })
    const events = [
      'pointerdown',
      'click',
      'contextmenu',
      'mousedown',
      'drop',
      'dragstart',
      'touchstart',
      'wheel',
    ]
    for (const event of events) window.addEventListener(event, block, { capture: true, passive: false })
    window.addEventListener('keydown', keys, true)
    window.addEventListener('scroll', position, true)
    window.addEventListener('resize', position)
    return () => {
      watcher.disconnect()
      for (const event of events) window.removeEventListener(event, block, true)
      window.removeEventListener('keydown', keys, true)
      window.removeEventListener('scroll', position, true)
      window.removeEventListener('resize', position)
    }
  }, [step])
  return createPortal(
    <>
      <div className="tour-ring" ref={ring} />
      <section tabIndex={-1} ref={box} className="quick-start" aria-label="新手引导" data-step={step}>
        <div className="between">
          <small aria-current="step">
            {step + 1} / {steps.length}　示例练习
          </small>
          <button className="link" onClick={exit}>
            跳过引导
          </button>
        </div>
        <h2>{title}</h2>
        <p>{hint}</p>
        <div className="between">
          <button className="link" disabled={!step} aria-label="引导上一步" onClick={() => move(-1)}>
            上一步
          </button>
          {action ? (
            <span>{action}继续</span>
          ) : (
            <button className="solid" onClick={() => (step === steps.length - 1 ? exit() : move(1))}>
              {step === steps.length - 1 ? '完成引导' : '下一步'}
            </button>
          )}
        </div>
      </section>
    </>,
    document.body,
  )
}
