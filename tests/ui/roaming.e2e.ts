import { expect, test, type Page } from '@playwright/test'
import { defaults, makeScene, themes } from '../../src/themes'
import type { Scene } from '../../src/model'

const cast = (p: Page) => p.locator('.companions')
const button = (p: Page) => p.locator('.outing-button')
const cat = (p: Page) => p.locator('.companion[data-pet=cat]')
const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first().click()
const room = (p: Page) => p.getByTitle('桌面宠物', { exact: true }).first().click()
async function open(p: Page, s: Scene = makeScene('friends')) {
  const state = defaults()
  state.active = s.id
  state.scenes = [s]
  await p.clock.install({ time: new Date('2026-12-01T04:07:00Z') })
  await p.clock.pauseAt(new Date('2026-12-01T04:08:00Z'))
  await p.addInitScript((data) => {
    if (!localStorage.getItem('ds.showroom.v1')) localStorage.setItem('ds.showroom.v1', JSON.stringify(data))
  }, state)
  await p.goto('/')
  await expect(p.locator('.companion')).toHaveCount(3)
  await p.clock.runFor(450)
}
const full = async (p: Page) => {
  await click(p, '全屏预览')
  await p.clock.runFor(240)
}
const step = async (p: Page, kind: string, max = 16000) => {
  for (let n = 0; n < max; n += 140) {
    if (((await cast(p).getAttribute('data-trip')) || '') === kind) return
    await p.clock.runFor(140)
  }
  throw Error('Missing ' + (kind || 'finish') + ' in ' + (await cast(p).getAttribute('data-trip')))
}
const launch = async (p: Page) => {
  await expect(button(p)).toBeEnabled()
  await button(p).click({ force: true })
  await expect(cast(p)).toHaveAttribute('data-trip', 'notice')
}
test('only the live preview roams, returns home and cycles through all three greetings', async ({
  page: p,
}) => {
  await open(p)
  await p.clock.runFor(11000)
  expect(await cast(p).getAttribute('data-trip')).toBeNull()
  await full(p)
  const before = await cat(p).boundingBox()
  await step(p, 'walk', 12500)
  await expect(cast(p)).toHaveAttribute('data-guest', 'cat')
  await expect(button(p)).toBeDisabled()
  for (const [id, game] of [
    ['cat', 'nuzzle'],
    ['panda', 'five'],
    ['bot', 'spark'],
  ]) {
    if (id !== 'cat') await launch(p)
    await expect(cast(p)).toHaveAttribute('data-guest', id)
    await step(p, 'leap')
    await expect(p.locator('[data-pet=' + id + ']')).toHaveAttribute('data-motion', 'leap')
    await step(p, 'meet')
    await p.clock.runFor(930)
    await expect(p.locator('.meeting-mark')).toHaveAttribute('data-kind', game)
    await expect(p.locator('[data-motion="' + game + '"]')).toHaveCount(2)
    await p.clock.runFor(2300)
    await expect(cast(p)).toHaveAttribute('data-returning', 'true')
    await step(p, '')
    expect(await cat(p).boundingBox()).toEqual(before)
  }
  await p.keyboard.press('Escape')
  await p.clock.runFor(2200)
  const data = await p.evaluate(() => JSON.parse(localStorage.getItem('ds.showroom.v1')!))
  expect(data.scenes[0].layouts.main.pets.homes).toEqual({})
})
test('the stepping-stone preset provides two different landings on the way to a friend', async ({
  page: p,
}) => {
  await open(p)
  await p.getByTitle('模板与扩展', { exact: true }).first().click()
  await p.getByText('林间踏石', { exact: true }).first().click()
  await expect(p.locator('.scene-link[aria-pressed=true]')).toHaveText('林间踏石')
  await room(p)
  await click(p, '预览散步')
  await step(p, 'leap')
  await step(p, 'settle')
  const first = await cat(p).getAttribute('data-perch')
  expect(first).toBeTruthy()
  await step(p, 'leap')
  await step(p, 'settle')
  expect(await cat(p).getAttribute('data-perch')).not.toBe(first)
  await step(p, 'meet')
  await expect(cast(p)).toHaveAttribute('data-game', 'nuzzle')
})
test('switches persist and a single rehearsal works with automatic roaming off', async ({ page: p }) => {
  await open(p)
  await room(p)
  await p.getByLabel('自由散步').uncheck()
  await p.getByLabel('伙伴互动').uncheck()
  await p.keyboard.press('Control+s')
  await p.clock.runFor(900)
  await p.reload()
  await room(p)
  await expect(p.getByLabel('自由散步')).not.toBeChecked()
  await expect(p.getByLabel('伙伴互动')).not.toBeChecked()
  await click(p, '预览散步')
  await step(p, 'walk')
  expect(await cast(p).getAttribute('data-game')).toBeNull()
  await step(p, '')
  await p.clock.runFor(65000)
  expect(await cast(p).getAttribute('data-trip')).toBeNull()
  await expect(button(p)).toHaveText('去散步')
})
test('pausing focus while airborne lands the visitor before sleeping and wakes it on the same route', async ({
  page: p,
}) => {
  await open(p)
  await full(p)
  await launch(p)
  await step(p, 'leap')
  await p.locator('.w-pomodoro .play').click()
  await p.clock.runFor(1400)
  await expect(cast(p)).toHaveAttribute('data-trip', 'settle')
  await expect(p.locator('.companion .pose-sleep')).toHaveCount(3)
  const resting = await cat(p).boundingBox()
  await p.clock.runFor(11000)
  expect(await cat(p).boundingBox()).toEqual(resting)
  await p.locator('.w-pomodoro [title="重置"]').click()
  await expect(p.locator('.companion .pose-wake')).toHaveCount(3)
  await step(p, 'meet')
  await step(p, '')
})
test('hold a moving pet, release to resume, cancel a drag, and interrupt gracefully for reduced motion', async ({
  page: p,
}) => {
  await open(p)
  await full(p)
  await launch(p)
  await step(p, 'walk')
  await p.clock.runFor(680)
  const b = (await cat(p).boundingBox())!
  const x = b.x + b.width / 2,
    y = b.y + b.height * 0.55
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.clock.runFor(1700)
  expect(await cat(p).boundingBox()).toEqual(b)
  await p.mouse.up()
  await expect(cat(p).locator('.sleep-pat')).toBeVisible()
  await p.clock.runFor(215)
  const current = (await cat(p).boundingBox())!
  expect(current.x).toBeGreaterThan(b.x + 4)
  await p.mouse.move(current.x + current.width / 2, y)
  await p.mouse.down()
  await p.mouse.move(current.x + current.width / 2 + 23, y + 14)
  await expect(cat(p)).toHaveClass(/lifting/)
  expect((await cat(p).boundingBox())!.x).toBeCloseTo(current.x + 23, 0)
  await p.keyboard.press('Escape')
  await p.mouse.up()
  await expect(p.locator('.exit-full')).toBeVisible()
  expect(await cast(p).getAttribute('data-trip')).toBeNull()
  await expect.poll(() => cat(p).evaluate((el) => el.getAnimations().length)).toBe(0)
  await launch(p)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await expect(button(p)).toHaveCount(0)
  await p.clock.runFor(15000)
  expect(await cast(p).getAttribute('data-trip')).toBeNull()
})
test('locking positions and calm mode prevent unscheduled movement', async ({ page: p }) => {
  await open(p)
  await room(p)
  const tryIt = p.getByRole('button', { name: '预览散步', exact: true })
  await p.getByLabel('锁定位置').check()
  await expect(tryIt).toBeDisabled()
  await p.getByLabel('锁定位置').uncheck()
  await click(p, '安静')
  await expect(tryIt).toBeDisabled()
  await click(p, '活泼')
  await expect(tryIt).toBeEnabled()
  await full(p)
  await p.clock.runFor(4900)
  await expect(cast(p)).toHaveAttribute('data-guest', 'cat')
  await p.keyboard.press('Escape')
  await p.clock.runFor(18000)
  expect(await cast(p).getAttribute('data-trip')).toBeNull()
})
test('the pixel theme uses complete arms for a high-five, without touching the saved homes', async ({
  page: p,
}) => {
  const s = makeScene('friends')
  s.theme = themes.find((t) => t.art === 'pixel')!
  await open(p, s)
  await full(p)
  await launch(p)
  await p.clock.runFor(14200)
  await launch(p)
  await step(p, 'meet')
  await p.clock.runFor(870)
  await expect(p.locator('.meeting-mark.pixel-mark')).toHaveAttribute('data-kind', 'five')
  await expect(p.locator('.on-tour.paint-pixel')).toHaveCount(3)
  await expect(p.locator('.friend-bot path[stroke-width="14"]')).toHaveCount(2)
})

test('all eleven themes animate the visitors and end cleanly when leaving preview', async ({ page: p }) => {
  test.setTimeout(45000)
  await p.setViewportSize({ width: 1536, height: 900 })
  await open(p)
  for (const theme of themes) {
    await p.locator('.quick-themes').getByTitle(theme.name, { exact: true }).click()
    await p.mouse.move(3, 8)
    await full(p)
    await launch(p)
    await step(p, 'leap')
    await expect(p.locator('.companions .on-tour[data-charm="' + theme.art + '"]')).toHaveCount(3)
    await step(p, 'meet')
    await p.clock.runFor(1030)
    await expect(p.locator('.meeting-mark')).toBeVisible()
    await p.keyboard.press('Escape')
    await p.clock.runFor(480)
    expect(await cast(p).getAttribute('data-trip')).toBeNull()
    await expect(p.locator('.on-tour')).toHaveCount(0)
  }
})
test('a theme with motion turned off blocks automatic and user-requested excursions', async ({ page: p }) => {
  const s = makeScene('friends')
  s.theme.motion = false
  await open(p, s)
  await room(p)
  await expect(p.locator('.stroll-action')).toBeDisabled()
  await full(p)
  await p.clock.runFor(16500)
  await expect(button(p)).toHaveCount(0)
  expect(await cast(p).getAttribute('data-trip')).toBeNull()
})
test('the automatic schedule sometimes explores alone, even for social companions', async ({ page: p }) => {
  test.setTimeout(42000)
  const s = makeScene('friends')
  s.layouts.main.pets!.mode = 'playful'
  await open(p, s)
  await full(p)
  const order = []
  for (let i = 0; i < 6; i++) {
    for (let n = 0; n < 64 && !(await cast(p).getAttribute('data-trip')); n++) await p.clock.runFor(500)
    expect(await cast(p).getAttribute('data-trip')).toBeTruthy()
    order.push(await cast(p).getAttribute('data-game'))
    if (!order.at(-1)) break
    await step(p, '')
  }
  expect(order.slice(0, 3)).toEqual(['nuzzle', 'five', 'spark'])
  expect(order).toContain(null)
})
