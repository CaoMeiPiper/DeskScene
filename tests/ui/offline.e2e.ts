import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

test('open the distributed HTML from disk with the network switched off', async ({ page, context }) => {
  const exceptions: string[] = []
  const requests: string[] = []
  page.on('pageerror', (e) => exceptions.push(String(e)))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/DeskScene.html')).href)
  await expect(page.locator('.brand img')).toBeVisible()
  expect(
    await page.locator('.brand img').evaluate((img) => (img as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0)
  await expect(page.locator('.box-panel')).toHaveCount(4)
  await page.getByTitle('一键整理', { exact: true }).click()
  await page.getByRole('button', { name: '创建分类场景' }).click()
  await expect(page.locator('.box-panel')).toHaveCount(6)
  await page.keyboard.press('Control+s')
  await page.reload()
  await expect(page.locator('.box-panel')).toHaveCount(6)
  await page.getByTitle('外观主题', { exact: true }).click()
  await page.locator('.pick-theme').filter({ hasText: '深空轨道' }).click()
  await page.getByRole('button', { name: '查看桌面' }).click()
  await expect(page.locator('.desktop-canvas')).toHaveClass(/art-orbit/)
  expect(requests).toEqual([])
  expect(exceptions).toEqual([])
})

test('import the Agent Skill scene offline, keep the previous scene and start a focus session', async ({
  page,
  context,
}) => {
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/DeskScene.html')).href)
  const scenes = page.locator('.scene-link')
  await expect(page.locator('.box-panel')).toHaveCount(4)
  const before = await scenes.count()
  const original = await page.locator('h1').innerText()
  await page.getByTitle('模板与扩展', { exact: true }).click()
  const picker = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '导入场景', exact: true }).click()
  await (await picker).setFiles(resolve('skills/deskscene/assets/night-shift.json'))
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('3 个组件，1 个显示器布局')
  await dialog.getByRole('button', { name: '导入', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('夜航专注')
  await expect(scenes).toHaveCount(before + 1)
  await expect(page.locator('.companion [data-charm="night"]')).toHaveCount(3)
  await expect(page.locator('.w-pomodoro .timer')).toHaveText('40:00')
  await page.locator('.w-pomodoro .play').click()
  await expect(page.locator('.companion .pose-sleep')).toHaveCount(3)
  await page.locator('.w-pomodoro [title="重置"]').click()
  await scenes.filter({ hasText: original }).click()
  await expect(page.locator('.box-panel')).toHaveCount(4)
})

test('one-click companions playground starts offline, reacts and keeps its own workspace', async ({
  page,
  context,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url())
  })
  await context.setOffline(true)
  await page.addInitScript(() => localStorage.setItem('ds.showroom.v1', 'previous workspace'))
  await page.goto(pathToFileURL(resolve('dist/DeskScene-Pets.html')).href)
  await expect(page.locator('.studio.focus .companion')).toHaveCount(3)
  await expect(page.locator('.type-files .entry')).toHaveCount(6)
  await expect(page.locator('.todo')).toHaveCount(3)
  await page.locator('.todo input').nth(1).click()
  await expect(page.locator('.pose-cheer.friend-cat')).toBeVisible()
  await page.locator('.w-pomodoro .play').click()
  await expect(page.locator('.companion .pose-sleep')).toHaveCount(3)
  await page.locator('.w-pomodoro [title="重置"]').click()
  await expect(page.locator('.companion .pose-wake')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await expect(page.locator('.app-head')).toBeVisible()
  await page.getByTitle('外观主题', { exact: true }).first().click()
  await page.locator('.pick-theme').filter({ hasText: '像素假日' }).click()
  await page.keyboard.press('Control+s')
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('ds.pets.showroom.v2')))
    .toContain('"art":"pixel"')
  await page.reload()
  await expect(page.locator('.studio.focus .companion .paint-pixel')).toHaveCount(3)
  await page.keyboard.press('Escape')
  await page.locator('.scene-link').filter({ hasText: '花间手记' }).click()
  await expect(page.locator('.companion [data-charm="sakura"]')).toHaveCount(3)
  await expect(page.locator('.type-activity .squares span')).toHaveCount(371)
  await expect(page.locator('.type-extension .plugin')).toContainText('把今天的小事写下来')
  await page.locator('.type-note textarea').fill('窗外的樱花开了')
  await expect(page.locator('.pose-think.friend-cat')).toBeVisible()
  await expect(page.locator('.type-note textarea')).toBeFocused()
  expect(await page.evaluate(() => localStorage.getItem('ds.showroom.v1'))).toBe('previous workspace')
  expect(errors).toEqual([])
})
