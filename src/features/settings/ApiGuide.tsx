import { useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { BookOpen, ChevronDown, ChevronUp, Monitor, Smartphone } from 'lucide-react'
import { native } from '../ai/ai.ts'
import { DEFAULT_AI_CONFIG } from '../../core/quiz.ts'

export function serviceOrigin(apiUrl?: string) {
  try {
    return new URL(apiUrl?.trim() || DEFAULT_AI_CONFIG.apiUrl).origin
  } catch {
    return ''
  }
}

export function ApiGuide({
  apiUrl,
  children,
  startOpen = false,
  showGuide,
}: {
  apiUrl?: string
  children?: ReactNode
  startOpen?: boolean
  showGuide?: Ref<() => void>
}) {
  const panel = useId()
  const step = useRef<HTMLDivElement>(null)
  const official = serviceOrigin(apiUrl) === 'https://api.deepseek.com'
  const [open, setOpen] = useState(startOpen && official)
  useImperativeHandle(showGuide, () => () => {
    setOpen(true)
    requestAnimationFrame(() => {
      const target = document.getElementById(panel)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'start' })
    })
  }, [panel])
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  const [index, setIndex] = useState(0)
  const steps = [
    ['进入开放平台', '用浏览器打开 www.deepseek.com，点击对话框下方的「API 开放平台」，按提示登录。'],
    [
      '找到密钥管理',
      '在「用量信息」查看余额。余额不足时才需要充值。' +
        (phone ? '点左上角的三条横线，在菜单里选「API keys」。' : '点左侧的「API keys」。'),
    ],
    ['创建新密钥', '点右侧黑色的「创建 API key」。如果从上方链接直接进了密钥页，从这一步开始。'],
    ['填写名称', '给密钥起个方便辨认的名字，例如 ExamPass。保留「默认项目」，再点「创建」。'],
    [
      '复制并保存',
      '点「复制」，将完整密钥妥善保存在密码管理器里。回到 ExamPass，在「API Key」处粘贴并点「保存」。在设置里点「校验并获取模型」检查连接。',
    ],
  ]
  const last = index === steps.length - 1
  const source = __API_GUIDE__[phone ? 'mobile' : 'desktop'][index]
  function showStep(next: number) {
    setIndex(next)
    requestAnimationFrame(() => {
      const body = step.current
      if (body && body.getBoundingClientRect().top < 70) body.scrollIntoView({ block: 'start' })
    })
  }
  function fillKey() {
    const input = document.getElementById('secret')
    input?.focus({ preventScroll: true })
    input?.scrollIntoView({ block: 'center' })
  }
  return (
    <div className="api-guide">
      <div className="guide-tools">
        <button
          type="button"
          className="solid guide-launch"
          aria-controls={panel}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <BookOpen size={20} />
          API是什么，要怎么获得？{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {children}
      </div>
      <section id={panel} tabIndex={-1} hidden={!open} className="guide-panel" aria-label="DeepSeek 密钥图解">
        <p>
          API 让 ExamPass 直接请 DeepSeek 出题、讲题和判题。API Key 是你的专用密钥，DeepSeek
          用它确认身份并按用量计费。离线刷题、看文字解析和本地提取无需密钥。
        </p>
        <p className="key-reminder">
          <b>完整密钥只显示一次，请立即复制。</b>关闭后无法再查看，丢失只能重新生成。不要把密钥或截图发给别人。
        </p>
        {!official && (
          <p className="warning">
            当前使用的不是 DeepSeek 官方接口。请先在设置里点「恢复默认」，再填写 DeepSeek 密钥。
          </p>
        )}
        <div className="guide-tools">
          <div className="guide-switch" role="group" aria-label="选择图解设备">
            <button
              type="button"
              className={phone ? 'solid' : 'outline'}
              aria-pressed={phone}
              onClick={() => setPhone(true)}
            >
              <Smartphone size={16} />
              手机图解
            </button>
            <button
              type="button"
              className={!phone ? 'solid' : 'outline'}
              aria-pressed={!phone}
              onClick={() => setPhone(false)}
            >
              <Monitor size={16} />
              电脑图解
            </button>
          </div>
          <a href="https://www.deepseek.com/" target={native?'_self':'_blank'} rel="noopener noreferrer">打开 DeepSeek 官网 ↗</a>
          <a
            href="https://platform.deepseek.com/api_keys"
            target={native ? '_self' : '_blank'}
            rel="noopener noreferrer"
          >
            直接打开 DeepSeek 密钥页 ↗
          </a>
        </div>
        <div className="guide-body" ref={step}>
          {open && <img className={phone ? 'phone-step' : ''} src={source} alt={steps[index][1]} />}
          <div className="guide-copy">
            <div aria-live="polite" aria-atomic="true">
              <b>
                第 {index + 1} / {steps.length} 步　{steps[index][0]}
              </b>
              <p>{steps[index][1]}</p>
            </div>
            <div className="guide-switch">
              <button type="button" className="outline" disabled={!index} onClick={() => showStep(index - 1)}>
                上一步
              </button>
              {last ? (
                <button type="button" className="solid" onClick={official ? fillKey : () => showStep(0)}>
                  {official ? '去填密钥' : '从头查看'}
                </button>
              ) : (
                <button type="button" className="solid" onClick={() => showStep(index + 1)}>
                  下一步
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
