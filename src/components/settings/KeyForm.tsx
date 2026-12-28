import { ShieldCheck, Wallet, KeyRound, Trash2 } from 'lucide-react'
import type { KeyProps } from '../../type/settings.ts'
import { serviceOrigin, saveKey } from '../../api/config.ts'
import { useState } from 'react'
import { message } from '../../shared/message.ts'
import { native } from '../../api/device.ts'
import { ApiGuide } from './ApiGuide.tsx'

export function WebApiNotice() {
  return (
    <aside className="api-notice" aria-label="联网与费用说明">
      <div>
        <ShieldCheck size={18} aria-hidden="true" />
        <p>
          <strong>网页版的 AI 请求只连接 DeepSeek 官方接口</strong>
          题库和进度保存在本机。检查更新时会单独访问下载站，自动检查默认关闭。 AI
          所需的资料、问题和作答会直接发给 DeepSeek。
        </p>
      </div>
      <div>
        <Wallet size={18} aria-hidden="true" />
        <p>
          <strong>想知道花多少？先用小文件试试</strong>
          默认 Flash 模型处理几万字可能只花几毛钱，出题量和重复请求都会影响费用。 先用小文件出题，对比「AI
          消费明细」和 DeepSeek 的「用量信息」。实际扣费以官方账单为准。
        </p>
      </div>
    </aside>
  )
}

export function KeyForm({ keys, slot, guided = false }: { keys: KeyProps; slot?: string; guided?: boolean }) {
  const origin = serviceOrigin(keys.apiUrl)
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  async function store(value: string) {
    try {
      await saveKey(value, slot)
      keys.onKey(!!value)
      setRaw('')
      setError('')
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="keybox">
      {!native && !guided && <WebApiNotice />}
      {origin !== 'https://api.deepseek.com' && (
        <p className="warning">
          当前接口为 {origin || '未识别地址'}。请使用该服务自己的密钥。使用 DeepSeek
          官方密钥前，请在设置中点「恢复默认」。
        </p>
      )}
      {!guided && <ApiGuide apiUrl={keys.apiUrl} />}
      <label htmlFor="secret">
        <KeyRound size={17} />
        API Key {keys.ready && <small className="good">已设置</small>}
      </label>
      <small>粘贴服务商生成的完整密钥。请勿填写登录密码，也不要把密钥发给别人。</small>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          store(raw)
        }}
      >
        <input
          id="secret"
          type="password"
          autoComplete="off"
          value={raw}
          placeholder={keys.ready ? '输入新密钥以替换' : '输入你的 API Key'}
          onChange={(e) => setRaw(e.target.value)}
        />
        <button className="solid" disabled={!raw.trim()}>
          保存
        </button>
        {keys.ready && (
          <button type="button" aria-label="删除密钥" onClick={() => store('')} className="icon">
            <Trash2 />
          </button>
        )}
      </form>
      <small>
        {native
          ? '密钥由本机系统加密保存，切换服务时请更换密钥。'
          : '密钥仅在当前页面使用，关闭或刷新后需要重新填写。'}
      </small>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
