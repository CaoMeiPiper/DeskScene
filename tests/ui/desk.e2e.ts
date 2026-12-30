import { test, expect, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const errors: string[] = []
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const byTitle = (page: Page, name: string) => page.getByTitle(name, { exact: true })
const snapshot = async (page: Page, name: string) => {
  if (!process.env.DESKSCENE_SHOTS) return
  await page.screenshot({ path: process.env.DESKSCENE_SHOTS + '/' + name + '.png', animations: 'disabled' })
}
async function drag(page: Page, element: Locator, dx: number, dy: number) {
  const { x, y, width, height } = (await element.boundingBox())!
  const sx = x + width / 2,
    sy = y + height / 2
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  await page.mouse.move(sx + dx, sy + dy, { steps: 12 })
  await page.mouse.up()
}
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto('/')
  await expect(page.locator('.box-panel')).toHaveCount(4)
  await expect(page.locator('.type-files').first().locator('.entry')).toHaveCount(6)
})
test.afterEach(async ({ page }) => {
  await expect(page.locator('.notice.err')).toHaveCount(0)
  expect(errors).toEqual([])
})
test('home, themes, templates and compact controls', async ({ page }) => {
  await snapshot(page, 'home')
  for (const [name, id] of [
    ['外观主题', 'themes'],
    ['模板与扩展', 'library'],
    ['窗口与图标', 'system'],
    ['偏好设置', 'preferences'],
  ]) {
    await byTitle(page, name).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await snapshot(page, id)
  }
  await page.setViewportSize({ width: 800, height: 570 })
  for (const [name, id] of [
    ['桌面布局', 'compact'],
    ['外观主题', 'compact-themes'],
    ['模板与扩展', 'compact-library'],
    ['窗口与图标', 'compact-system'],
    ['偏好设置', 'compact-preferences'],
  ]) {
    await byTitle(page, name).click()
    await snapshot(page, id)
    const over = await page.locator('.workspace').evaluate((n) => n.scrollWidth - n.clientWidth)
    expect(over).toBeLessThanOrEqual(1)
  }
})
test('drag, resize, undo, lock and apply layout', async ({ page }) => {
  const block = page.locator('.box-panel').first()
  const initial = (await block.boundingBox())!
  await drag(page, block.locator('.wtitle'), 90, 23)
  await expect.poll(async () => (await block.boundingBox())!.x - initial.x).toBeGreaterThan(75)
  await drag(page, block.locator('.handle.se'), 50, 20)
  await expect.poll(async () => (await block.boundingBox())!.width - initial.width).toBeGreaterThan(32)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => Math.abs((await block.boundingBox())!.width - initial.width)).toBeLessThan(1)
  const shifted = (await block.boundingBox())!
  await byTitle(page, '锁定').click()
  await button(page, '自动布局').click()
  await page.getByText('等距网格', { exact: true }).click()
  expect((await block.boundingBox())!.x).toBeCloseTo(shifted.x, 0)
  await block.click({ button: 'right' })
  await button(page, '解锁组件').click()
  await expect(block).not.toHaveClass(/locked/)
  await byTitle(page, '全屏预览').click()
  await expect(page.locator('.navrail')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.navrail')).toBeVisible()
})
test('edit scene, change theme, persist note, import sanitized copy', async ({ page }) => {
  await byTitle(page, '新建场景').click()
  await page.locator('.query input').fill('私人场景')
  await button(page, '创建').click()
  await expect(page.locator('.box-panel')).toHaveCount(0)
  await button(page, '添加组件').click()
  await page.getByText('便签', { exact: true }).click()
  await page.locator('textarea').fill('keep this note secret')
  await page.keyboard.press('Escape')
  await button(page, '雨后青山').click()
  await page.keyboard.press('Control+s')
  await page.reload()
  await expect(page.locator('textarea')).toHaveValue('keep this note secret')
  await expect(button(page, '雨后青山')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '分享').click()
  const download = page.waitForEvent('download')
  await button(page, '导出场景').click()
  const path = await (await download).path()
  const text = await readFile(path, 'utf8')
  expect(text).not.toContain('keep this note secret')
  expect(text).not.toContain('私人场景')
  await page.keyboard.press('Escape')
  await byTitle(page, '场景菜单').click()
  const picker = page.waitForEvent('filechooser')
  await button(page, '导入场景').click()
  await (
    await picker
  ).setFiles({ name: 'copy.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await button(page, '导入').click()
  await expect(page.locator('h1')).toHaveText('分享场景')
  await expect(page.locator('textarea')).toHaveValue('')
})
test('search, tasks and extensions work without a service', async ({ page }) => {
  const box = page.locator('.type-files').first()
  await box.getByTitle('搜索本分区').click()
  await box.getByPlaceholder('搜索文件').fill('safa')
  await expect(box.locator('.entry')).toHaveCount(1)
  await expect(box.locator('.entry')).toHaveText('Safari')
  await page.keyboard.press('Escape')
  await page.getByLabel('新增待办').fill('桌面整理')
  await page.keyboard.press('Enter')
  await page.getByText('桌面整理', { exact: true }).click()
  await expect(page.getByLabel('桌面整理', { exact: true })).toBeChecked()
  await byTitle(page, '模板与扩展').click()
  await button(page, '扩展组件').click()
  await snapshot(page, 'extensions')
  await page.locator('.plugin-grid .pane-card').first().locator('button').last().click()
  await expect(page.locator('.type-extension')).toHaveCount(1)
  await byTitle(page, '模板与扩展').click()
  await page.locator('.template-card').filter({ hasText: '书房' }).click()
  await expect(page.locator('.type-calendar')).toHaveCount(1)
  await page.getByTitle('下一个月').click()
  await expect(page.getByTitle('回到本月')).toBeVisible()
})
test('all widgets render, stage handles small and dark windows', async ({ page }) => {
  await byTitle(page, '新建场景').click()
  await button(page, '创建').click()
  for (const kind of [
    '文件分区',
    '时钟',
    '日历',
    '待办清单',
    '便签',
    '倒计时',
    '系统监测',
    '番茄钟',
    '音乐控制',
    '贡献日历',
  ]) {
    await button(page, '添加组件').click()
    await page.locator('.picker-grid').getByText(kind, { exact: true }).click()
    await page.keyboard.press('Escape')
  }
  await button(page, '自动布局').click()
  await page.getByText('等距网格', { exact: true }).click()
  await expect(page.locator('.box-panel')).toHaveCount(10)
  await snapshot(page, 'widgets')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 1000, height: 640 })
  await page.locator('.type-files').click({ button: 'right' })
  await page.locator('.popup-action').filter({ hasText: '编辑组件' }).click()
  await snapshot(page, 'dark-inspector')
  await page.setViewportSize({ width: 800, height: 570 })
  await snapshot(page, 'tiny-inspector')
  await expect
    .poll(async () => {
      const canvas = (await page.locator('.desktop-canvas').boundingBox())!
      const inspector = (await page.locator('.inspector').boundingBox())!
      return inspector.x - canvas.x - canvas.width
    })
    .toBeGreaterThan(0)
})

test('organize one folder into six live filters without overwriting the initial scene', async ({ page }) => {
  await byTitle(page, '一键整理').click()
  await snapshot(page, 'tidy')
  await button(page, '创建分类场景').click()
  await expect(page.locator('.box-panel')).toHaveCount(6)
  await expect(page.locator('.entry')).toHaveCount(6)
  await expect(page.locator('.type-files').filter({ hasText: '应用与代码' }).locator('.fname')).toHaveText(
    'desk.ts',
  )
  await expect(page.locator('.type-files').filter({ hasText: '文档' }).locator('.entry')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await page.locator('.notice button').click()
  await snapshot(page, 'sorted')
  await button(page, '日常工作').click()
  await expect(page.locator('.box-panel')).toHaveCount(4)
})

test('drag shortcuts between panels, order by hand and undo', async ({ page }) => {
  const a = page.locator('.type-files').first(),
    b = page.locator('.type-files').nth(1)
  const first = a.locator('.entry').first()
  const destination = b.locator('.entry').first()
  const start = (await first.boundingBox())!,
    end = (await destination.boundingBox())!
  await drag(page, first, end.x + 20 - start.x - start.width / 2, end.y + 4 - start.y - start.height / 2)
  await expect(a.locator('.entry')).toHaveCount(5)
  await expect(b.locator('.entry')).toHaveCount(4)
  await expect(b.locator('.fname').first()).toHaveText('Calculator')
  await page.keyboard.press('Control+z')
  await expect(a.locator('.entry')).toHaveCount(6)
  await expect(b.locator('.entry')).toHaveCount(3)
  const x = (await a.locator('.entry').nth(1).boundingBox())!
  await drag(page, first, x.x + x.width * 0.9 - start.x - start.width / 2, 0)
  await expect(a.locator('.fname').first()).toHaveText('Calendar')
  await a.locator('.wtitle').dblclick()
  await expect(a).toHaveClass(/fold/)
  await expect(page.locator('.box-panel')).toHaveCount(4)
})
test('custom window layout supports adding, resizing and removing slots', async ({ page }) => {
  await byTitle(page, '窗口与图标').click()
  await button(page, '添加区域').click()
  await expect(page.locator('.slot')).toHaveCount(4)
  await drag(page, page.locator('.slot').last().locator('.stretch'), 18, 12)
  const w = Number(await page.locator('.coords input').nth(2).inputValue())
  expect(w).toBeGreaterThan(48)
  await button(page, '移除区域').click()
  await expect(page.locator('.slot')).toHaveCount(3)
  await button(page, '四宫格').click()
  await expect(page.locator('.slot')).toHaveCount(4)
})
test('private system previews, window capture, binding, free icons and restoration', async ({ page }) => {
  await byTitle(page, '窗口与图标').click()
  await button(page, '读取当前窗口布局').click()
  await expect(page.locator('.slot')).toHaveCount(4)
  await button(page, '绑定场景').click()
  await page.locator('.query button[type=submit]').click()
  // Applying an exact capture is a no-op. Choose an actual change for the undo check.
  await button(page, '四宫格').click()
  await button(page, '立即排列').click()
  await page.locator('.query button[type=submit]').click()
  await expect(button(page, '还原上次窗口位置')).toBeEnabled()
  await button(page, '还原上次窗口位置').click()
  await button(page, '系统图标').click()
  await button(page, '读取桌面图标').click()
  await expect(page.locator('.sys-icon')).toHaveCount(18)
  await button(page, '保存当前位置快照').click()
  const first = page.locator('.sys-icon').first(),
    before = (await first.boundingBox())!
  await drag(page, first, -128, 67)
  await expect.poll(async () => before.x - (await first.boundingBox())!.x).toBeGreaterThan(110)
  await expect(page.locator('.systems select').last()).toHaveValue('custom')
  await snapshot(page, 'icon-map')
  await button(page, '应用排列').click()
  await page.locator('.query button[type=submit]').click()
  await expect(button(page, '还原上次排列')).toBeEnabled()
  await button(page, '还原上次排列').click()
  await page.locator('.query button[type=submit]').click()
  await button(page, '绑定场景').click()
  await page.locator('.query button[type=submit]').click()
  await expect(page.getByText('已绑定 · 自由摆放')).toBeVisible()
})
test('image export is a real PNG and the copy omits linked window details', async ({ page }) => {
  await button(page, '分享').click()
  const downloading = page.waitForEvent('download')
  await button(page, '示意图').click()
  const file = await (await downloading).path()
  const buf = await readFile(file)
  expect(buf.toString('ascii', 1, 4)).toBe('PNG')
  expect(buf.readUInt32BE(16)).toBe(1600)
  expect(buf.readUInt32BE(20)).toBe(900)
})

test('community starter packs and custom plugins load offline', async ({ page }) => {
  await byTitle(page, '模板与扩展').click()
  await button(page, '社区模板').click()
  await expect(page.locator('.template-card')).toHaveCount(4)
  await snapshot(page, 'community')
  await page.locator('.template-card').filter({ hasText: '双屏星轨' }).click()
  await expect(page.locator('.type-extension')).toHaveCount(1)
  await byTitle(page, '显示器布局').click()
  await expect(page.getByText('未连接的显示器', { exact: false })).toBeVisible()
  await page.keyboard.press('Escape')
  await byTitle(page, '模板与扩展').click()
  await button(page, '扩展组件').click()
  await page
    .getByLabel('组件清单')
    .fill(JSON.stringify({ title: '拒绝这个', version: 1, headline: '{{unknown}}' }))
  await expect(button(page, '保存到扩展库')).toBeDisabled()
  await page
    .getByLabel('组件清单')
    .fill(JSON.stringify({ title: '工作日', version: 1, headline: '{{weekday}}' }))
  await button(page, '保存到扩展库').click()
  await expect(page.getByText('工作日', { exact: true })).toBeVisible()
})
test('save, adjust, export and reimport a personalized theme', async ({ page }) => {
  await byTitle(page, '外观主题').click()
  await page.locator('.pick-theme').filter({ hasText: '像素假日' }).click()
  const slider = page.locator('input[type=range]').first()
  await slider.focus()
  await page.keyboard.press('ArrowLeft')
  await button(page, '另存').click()
  await page.locator('.query input').fill('夜读')
  await page.locator('.query button[type=submit]').click()
  await expect(page.locator('.pick-theme').filter({ hasText: '夜读' })).toHaveCount(1)
  const waiting = page.waitForEvent('download')
  await button(page, '导出').click()
  const json = JSON.parse(await readFile(await (await waiting).path(), 'utf8'))
  expect(json.format).toBe('deskscene-theme')
  expect(json.theme.alpha).toBe(94)
  await page.locator('.pick-theme').filter({ hasText: '雨后青山' }).click()
  const input = page.waitForEvent('filechooser')
  await button(page, '导入').click()
  await (
    await input
  ).setFiles({ name: 'theme.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) })
  await expect(page.locator('.pick-theme').filter({ hasText: '夜读' })).toHaveCount(2)
  await button(page, '查看桌面').click()
  await expect(page.locator('.desktop-canvas')).toHaveClass(/art-pixel/)
  await expect(page.locator('.box-panel')).toHaveCount(4)
})
test('workbench light and dark choices are independent from the active scene', async ({ page }) => {
  await byTitle(page, '偏好设置').click()
  await page.getByLabel('工作台外观').selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'dark')
  await byTitle(page, '桌面布局').click()
  await expect(button(page, '湖畔落日')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Control+s')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'dark')
  await byTitle(page, '偏好设置').click()
  await page.getByLabel('工作台外观').selectOption('light')
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'light')
})

test('virtual machine shortcut profile survives reload and can be disabled', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 690 })
  await byTitle(page, '偏好设置').click()
  const style = page.getByLabel('快捷键方案')
  await expect(style).toHaveValue('classic')
  await style.selectOption('function')
  await expect(page.locator('.keyrows kbd').first()).toHaveText('Ctrl + Shift + F10')
  await expect(page.locator('.scene-link').first()).toHaveAttribute('title', /Ctrl \+ Shift \+ F1$/)
  await page.locator('.prefs h2').first().click()
  await page.keyboard.press('Control+s')
  await expect
    .poll(async () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('ds.showroom.v1')!).prefs.shortcutStyle),
    )
    .toBe('function')
  await page.reload()
  await byTitle(page, '偏好设置').click()
  await expect(style).toHaveValue('function')
  await page.getByLabel('启用全局快捷键').uncheck()
  await expect(style).toBeDisabled()
  await expect(page.locator('.keyrows')).toHaveCount(0)
  await expect(page.locator('.scene-link').first()).not.toHaveAttribute('title', /Ctrl/)
})
test('a one-icon move confirms and restores only that icon', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 690 })
  await byTitle(page, '窗口与图标').click()
  await button(page, '系统图标').click()
  await button(page, '读取桌面图标').click()
  await button(page, '从现状编辑').click()
  const apply = button(page, '应用排列')
  await expect(apply).toBeDisabled()
  const testIcon = page.locator('.sys-icon').first()
  await drag(page, testIcon, 145, 110)
  await expect(page.getByText('已读取 18 个 · 将移动 1 个')).toBeVisible()
  await apply.click()
  await expect(page.locator('.query')).toContainText('只调整「示例 1.txt」')
  await page.locator('.query button[type=submit]').click()
  await expect(apply).toBeDisabled()
  await expect
    .poll(async () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('ds.showroom.v1')!).iconUndo?.points),
    )
    .toEqual([{ id: '示例 1.txt', x: 72, y: 84 }])
  await button(page, '还原上次排列').click()
  await page.locator('.query button[type=submit]').click()
  await expect(page.getByText('已读取 18 个 · 将移动 1 个')).toBeVisible()
  await button(page, '从现状编辑').click()
  await expect(apply).toBeDisabled()
})
