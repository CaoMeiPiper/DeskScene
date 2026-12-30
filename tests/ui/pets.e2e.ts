import { test, expect, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { themes, makeScene, defaults } from '../../src/themes'
import { parsePlugin } from '../../src/transfer'
import { petDefaults } from '../../src/pets/companions'
import { panel, type Scene } from '../../src/model'
import { arrange } from '../../src/geometry'

const nav = (p: Page, s: string) => p.getByTitle(s, { exact: true }).first()
const click = (p: Page, s: string) => p.getByRole('button', { name: s, exact: true }).first().click()
const pet = (p: Page, id: string) => p.locator('.companion[data-pet="' + id + '"]')
const face = (p: Page, id: string) => pet(p, id).locator('.friend-art')
const seen = (p: Page, mood: string) => p.locator('.companion [data-mood="' + mood + '"]')
const state = (p: Page) =>
  p.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('ds.showroom.v1') || '{}')
    return store.scenes?.find((s: { id: string }) => s.id === store.active)
  }) as Promise<Scene | undefined>
async function open(p: Page) {
  await p.goto('/')
  await expect(p.locator('.companion')).toHaveCount(0)
  await nav(p, '桌面宠物').click()
}
async function friends(p: Page) {
  await open(p)
  await click(p, '新建伙伴时光')
  await expect(p.locator('.companion')).toHaveCount(3)
  await expect(p.locator('.type-files .entry')).toHaveCount(6)
}
async function center(el: Locator) {
  const b = (await el.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
async function hold(p: Page, el: Locator, dx: number, dy: number) {
  const start = await center(el)
  await p.mouse.move(start.x, start.y)
  await p.mouse.down()
  await p.mouse.move(start.x + dx, start.y + dy, { steps: 9 })
}
async function setup(p: Page, s: Scene) {
  const data = defaults()
  data.scenes = [s]
  data.active = s.id
  await p.addInitScript(
    (workspace) => localStorage.setItem('ds.showroom.v1', JSON.stringify(workspace)),
    data,
  )
  await p.goto('/')
  await expect(p.locator('.companion')).toHaveCount(3)
}
const errors: string[] = []
test.beforeEach(async ({ page }) => {
  errors.length = 0
  page.on('pageerror', (e) => errors.push(String(e)))
})
test.afterEach(async ({ page }) => {
  expect(errors).toEqual([])
  await expect(page.locator('.notice.err')).toHaveCount(0)
})
test('pets are opt-in per scene, keep nicknames on this device, persist changes and restore the previous group', async ({
  page: p,
}) => {
  await open(p)
  await expect(p.locator('.pet-model')).toHaveCount(3)
  await click(p, '摸摸')
  await expect(p.locator('.pet-model .pose-happy')).toHaveCount(3)
  await click(p, '小憩')
  await expect(p.locator('.pet-model .pose-sleep')).toHaveCount(3)
  await click(p, '唤醒')
  await expect(p.locator('.pet-model .pose-wake')).toHaveCount(3)
  await click(p, '一起上桌')
  await p.getByLabel('显示栗栗').uncheck()
  await nav(p, '修改小栖的昵称').click()
  await p.getByLabel('宠物昵称').fill('豆包')
  await p.getByLabel('宠物昵称').press('Enter')
  await expect(p.getByLabel('逗逗豆包')).toHaveCount(1)
  await click(p, '活泼')
  await p.locator('#pet-size').press('ArrowRight')
  await p.getByLabel('锁定位置').check()
  await click(p, '全部休息')
  await click(p, '唤回伙伴')
  await expect(p.getByLabel('显示栗栗')).not.toBeChecked()
  await click(p, '回到布局')
  await expect(p.getByLabel('摸摸豆包')).toBeVisible()
  await expect(p.locator('.companion')).toHaveCount(2)
  await p.keyboard.press('Control+s')
  await expect
    .poll(async () => (await state(p))?.layouts.main.pets)
    .toMatchObject({
      fixed: true,
      enabled: true,
      mode: 'playful',
      size: 116,
      names: { cat: '豆包' },
      members: ['cat', 'bot'],
    })
  await p.reload()
  await expect(p.getByLabel('摸摸豆包')).toBeVisible()
  const loc = pet(p, 'cat'),
    start = await center(loc)
  await hold(p, loc, 52, 35)
  await p.mouse.up()
  expect(await center(loc)).toEqual(start)
  await click(p, '专注时刻')
  await expect(p.locator('.companion')).toHaveCount(0)
  await click(p, '日常工作')
  await expect(p.locator('.companion')).toHaveCount(2)
})
test('all 11 palettes change the three costumes, including hand-drawn pixel figures and preview cancellation', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1536, height: 900 })
  await friends(p)
  await p.locator('.quick-themes').getByTitle('雨后青山').hover()
  await expect(p.locator('.companions [data-charm=forest]')).toHaveCount(3)
  await p.keyboard.press('Escape')
  await expect(p.locator('.companions [data-charm=aurora]')).toHaveCount(3)
  for (const t of themes) {
    await p.locator('.quick-themes').getByTitle(t.name, { exact: true }).click()
    await p.mouse.move(4, 3)
    await expect(p.locator('.companions [data-charm="' + t.art + '"]')).toHaveCount(3)
    await expect(p.locator('.companions .pet-charm')).toHaveCount(t.art === 'pixel' ? 0 : 3)
    await expect(p.locator('.companions .paint-pixel [shape-rendering=crispEdges]')).toHaveCount(
      t.art === 'pixel' ? 3 : 0,
    )
    const defs = await p.locator('.companions [id]').evaluateAll((ns) => ns.map((n) => n.id))
    expect(new Set(defs).size).toBe(defs.length)
  }
  await expect(p.locator('.type-clock')).toHaveCount(1)
})
test('pets respond to pats, tasks, focus, calendar, files, time, music and each other without changing focus', async ({
  page: p,
}) => {
  await friends(p)
  await nav(p, '桌面宠物').click()
  await click(p, '活泼')
  await click(p, '回到布局')
  await nav(p, '全屏预览').click()
  const cat = p.getByLabel('摸摸小栖')
  await cat.click()
  await expect(face(p, 'cat')).toHaveAttribute('data-mood', 'happy')
  await cat.click()
  await expect(face(p, 'cat')).toHaveAttribute('data-mood', 'play')
  await expect(seen(p, 'greet')).toHaveCount(1)
  await p.getByLabel('新增待办').fill('三位小伙伴')
  await p.getByLabel('新增待办').press('Enter')
  await expect(face(p, 'cat')).toHaveAttribute('data-mood', 'watch')
  await p.getByLabel('三位小伙伴').check()
  await expect(face(p, 'cat')).toHaveAttribute('data-mood', 'cheer')
  await expect(seen(p, 'wave')).toHaveCount(2)
  await p.locator('.type-clock time').click()
  await expect(face(p, 'panda')).toHaveAttribute('data-mood', 'wave')
  await nav(p, '下一个月').click()
  await expect(face(p, 'panda')).toHaveAttribute('data-mood', 'read')
  await p.locator('.type-files .entry').first().click()
  await expect(face(p, 'cat')).toHaveAttribute('data-mood', 'sniff')
  await nav(p, '下一首').click()
  await expect(face(p, 'bot')).toHaveAttribute('data-mood', 'dance')
  await p.locator('.type-pomodoro .play').click()
  await expect(seen(p, 'sleep')).toHaveCount(3)
  await nav(p, '上一个月').click()
  await cat.click()
  await expect(seen(p, 'sleep')).toHaveCount(3)
  await expect(p.locator('.sleep-pat')).toHaveCount(1)
  await p.locator('.type-pomodoro .play').click()
  await expect(seen(p, 'wake')).toHaveCount(3)
  await p.getByLabel('新增待办').focus()
  await p.mouse.move(230, 106)
  await expect(p.getByLabel('新增待办')).toBeFocused()
  await p.keyboard.press('Escape')
  await nav(p, '桌面宠物').click()
  await p.getByLabel('组件联动').uncheck()
  await click(p, '回到布局')
  await p.locator('.type-pomodoro .play').click()
  await nav(p, '下一个月').click()
  await expect(seen(p, 'idle')).toHaveCount(3)
  await cat.click()
  await expect(face(p, 'cat')).toHaveAttribute('data-mood', 'happy')
})
test('notes debounce, dates, status, activity and declarative widgets respond locally', async ({
  page: p,
}) => {
  const scene = makeScene('blank')
  const cards = scene.layouts.main.panels
  const plugin = parsePlugin(JSON.parse(await readFile('community/extensions/tide.json', 'utf-8')))
  for (const k of ['note', 'countdown', 'stats', 'activity', 'extension'] as const)
    cards.push(panel(k, { x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, undefined, k === 'extension' ? { plugin } : {}))
  arrange(cards, 'grid', { width: 1440, height: 900 })
  for (const b of cards) {
    b.y = 0.18 + 0.8 * b.y
    b.h *= 0.8
  }
  scene.layouts.main.pets = petDefaults()
  await setup(p, scene)
  await p.locator('.type-note textarea').fill('test-local')
  await expect(seen(p, 'think')).toHaveCount(0)
  await expect(seen(p, 'think')).toHaveCount(1)
  await expect(p.locator('.type-note textarea')).toBeFocused()
  await p.locator('.type-countdown input').fill('2031-04-22')
  await expect(seen(p, 'greet')).toHaveCount(1)
  for (const [kind, mood] of [
    ['stats', 'scan'],
    ['activity', 'play'],
    ['extension', 'watch'],
  ]) {
    await p.locator('.type-' + kind + ' .widget').click({ position: { x: 11, y: 52 } })
    await expect(seen(p, mood)).toHaveCount(1)
  }
})
test('scaled drag, Escape, keyboard offsets, undo, dock and auto placement stay consistent', async ({
  page: p,
}) => {
  await friends(p)
  const el = pet(p, 'cat'),
    button = el.locator('.pet-touch'),
    start = await center(el)
  await hold(p, el, 84, 4)
  await expect(el).toHaveClass(/lifting/)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  await expect.poll(async () => Math.abs((await center(el)).x - start.x)).toBeLessThan(1)
  await p.keyboard.down('Alt')
  await hold(p, el, 91, -9)
  await p.mouse.up()
  await p.keyboard.up('Alt')
  await expect.poll(async () => Math.abs((await center(el)).x - start.x - 91)).toBeLessThan(1)
  await p.keyboard.press('Control+z')
  await expect.poll(async () => Math.abs((await center(el)).x - start.x)).toBeLessThan(1)
  await button.focus()
  await button.press('Shift+ArrowLeft')
  await expect.poll(async () => (await center(el)).x).toBeLessThan(start.x - 15)
  await nav(p, '桌面宠物').click()
  await click(p, '自动归位')
  await click(p, '回到布局')
  await expect.poll(async () => Math.abs((await center(el)).x - start.x)).toBeLessThan(1)
  const clock = p.locator('.type-clock')
  const target = await center(clock)
  await hold(p, el, target.x - start.x, target.y - start.y)
  await p.mouse.up()
  await expect(el).toHaveAttribute('data-perch', (await clock.getAttribute('data-panel'))!)
  await p.keyboard.press('Control+s')
  await expect
    .poll(async () => (await state(p))?.layouts.main.pets?.homes.cat?.tile)
    .toEqual(await clock.getAttribute('data-panel'))
  await p.reload()
  await expect(el).toHaveAttribute('data-perch', (await clock.getAttribute('data-panel'))!)
})
for (const mode of ['calm', 'system', 'scene'])
  test('respects reduced motion with interactive expressions from ' + mode, async ({ page: p }) => {
    if (mode === 'system') await p.emulateMedia({ reducedMotion: 'reduce' })
    await friends(p)
    if (mode === 'scene') {
      await nav(p, '外观主题').click()
      await p.getByLabel('界面过渡动画').uncheck()
      await nav(p, '桌面布局').click()
    } else if (mode === 'calm') {
      await nav(p, '桌面宠物').click()
      await click(p, '安静')
      await click(p, '回到布局')
    }
    await p.getByLabel('摸摸点点').click()
    await expect(face(p, 'bot')).toHaveAttribute('data-mood', 'happy')
    expect(await p.locator('.companions').evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0)
    await p.getByLabel('摸摸点点').press('ArrowRight')
    expect(await p.locator('.companions').evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0)
  })
test('the personal name is not embedded in the share preview or public JSON', async ({ page: p }) => {
  const scene = makeScene('friends')
  scene.layouts.main.pets!.names.bot = 'private-nickname'
  await setup(p, scene)
  await click(p, '分享')
  await expect(p.locator('.share-box .mini-friend')).toHaveCount(3)
  const d = p.waitForEvent('download')
  await click(p, '示意图')
  const file = await d
  const png = await readFile(await file.path())
  expect(png.readUInt32BE(16)).toBe(1600)
  expect(png.includes('private-nickname')).toBeFalsy()
  if (process.env.DESKSCENE_SHOTS) await file.saveAs(process.env.DESKSCENE_SHOTS + '/poster.png')
  const exportFile = p.waitForEvent('download')
  await p.locator('.share-box').getByText('导出场景', { exact: true }).click()
  const doc = await readFile(await (await exportFile).path(), 'utf8')
  expect(doc).not.toContain('private-nickname')
  expect(JSON.parse(doc).layouts[0].pets.members).toEqual(['cat', 'panda', 'bot'])
})
test('small or dark workbenches preserve all pet controls and clear the wardrobe label', async ({
  page: p,
}) => {
  await open(p)
  for (const [width, height] of [
    [1440, 900],
    [1024, 650],
    [800, 570],
  ]) {
    await p.setViewportSize({ width, height })
    await p.emulateMedia({ colorScheme: width === 1440 ? 'light' : 'dark' })
    const room = p.locator('.pet-room')
    expect(await room.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1)
    const button = (await p.locator('.pet-costume').boundingBox())!,
      first = (await p.locator('.pet-model').first().boundingBox())!
    expect(first.y).toBeGreaterThan(button.y + button.height)
    for (const e of await room.locator('.toggle').all()) await expect(e).toBeVisible()
  }
})

test('small screen keeps the new scene in view after adding and resizing, including a long list', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1024, height: 693 })
  await friends(p)
  for (let i = 0; i < 4; i++) {
    await nav(p, '桌面宠物').click()
    await click(p, '新建伙伴时光')
  }
  await p.setViewportSize({ width: 800, height: 570 })
  const selected = p.locator('.scenes .scene-link[aria-pressed=true]')
  await expect(selected).toBeInViewport({ ratio: 0.99 })
  await expect(selected).toHaveText('伙伴时光')
  await p.keyboard.press('Control+s')
  await p.reload()
  await expect(selected).toBeInViewport({ ratio: 0.99 })
})
test('Ctrl+Z works on the wallpaper and pet toggles while text fields keep native undo', async ({
  page: p,
}) => {
  await friends(p)
  const wall = p.locator('.desk-options .toggle')
  await wall.focus()
  await wall.press('Space')
  await expect(wall).not.toBeChecked()
  await wall.press('Control+z')
  await expect(wall).toBeChecked()
  await wall.press('Control+y')
  await expect(wall).not.toBeChecked()
  await nav(p, '桌面宠物').click()
  const cat = p.getByLabel('显示小栖')
  await cat.uncheck()
  await cat.press('Control+z')
  await expect(cat).toBeChecked()
  await click(p, '回到布局')
  await p.getByLabel('新增待办').pressSequentially('tea')
  await p.getByLabel('新增待办').press('ControlOrMeta+z')
  await expect(p.getByLabel('新增待办')).toHaveValue('')
  await expect(wall).not.toBeChecked()
})
