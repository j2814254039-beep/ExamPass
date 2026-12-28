/** Bundled release notes. Keep this entry list in sync with package.json when releasing. */
export type ReleaseNote = {
  version: string
  title: string
  announcement: string
  added: string[]
  fixed: string[]
}

export type UpdatePrefs = {
  auto: boolean
  skipped: string
  announcementDismissed?: string
}
