import { test, expect, type Page } from '@playwright/test'
import { themes } from '../../src/themes'
const option = (page: Page, name: string) => page.locator('.quick-themes').getByTitle(name, { exact: true })
const section = (page: Page, name: string) => page.getByTitle(name, { exact: true }).first()
const board = (page: Page) => page.locator('.desktop-canvas')
const persisted = (page: Page) =>
  page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('ds.showroom.v1') || '{}')
    return state.scenes?.find((s: { id: string }) => s.id === state.active)?.theme
  })
async function setup(page: Page) {
  await page.goto('/')
  await expect(board(page)).toHaveClass(/art-lake/)
  await expect(page.locator('.type-clock')).toHaveCount(1)
}
async function prism(page: Page) {
  await setup(page)
  await section(page, '模板与扩展').click()
  await page.locator('.template-card').filter({ hasText: '浮光看板' }).click()
  await expect(board(page)).toHaveClass(/art-aurora/)
  await expect(page.locator('.fitems.shelf .entry')).toHaveCount(6)
}
test('theme previews never save or add history and support Escape from outside the picker', async ({
  page,
}) => {
  await setup(page)
  await page.keyboard.press('Control+s')
  await expect.poll(() => persisted(page)).toMatchObject({ id: 'sunset' })
  const forest = option(page, '雨后青山')
  await forest.hover()
  await expect(board(page)).toHaveClass(/art-forest/)
  await expect(forest).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Control+s')
  expect((await persisted(page)).id).toBe('sunset')
  await page.keyboard.press('Escape')
  await expect(board(page)).toHaveClass(/art-lake/)
  await option(page, '冰川玻璃').hover()
  await expect(board(page)).toHaveClass(/finish-crystal/)
  await page.mouse.move(1, 1)
  await expect(board(page)).toHaveClass(/art-lake/)
  await forest.click()
  await page.mouse.move(1, 1)
  await expect(forest).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+s')
  await expect.poll(() => persisted(page)).toMatchObject({ id: 'jade' })
  await page.keyboard.press('Control+z')
  await expect(board(page)).toHaveClass(/art-lake/)
  await expect(board(page).locator('.landscape')).toHaveCount(1)
})
test('production stylesheet retains the standard glass filter and distinct drawings', async ({ page }) => {
  await page.setViewportSize({ width: 1520, height: 930 })
  await setup(page)
  const layer = page.locator('.type-clock .material')
  for (const theme of themes) {
    await option(page, theme.name).click()
    await page.mouse.move(2, 2)
    await expect(board(page)).toHaveClass(new RegExp('art-' + theme.art))
    await expect(layer).toHaveCSS('backdrop-filter', new RegExp('blur\\(' + theme.blur + 'px\\)'))
    await expect(
      board(page)
        .locator('.landscape.' + theme.art + ' svg')
        .first(),
    ).toBeVisible()
  }
  await expect(board(page).locator('.landscape')).toHaveCount(1)
})
test('explicit material and its sliders survive a reload', async ({ page }) => {
  await setup(page)
  await section(page, '外观主题').click()
  for (const [name, blur, alpha] of [
    ['雾面', 32, 67],
    ['哑光', 0, 96],
    ['随主题', 26, 64],
    ['透晶', 24, 47],
  ] as const) {
    const button = page.getByRole('button', { name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('slider', { name: /模糊/ })).toHaveValue(String(blur))
    await expect(page.getByRole('slider', { name: /不透明度/ })).toHaveValue(String(alpha))
  }
  await page.keyboard.press('Control+s')
  await expect.poll(() => persisted(page)).toMatchObject({ finish: 'crystal', blur: 24, alpha: 47 })
  await page.reload()
  await expect(board(page)).toHaveClass(/finish-crystal/)
  await expect(page.locator('.type-clock .material')).toHaveCSS('backdrop-filter', /blur\(24px\)/)
})
test('calendar paging, ticking timer, task completion and dock items work in the glass scene', async ({
  page,
}) => {
  await prism(page)
  const month = section(page, '回到本月')
  const current = await month.innerText()
  await section(page, '下一个月').click()
  await expect(month).not.toHaveText(current)
  await month.click()
  await expect(month).toHaveText(current)
  const timer = page.locator('.type-pomodoro')
  await timer.locator('.play').click()
  await expect(timer.locator('.play')).toHaveText('暂停')
  await expect(timer.locator('.timer')).not.toHaveText('25:00')
  await timer.locator('.play').click()
  await expect(timer.locator('.play')).toHaveText('继续')
  await timer.getByTitle('重置').click()
  await expect(timer.locator('.timer')).toHaveText('25:00')
  await page.getByLabel('新增待办').fill('验证浮光看板')
  await page.keyboard.press('Enter')
  await page.getByLabel('验证浮光看板').check()
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
  expect(await page.locator('.fitems.shelf').evaluate((n) => n.scrollWidth - n.clientWidth)).toBe(0)
})
test('rapid alternating folds finish at the target height and do not leave duplicate content', async ({
  page,
}) => {
  await setup(page)
  const tile = page.locator('.type-clock')
  const height = await tile.evaluate((n) => n.clientHeight)
  const states = await tile.evaluate(async (n) => {
    const press = () => n.querySelectorAll('button')[1].click()
    const layer = n.querySelector<HTMLElement>('.glass-body')!
    const record = []
    for (let i = 0; i < 4; i++) {
      press()
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      record.push([n.clientHeight, layer.getAnimations().some((a) => a.constructor.name === 'Animation')])
    }
    return record
  })
  expect(states).toEqual([
    [44, true],
    [height, true],
    [44, true],
    [height, true],
  ])
  await expect(tile.locator('.widget')).toHaveCount(1)
  await expect.poll(() => tile.locator('.glass-body').evaluate((n) => n.getAnimations().length)).toBe(0)
  expect(await tile.locator('.glass-body').evaluate((n) => n.clientHeight)).toBe(height)
  await tile.getByTitle('收起').click()
  await expect(tile).toHaveCSS('height', '44px')
  await expect(tile.locator('.widget')).toHaveCount(0)
})
for (const source of ['system', 'scene'])
  test('reduced motion disables both CSS and layout animations via ' + source, async ({ page }) => {
    if (source === 'system') await page.emulateMedia({ reducedMotion: 'reduce' })
    await setup(page)
    if (source === 'scene') {
      await section(page, '外观主题').click()
      await page.getByLabel('界面过渡动画').uncheck()
      await section(page, '桌面布局').click()
    }
    await option(page, '星夜漫游').click()
    await expect(board(page)).toHaveClass(/art-night/)
    if (source === 'scene') await expect(board(page)).toHaveClass(/noeffects/)
    const clock = page.locator('.type-clock')
    await clock.getByTitle('收起').click()
    await expect(clock).toHaveCSS('height', '44px')
    expect(await board(page).evaluate((n) => n.getAnimations({ subtree: true }).length)).toBe(0)
  })

test('Escape during a shortcut drag leaves the item in its original shelf and prevents opening it', async ({
  page,
}) => {
  await setup(page)
  await section(page, '偏好设置').click()
  await page.getByLabel(/单击打开文件/).check()
  await section(page, '桌面布局').click()
  const first = page.locator('.type-files').first()
  const second = page.locator('.type-files').nth(1)
  const entry = first.locator('.entry').first()
  const name = (await entry.getAttribute('title'))!
  const start = (await entry.boundingBox())!,
    target = (await second.boundingBox())!
  await page.mouse.move(start.x + 15, start.y + 15)
  await page.mouse.down()
  await page.mouse.move(target.x + 60, target.y + 90, { steps: 8 })
  await expect(page.locator('.reference-drag')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.reference-drag')).toHaveCount(0)
  await page.mouse.up()
  await expect(first.getByTitle(name, { exact: true })).toHaveCount(1)
  await expect(second.getByTitle(name, { exact: true })).toHaveCount(0)
  await expect(page.locator('.notice.err')).toHaveCount(0)
})
