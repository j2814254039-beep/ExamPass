import {
  compareNatural,
  fileSection,
  sectionOf,
  type Bank,
  type ChapterNote,
  type Page,
  type Question,
} from '../../core/quiz.ts'

type ChapterSource = Pick<Bank, 'pages' | 'questions' | 'notes'>

export type ChapterOption = {
  section: string
  questionCount: number
  pageCount: number
  hasExistingNote: boolean
}

export type ChapterGenerationScope = {
  sections: string[]
  questions: Question[]
  pages: Page[]
}

export type ChapterNoteMerge = {
  notes: ChapterNote[]
  updated: number
  preserved: number
  fallback: number
  missing: number
  changed: boolean
}

function questionRefs(question: Question) {
  return [
    ...question.source.refs,
    ...question.answer.refs,
    ...question.explanation.refs,
    ...(question.rubric?.refs ?? []),
  ]
}

function groupedQuestions(bank: ChapterSource) {
  const groups = new Map<string, Question[]>()
  for (const question of bank.questions) {
    const section = sectionOf(question, bank.pages)
    const list = groups.get(section)
    if (list) list.push(question)
    else groups.set(section, [question])
  }
  return groups
}

function pagesForSection(section: string, questions: Question[], pages: Page[]) {
  const refs = new Set(questions.flatMap(questionRefs))
  return pages.filter((page) => refs.has(page.id) || fileSection(page.file) === section)
}

/** Chapters come from the current question bank so every selected scope has questions to send. */
export function chapterOptionsFor(bank?: ChapterSource): ChapterOption[] {
  if (!bank) return []
  const existing = new Set((bank.notes ?? []).map((note) => note.section))
  return Array.from(groupedQuestions(bank).entries())
    .sort(([a], [b]) => compareNatural(a, b))
    .map(([section, questions]) => ({
      section,
      questionCount: questions.length,
      pageCount: pagesForSection(section, questions, bank.pages).length,
      hasExistingNote: existing.has(section),
    }))
}

/** Prefer the focused chapter, otherwise one existing chapter, otherwise the whole first-time scope. */
export function defaultChapterSelection(bank: ChapterSource | undefined, focusSection?: string) {
  const options = chapterOptionsFor(bank)
  if (!options.length) return []
  if (focusSection && options.some((option) => option.section === focusSection)) return [focusSection]
  const existing = options.find((option) => option.hasExistingNote)
  return existing ? [existing.section] : options.map((option) => option.section)
}

/** Build the exact question and material subset that may be sent for the chosen chapters. */
export function buildChapterGenerationScope(
  bank: ChapterSource | undefined,
  selectedSections: Iterable<string>,
): ChapterGenerationScope {
  if (!bank) return { sections: [], questions: [], pages: [] }
  const requested = new Set(selectedSections)
  const groups = groupedQuestions(bank)
  const sections = Array.from(groups.keys())
    .filter((section) => requested.has(section))
    .sort(compareNatural)
  const questions = sections.flatMap((section) => groups.get(section) ?? [])
  const refs = new Set(questions.flatMap(questionRefs))
  const selected = new Set(sections)
  const pages = bank.pages.filter((page) => refs.has(page.id) || selected.has(fileSection(page.file)))
  return { sections, questions, pages }
}

/**
 * Replace only successfully regenerated chapters. Existing notes, including fallback notes,
 * win over a failed regeneration; unselected notes keep both their content and object identity.
 */
export function mergeGeneratedChapterNotes(
  previous: ChapterNote[] | undefined,
  generated: ChapterNote[],
  selectedSections: Iterable<string>,
): ChapterNoteMerge {
  const previousNotes = previous ?? []
  const selected = new Set(selectedSections)
  const previousBySection = new Map(previousNotes.map((note) => [note.section, note]))
  const generatedBySection = new Map(
    generated.filter((note) => selected.has(note.section)).map((note) => [note.section, note]),
  )
  const replacements = new Map<string, ChapterNote>()
  let updated = 0
  let preserved = 0
  let fallback = 0

  for (const [section, next] of generatedBySection) {
    const old = previousBySection.get(section)
    if (next.fallback && old) {
      replacements.set(section, old)
      preserved++
    } else if (next.fallback) {
      replacements.set(section, next)
      fallback++
    } else {
      replacements.set(section, next)
      updated++
    }
  }

  let missing = 0
  for (const section of selected) {
    if (generatedBySection.has(section)) continue
    const old = previousBySection.get(section)
    if (old) {
      replacements.set(section, old)
      preserved++
    } else {
      missing++
    }
  }

  const notes = previousNotes.map((note) =>
    selected.has(note.section) && replacements.has(note.section) ? replacements.get(note.section)! : note,
  )
  const known = new Set(notes.map((note) => note.section))
  for (const [section, note] of generatedBySection) {
    if (known.has(section)) continue
    notes.push(note)
    known.add(section)
  }

  return {
    notes,
    updated,
    preserved,
    fallback,
    missing,
    changed: updated > 0 || fallback > 0,
  }
}
