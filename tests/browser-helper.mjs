import { readFileSync } from 'node:fs'
import { updateKey } from '../src/features/updates/updates.ts'

export async function newOfflinePage(browser, options) {
  const page = await browser.newPage(options)
  await page.addInitScript(({key,version}) => localStorage.setItem(key, JSON.stringify({ auto: false, announcementDismissed: version })), {key:updateKey,version:JSON.parse(readFileSync('package.json','utf8')).version})
  await page.context().route(/^https?:/, (route) => route.abort('internetdisconnected'))
  return page
}
