import type { Bank, Data } from './quiz.ts'
import { initialData } from './example.ts'
import { LEGACY_WORD_CACHE, normalizeDictionaryAdditions } from './dictionary.ts'

export const SCHEMA_VERSION = 3
const CONFIG_STORAGE_KEY = 'exampass_config_v1'

export type UserConfigSnapshot = Pick<
  Data,
  | 'theme'
  | 'steinsGateUnlocked'
  | 'decorations'
  | 'tutorTemplates'
  | 'answerMatch'
  | 'reading'
  | 'ai'
  | 'persona'
  | 'memory'
  | 'remember'
  | 'introDismissed'
  | 'introPage'
> & {
  assistantConfig?: {
    profiles?: NonNullable<Data['assistant']>['profiles']
    activeProfileId?: string
    assistantProfileId?: string
    separatePersona?: boolean
    assistantPersona?: string
    vectorEnabled?: boolean
    embeddingApiUrl?: string
    embeddingModel?: string
    embeddingDimensions?: number
    embeddingProfileId?: string
  }
}

export function extractConfig(data: Data): UserConfigSnapshot {
  const st = data.assistant
  return {
    theme: data.theme,
    steinsGateUnlocked: data.steinsGateUnlocked,
    decorations: data.decorations,
    reading: data.reading,
    answerMatch: data.answerMatch,
    tutorTemplates: data.tutorTemplates,
    ai: data.ai,
    persona: data.persona,
    memory: data.memory,
    remember: data.remember,
    introDismissed: data.introDismissed,
    introPage: data.introPage,
    assistantConfig: st
      ? {
          profiles: st.profiles,
          activeProfileId: st.activeProfileId,
          assistantProfileId: st.assistantProfileId,
          separatePersona: st.separatePersona,
          assistantPersona: st.assistantPersona,
          vectorEnabled: st.vectorEnabled,
          embeddingApiUrl: st.embeddingApiUrl,
          embeddingModel: st.embeddingModel,
          embeddingDimensions: st.embeddingDimensions,
          embeddingProfileId: st.embeddingProfileId,
        }
      : undefined,
  }
}

export function saveConfigSync(data: Data) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(extractConfig(data)))
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export function loadConfigSync(): Partial<UserConfigSnapshot> | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Partial<UserConfigSnapshot>) : null
  } catch {
    return null
  }
}

export function applyConfigSnapshot(data: Data, cfg: Partial<UserConfigSnapshot> | null): Data {
  if (!cfg) return data
  return {
    ...data,
    ...(cfg.theme !== undefined ? { theme: cfg.theme } : {}),
    ...(cfg.steinsGateUnlocked !== undefined ? { steinsGateUnlocked: cfg.steinsGateUnlocked } : {}),
    ...(cfg.decorations !== undefined ? { decorations: cfg.decorations } : {}),
    ...(Array.isArray(cfg.tutorTemplates) ? { tutorTemplates: cfg.tutorTemplates } : {}),
    ...(cfg.answerMatch !== undefined ? { answerMatch: cfg.answerMatch } : {}),
    ...(cfg.reading !== undefined ? { reading: cfg.reading } : {}),
    ...(cfg.ai !== undefined ? { ai: cfg.ai } : {}),
    ...(typeof cfg.persona === 'string' ? { persona: cfg.persona } : {}),
    ...(typeof cfg.memory === 'string' ? { memory: cfg.memory } : {}),
    ...(typeof cfg.remember === 'boolean' ? { remember: cfg.remember } : {}),
    ...(typeof cfg.introDismissed === 'boolean' ? { introDismissed: cfg.introDismissed } : {}),
    ...(cfg.introPage !== undefined ? { introPage: cfg.introPage } : {}),
    ...(cfg.assistantConfig
      ? { assistant: { ...(data.assistant || {}), ...cfg.assistantConfig } }
      : {}),
  }
}

export type StoredFont = { id: string; name: string; data: ArrayBuffer }

export function migrateData(raw: unknown): Data {
  const fallback = initialData()
  if (!raw || typeof raw !== 'object') return { ...fallback, schemaVersion: SCHEMA_VERSION }
  const src = raw as Partial<Data>
  const banks: Bank[] = Array.isArray(src.banks)
    ? src.banks
        .filter((b): b is Bank => Boolean(b && typeof b === 'object' && Array.isArray((b as Bank).questions)))
        .map((b) => ({
          ...b,
          id: typeof b.id === 'string' && b.id ? b.id : crypto.randomUUID(),
          name: typeof b.name === 'string' && b.name ? b.name : '未命名题库',
          file: typeof b.file === 'string' ? b.file : '',
          pages: Array.isArray(b.pages) ? b.pages : [],
          questions: Array.isArray(b.questions) ? b.questions : [],
          review: Array.isArray(b.review) ? b.review : [],
          entries: b.entries && typeof b.entries === 'object' ? b.entries : {},
          index: typeof b.index === 'number' && Number.isFinite(b.index) ? b.index : 0,
          notes: Array.isArray(b.notes) ? b.notes : undefined,
          annotations: b.annotations && typeof b.annotations === 'object' ? b.annotations : undefined,
        }))
    : fallback.banks

  // Old versions stored a cursor and draft but no selected range. Recover only
  // that unfinished question, without inventing a submission or a timestamp.
  if((src.schemaVersion??1)<3){
    for(const bank of banks){
      const i=bank.index
      const current=bank.entries[i]
      if(!bank.run && bank.questions[i] && !current?.result && current?.draft?.some(Boolean)){
        bank.run={id:crypto.randomUUID(),section:bank.questions[i].section||'all',label:'继续未提交的题目',cursor:i,ids:[i]}
      }
    }
  }

  const active =
    typeof src.active === 'string' && (!banks.length || banks.some((b) => b.id === src.active))
      ? src.active
      : banks[0]?.id || ''

  const usage = Array.isArray(src.usage)
    ? src.usage.map((row) => (row && row.status === '请求中' ? { ...row, status: '已中断' as const } : row))
    : undefined

  const reading = src.reading && typeof src.reading === 'object'
    ? {
        ...src.reading,
        customColors: Array.isArray(src.reading.customColors) ? src.reading.customColors : undefined,
        customFonts: Array.isArray(src.reading.customFonts) ? src.reading.customFonts : undefined,
      }
    : undefined

  const assistant = src.assistant && typeof src.assistant === 'object'
    ? {
        ...src.assistant,
        profiles: Array.isArray(src.assistant.profiles) ? src.assistant.profiles : undefined,
        memories: Array.isArray(src.assistant.memories) ? src.assistant.memories : undefined,
        sessions: Array.isArray(src.assistant.sessions) ? src.assistant.sessions : undefined,
      }
    : undefined

  return {
    ...fallback,
    ...src,
    schemaVersion: SCHEMA_VERSION,
    banks,
    active,
    persona: typeof src.persona === 'string' ? src.persona : fallback.persona,
    memory: typeof src.memory === 'string' ? src.memory : '',
    remember: typeof src.remember === 'boolean' ? src.remember : fallback.remember,
    materials: Array.isArray(src.materials) ? src.materials : [],
    dictionaryAdditions: normalizeDictionaryAdditions(src.dictionaryAdditions),
    usage,
    reading,
    assistant,
  }
}

export function exportBackupJson(data: Data): string {
  const payload = {
    app: 'ExamPass',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: { ...data, schemaVersion: SCHEMA_VERSION },
  }
  return JSON.stringify(payload, null, 2)
}

export function parseBackupJson(text: string): Data {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw Error('备份文件不是有效的 JSON 格式。')
  }
  if (!parsed || typeof parsed !== 'object') throw Error('备份文件内容无效。')
  const wrapper = parsed as { data?: unknown; banks?: unknown }
  const candidate = wrapper.data && typeof wrapper.data === 'object' ? wrapper.data : parsed
  if (!Array.isArray((candidate as Partial<Data>).banks)) {
    throw Error('备份文件中未找到题库数据，请检查是否选错文件。')
  }
  return migrateData(candidate)
}

let dbPromise: Promise<IDBDatabase> | null = null
function open() {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('exampass', 2)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains('study')) db.createObjectStore('study')
        if (!db.objectStoreNames.contains('fonts')) db.createObjectStore('fonts')
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => {
        dbPromise = null
        reject(request.error)
      }
    })
  }
  return dbPromise
}

export async function saveFontBinary(id: string, name: string, data: ArrayBuffer) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('fonts', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('fonts').put({ id, name, data } satisfies StoredFont, id)
  })
}

export async function deleteFontBinary(id: string) {
  const db = await open()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('fonts', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    tx.objectStore('fonts').delete(id)
  })
}

export async function loadAllFontBinaries(): Promise<StoredFont[]> {
  const db = await open()
  return new Promise<StoredFont[]>((resolve, reject) => {
    const req = db.transaction('fonts').objectStore('fonts').getAll()
    req.onsuccess = () => resolve((req.result as StoredFont[]) || [])
    req.onerror = () => reject(req.error)
  })
}

export async function restore() {
  const db = await open()
  const raw = await new Promise<unknown>((resolve, reject) => {
    const get = db.transaction('study').objectStore('study').get('state')
    get.onsuccess = () => resolve(get.result)
    get.onerror = () => reject(get.error)
  })
  const base = raw ? migrateData(raw) : { ...initialData(), schemaVersion: SCHEMA_VERSION }
  let legacy = {}
  try { legacy = normalizeDictionaryAdditions(JSON.parse(localStorage.getItem(LEGACY_WORD_CACHE) || '{}')) } catch {}
  const hasLegacy = Object.keys(legacy).length > 0
  const data = applyConfigSnapshot({
    ...base, dictionaryAdditions: { ...legacy, ...base.dictionaryAdditions },
  }, loadConfigSync())
  const save = (next: Data) => {
    saveConfigSync(next)
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('study', 'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      tx.objectStore('study').put({ ...next, schemaVersion: SCHEMA_VERSION }, 'state')
    })
  }
  // Persist migrated schema silently if upgraded from an older version
  if (hasLegacy) {
    try {
      await save(data)
      localStorage.removeItem(LEGACY_WORD_CACHE)
    } catch {
      // Keep the old cache until the durable migration succeeds.
    }
  } else if (raw && (raw as Partial<Data>).schemaVersion !== SCHEMA_VERSION) {
    save(data).catch(() => {})
  }
  return { data, save }
}
