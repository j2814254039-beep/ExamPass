import { AiActivity } from '../components/ai/AiActivity.tsx'
import type { Tab, PageView, Navigation } from '../type/app.ts'
import {
  BookOpen,
  Home,
  Layers,
  FolderOpen,
  MessageCircle,
  Bookmark,
  Wallet,
  Plus,
  Settings as Gear,
} from 'lucide-react'
import type { Data } from '../type/data.ts'
import { type Dispatch, type SetStateAction, type ReactNode, useState, useRef, useEffect } from 'react'
import type { BackgroundTask } from '../type/tasks.ts'
import type { ThemeId } from '../type/settings.ts'
import { HighlightPaletteContext } from '../components/reading/Annotations.tsx'
import { readingStyle } from '../features/reading/appearance.ts'
import { LaunchMotion, WorldlineMotion } from '../components/themes/Motion.tsx'
import { Logo } from '../components/themes/Artwork.tsx'
import { LabTerminal } from '../components/themes/LabMeter.tsx'
import { money, charge } from '../features/usage/usage.ts'
import { UsageView } from '../pages/UsageView.tsx'

const tabs: readonly [Tab, typeof BookOpen, string][] = [
  ['首页', Home, 'main'],
  ['练习', BookOpen, 'write'],
  ['记录', Layers, 'books'],
  ['资料库', FolderOpen, 'read'],
  ['助手', MessageCircle, 'chat'],
  ['收藏', Bookmark, 'love'],
]

function activeTab(view: PageView): Tab {
  switch (view) {
    case '题库':
    case '题库管理':
    case '刷题设置':
      return '练习'
    case '完成':
      return '记录'
    case '导入资料':
    case '核对题目':
    case '设置':
      return '首页'
    default:
      return view
  }
}

const icons = __APP_ICONS__

export function AppShell({
  data,
  setData,
  nav,
  focused,
  tasks,
  children,
  overlays,
}: {
  data: Data
  setData: Dispatch<SetStateAction<Data>>
  nav: Pick<Navigation, 'view' | 'ledger' | 'openLedger' | 'closeLedger' | 'navigate'>
  focused: boolean
  tasks: BackgroundTask[]
  children: ReactNode
  overlays: ReactNode
}) {
  const { view, ledger, openLedger, closeLedger, navigate } = nav
  const usage = data.usage ?? []
  const [sgToast, setSgToast] = useState('')
  const [launchMotion, setLaunchMotion] = useState(true)
  const [worldlineMotion, setWorldlineMotion] = useState(0)
  const logoClicks = useRef<number[]>([])
  const currentTheme: ThemeId = data.theme || 'minimal-light'
  const icon = icons[currentTheme] ?? icons['minimal-light']
  const topTab = activeTab(view)

  useEffect(() => {
    const timer = setTimeout(() => setLaunchMotion(false), 720)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!worldlineMotion) return
    const timer = setTimeout(() => setWorldlineMotion(0), 1250)
    return () => clearTimeout(timer)
  }, [worldlineMotion])

  useEffect(() => {
    document.documentElement.dataset.theme = currentTheme
    const tabIcon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (tabIcon) tabIcon.href = icon.tab
  }, [currentTheme, icon])

  function update(patch: Partial<Data>) {
    setData((d) => ({ ...d, ...patch }))
  }

  function onLogoClick() {
    const now = Date.now()
    logoClicks.current = [...logoClicks.current.filter((t) => now - t < 2500), now]
    if (logoClicks.current.length >= 5) {
      logoClicks.current = []
      update({ steinsGateUnlocked: true, theme: 'steins-gate', decorations: true })
      setWorldlineMotion(now)
      setSgToast('WORLD LINE 1.048596 · 隐藏主题「命运石之门」已激活！El Psy Kongroo.')
      setTimeout(() => setSgToast(''), 4500)
      return
    }
    navigate('首页')
  }

  const minimalTheme = currentTheme === 'minimal-light' || currentTheme === 'minimal-dark'

  return (
    <HighlightPaletteContext.Provider
      value={{
        theme: currentTheme,
        customColors: data.reading?.customColors || [],
        onAddCustomColor: (item) =>
          setData((d) => ({
            ...d,
            reading: {
              ...d.reading,
              customColors: [...(d.reading?.customColors || []), item],
            },
          })),
      }}
    >
      <div
        style={readingStyle(currentTheme, data.reading)}
        className={
          focused ? 'app focused' : minimalTheme || data.decorations === false ? 'app' : 'app illustrated'
        }
      >
        {launchMotion && <LaunchMotion logo={icon.logo} />}
        {!!worldlineMotion && <WorldlineMotion key={worldlineMotion} />}
        <aside className="rail" aria-label="主导航">
          <button className="brand" onClick={onLogoClick}>
            <Logo src={icon.logo} />
            <span className="brand-text">
              <b>ExamPass</b>
              <small>
                {currentTheme === 'steins-gate' || currentTheme === 'steins-gate-light'
                  ? 'LAB MEM 004 · 1.048596'
                  : '漫画复习台'}
              </small>
            </span>
          </button>
          <nav className="rail-nav">
            {tabs.map(([label, Icon, pose]) => (
              <button
                key={label}
                data-pose={pose}
                aria-current={ledger === null && topTab === label ? 'page' : undefined}
                onClick={() => navigate(label)}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          {(currentTheme === 'steins-gate' || currentTheme === 'steins-gate-light') &&
            data.decorations !== false &&
            !focused && <LabTerminal variant="rail" />}
          <div className="rail-foot">
            <button
              className="meter"
              aria-label="AI 消费明细"
              onClick={() => (ledger === null ? openLedger() : closeLedger())}
            >
              <span>
                <Wallet />
                累计消费
              </span>
              <b>{money(usage)}</b>
              {usage[0] && (
                <small>
                  本次 · {usage[0].purpose} {charge(usage[0])}
                </small>
              )}
            </button>
            <button data-pose="books" className="solid rail-import" onClick={() => navigate('导入资料')}>
              <Plus size={19} />
              导入资料
            </button>
            <button
              data-pose="hint"
              className={view === '设置' ? 'outline rail-setting active-setting' : 'outline rail-setting'}
              aria-label="设置"
              title="设置与主题"
              aria-pressed={view === '设置'}
              onClick={() => navigate(view === '设置' ? '首页' : '设置')}
            >
              <Gear size={18} />
              设置
            </button>
          </div>
        </aside>

        <div className="stage">
          <header className="mobile-bar">
            <button className="brand" onClick={onLogoClick}>
              <Logo src={icon.logo} />
              ExamPass
            </button>
            <div className="row actions">
              <button
                className="icon"
                aria-label="AI 消费明细"
                onClick={() => (ledger === null ? openLedger() : closeLedger())}
              >
                <Wallet />
              </button>
              <button
                data-pose="hint"
                className="icon"
                aria-label="打开设置"
                title="设置"
                aria-pressed={view === '设置'}
                onClick={() => navigate(view === '设置' ? '首页' : '设置')}
              >
                <Gear />
              </button>
              <button data-pose="books" className="solid" onClick={() => navigate('导入资料')}>
                <Plus size={18} />
                导入
              </button>
            </div>
          </header>
          <AiActivity describe={row =>
            data.assistant?.sessions?.find(s => s.id === row.sessionId)?.title ||
            tasks.find(t => t.id === row.bankId)?.name ||
            data.banks.find(b => (b.usageId ?? b.id) === row.bankId)?.name
          } />

          {ledger !== null && (
            <main className="wrap">
              <UsageView rows={usage} tasks={tasks} banks={data.banks} initial={ledger} close={closeLedger} />
            </main>
          )}
          <main className="wrap" hidden={ledger !== null}>
            {children}
            {sgToast && (
              <div className="sg-toast" role="status">
                {sgToast}
              </div>
            )}
          </main>
        </div>

        {overlays}
      </div>
    </HighlightPaletteContext.Provider>
  )
}
