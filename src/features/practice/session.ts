import { lastAnswer, type Round } from './progress.ts'
import { sectionOf, type Bank, type Question } from '../../core/quiz.ts'

export type SessionOrder = 'balanced' | 'random' | 'ordered'
export type SessionRepeat = 'skip_correct' | 'unseen' | 'wrong_only' | 'all'

export type SessionConfig = {
  section: string
  type: 'all' | Question['type']
  origin: 'all' | 'original' | 'derived'
  count: number | 'all'
  order: SessionOrder
  repeat: SessionRepeat
}

export const DEFAULT_SESSION_CONFIG: SessionConfig = {
  section: 'all',
  type: 'all',
  origin: 'all',
  count: 20,
  order: 'balanced',
  repeat: 'skip_correct',
}

export const ORDER_LABELS: Record<SessionOrder, string> = {
  balanced: '均衡随机（跨章节与题型）',
  random: '完全乱序随机',
  ordered: '按原题顺序',
}

export const REPEAT_LABELS: Record<SessionRepeat, string> = {
  skip_correct: '新题优先，不足时补未订正的错题',
  unseen: '仅未做过的新题',
  wrong_only: '仅刷错题本中的题',
  all: '允许所有题（含已做对）',
}

export function filterPool(bank: Bank, config: SessionConfig): number[] {
  const out: number[] = []
  bank.questions.forEach((q, i) => {
    const e = bank.entries[i]
    if (config.section !== 'all' && sectionOf(q, bank.pages) !== config.section) return
    if (config.type !== 'all' && q.type !== config.type) return
    if (config.origin !== 'all' && q.source.kind !== config.origin) return
    const last=lastAnswer(e)
    if(config.repeat==='skip_correct' && last && last.correct !== null && (!e?.wrong || last.correct))return
    if(config.repeat==='unseen' && last) return
    if (config.repeat === 'wrong_only' && !e?.wrong) return
    out.push(i)
  })
  return out
}

function shuffle<T>(arr: T[], rand = Math.random): T[] {
  const copy = arr.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Balanced sampling spreads selected questions evenly across chapters and question types.
 */
export function pickSessionIds(bank: Bank, config: SessionConfig, rand = Math.random, excluded = new Set<number>()): number[] {
  const pool = filterPool(bank, config).filter(i=>!excluded.has(i))
  if (!pool.length) return []
  const target = config.count === 'all' ? pool.length : Math.min(config.count, pool.length)
  if (config.repeat === 'skip_correct') {
    const fresh=pickSessionIds(bank,{...config,repeat:'unseen'},rand,excluded)
    if(fresh.length>=target)return fresh
    const candidates=new Set(pool.filter(i=>!!lastAnswer(bank.entries[i])))
    const wrong=pickSessionIds(bank,{...config,repeat:'wrong_only',count:'all'},rand,excluded)
    return [...fresh,...wrong.filter(i=>candidates.has(i)).slice(0,target-fresh.length)]
  }
  if (config.order === 'ordered') return pool.slice(0, target)
  if (config.order === 'random') return shuffle(pool, rand).slice(0, target)

  const groups = new Map<string, number[]>()
  for (const idx of shuffle(pool, rand)) {
    const q = bank.questions[idx]
    const key = `${sectionOf(q, bank.pages)}::${q.type}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(idx)
  }
  const keys = shuffle(Array.from(groups.keys()), rand)
  const out: number[] = []
  const secCount = new Map<string, number>()
  const typeCount = new Map<string, number>()

  while (out.length < target && keys.length) {
    keys.sort((a, b) => {
      const qa = bank.questions[groups.get(a)![0]]
      const qb = bank.questions[groups.get(b)![0]]
      const sa = sectionOf(qa, bank.pages)
      const sb = sectionOf(qb, bank.pages)
      const scoreA = (secCount.get(sa) || 0) * 2 + (typeCount.get(qa.type) || 0)
      const scoreB = (secCount.get(sb) || 0) * 2 + (typeCount.get(qb.type) || 0)
      return scoreA - scoreB
    })
    const k = keys[0]
    const bucket = groups.get(k)!
    const picked = bucket.shift()!
    out.push(picked)
    const q = bank.questions[picked]
    const sec = sectionOf(q, bank.pages)
    secCount.set(sec, (secCount.get(sec) || 0) + 1)
    typeCount.set(q.type, (typeCount.get(q.type) || 0) + 1)
    if (!bucket.length) keys.shift()
  }
  return out
}

export function sessionSummary(config: SessionConfig, pickedCount: number): string {
  const parts = [
    config.section !== 'all' ? config.section : '',
    config.type !== 'all' ? config.type : '',
    config.repeat === 'wrong_only'
      ? '错题专项'
      : config.repeat === 'unseen'
        ? '仅新题'
        : config.repeat === 'skip_correct'
          ? '新题优先'
          : '全量复习',
    config.order === 'ordered' ? '顺序' : config.order === 'random' ? '乱序' : '均衡抽题',
  ].filter(Boolean)
  return `${parts.join(' · ')}（${pickedCount} 题）`
}

// Continue a chapter with the original limits and no repeated questions in
// the current batch chain. UIDs survive question reordering and deletion.
export function nextChapterBatch(bank:Bank, round:Round, rand=Math.random) {
  if (!round.ended || round.section==='all' || !round.config) return
  const config={...round.config,section:round.section}
  const used=[...new Set([...(round.batchUsed??[]),...round.items.map(i=>i.uid)])]
  const usedSet=new Set(used)
  const excluded=new Set(Object.entries(bank.entries).filter(([,e])=>e.uid && usedSet.has(e.uid)).map(([i])=>Number(i)))
  return {config,used,ids:pickSessionIds(bank,config,rand,excluded)}
}
