import { updateKey } from '../src/features/updates/updates.ts'

export async function newOfflinePage(browser, options) {
  const page = await browser.newPage(options)
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify({ auto: false })), updateKey)
  await page.context().route(/^https?:/, (route) => route.abort('internetdisconnected'))
  return page
}
