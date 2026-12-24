// Use the standard setup to make legacy interactions deterministic across all question types.
export async function startOrdered(page) {
  await page.locator('.study-bank .bank-link').first().click()
  await page.getByRole('button', { name: '跨章节综合练习' }).click()
  await page.selectOption('[aria-label="选择题型范围"]', 'all')
  await page.selectOption('[aria-label="单次刷题数"]', 'all')
  await page.selectOption('[aria-label="刷法"]', 'ordered')
  await page.selectOption('[aria-label="已做题目过滤"]', 'all')
  await page.getByLabel(/点选后立即判题/).uncheck()
  await page.locator('.setup-foot .solid').click()
  await page.locator('.stem').waitFor()
}
