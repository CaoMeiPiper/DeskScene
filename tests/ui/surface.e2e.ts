import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { importScene, parsePlugin } from '../../src/transfer'
import { makeScene } from '../../src/themes'
import { defaultPrefs, panel, virtualDisplay, type Box, type Live, type Perch } from '../../src/model'

// Exercise the real desktop component in an isolated browser. Only the native
// message boundary is replaced. No requests reach the machine's desktop.
type Recordings = {
  hits: { full: boolean; rects: Box[] }[]
  edits: { type: string; panel: string; patch: Partial<Box> & { id?: string; home?: Perch } }[]
}
declare global {
  interface Window {
    recorded: Recordings
  }
}

async function desktop(page: Page, wallpaper: boolean, maple = false, template = 'blank') {
  await page.setViewportSize({ width: 1024, height: 720 })
  const host = { ...virtualDisplay, width: 1024, height: 720 }
  const scene = maple
    ? importScene(JSON.parse(await readFile('community/scenes/maple-notes.json', 'utf-8')))
    : makeScene(template)
  scene.wallpaper = wallpaper
  const preview = template !== 'blank'
  const clock =
    scene.layouts.main.panels.find((p) => p.kind === 'clock') ||
    panel('clock', { x: 0.25, y: 0.1, w: 0.25, h: 0.25 })
  if (maple) {
    const plugin = parsePlugin(JSON.parse(await readFile('community/extensions/tide.json', 'utf-8')))
    Object.assign(clock, {
      kind: 'extension',
      title: plugin.title,
      plugin,
      x: 390 / 1024,
      y: 252 / 720,
      w: 244 / 1024,
      h: 185 / 720,
    })
  }
  if (!preview) scene.layouts.main.panels.push(clock)
  else
    for (const p of scene.layouts.main.panels) if (p.kind === 'files') p.pins = ['1', '2', '3', '4', '5', '6']
  const config: Live = {
    prefs: { ...defaultPrefs(), snap: maple },
    screen: 'main',
    scene,
    monitor: host,
  }
  await page.addInitScript((data) => {
    const label = 'desk-preview'
    const recorded: Recordings = { hits: [], edits: [] }
    let callbackId = 0
    Object.assign(window, {
      recorded,
      isTauri: true,
      __TAURI_INTERNALS__: {
        metadata: { currentWindow: { label }, currentWebview: { label, windowLabel: label } },
        transformCallback: () => ++callbackId,
        invoke: async (cmd: string, args: { payload?: unknown }) => {
          if (cmd === 'get_surface') return data
          if (cmd === 'directory') {
            const pins = data.scene.layouts.main.panels.find((p) => p.kind === 'files')?.pins || []
            const items = pins.map((id) => ({
              id,
              kind: 'app',
              name: '入口' + id + '.exe',
              ext: 'exe',
              size: 0,
              modified: 0,
            }))
            return { items, count: items.length, label: '', truncated: false }
          }
          if (cmd === 'file_op') return ''
          if (cmd === 'stats') return { cpu: 19, memory: 46, used: 625000, total: 1100000, down: 0, up: 0 }
          if (cmd.startsWith('plugin:event|')) return ++callbackId
          if (cmd === 'surface_event') recorded.edits.push(JSON.parse(JSON.stringify(args.payload)))
          else if (cmd === 'hit_test') recorded.hits.push(JSON.parse(JSON.stringify(args)))
          else throw new Error('Unexpected native request ' + cmd)
        },
      },
    })
  }, config)
  await page.goto('/')
  const tile = page.locator(`.surface [data-panel="${clock.id}"]`)
  await expect(tile).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.recorded.hits.at(-1)?.full)).toEqual(wallpaper)
  return { tile, id: clock.id }
}

test('wallpaper drag only commits one edit and leaves the native region stable', async ({ page }) => {
  const { tile, id } = await desktop(page, true)
  const atRest = await page.evaluate(() => window.recorded.hits.length)
  await page.mouse.move(315, 90)
  await page.mouse.down()
  await page.mouse.move(429, 316, { steps: 12 })
  await page.mouse.up()
  const after = await tile.boundingBox()
  expect(after).toMatchObject({ x: 370, y: 298, width: 256, height: 180 })
  const { hits, edits } = await page.evaluate(() => window.recorded)
  expect(edits).toEqual([
    { type: 'patch', panel: id, patch: { x: 370 / 1024, y: 298 / 720, w: 0.25, h: 0.25 } },
  ])
  expect(hits.length).toBe(atRest)
})

test('transparent drag restores click-through on release at the updated position', async ({ page }) => {
  const { tile } = await desktop(page, false)
  const atRest = await page.evaluate(() => window.recorded.hits.length)
  await page.mouse.move(315, 90)
  await page.mouse.down()
  await page.mouse.move(484, 215, { steps: 9 })
  await page.mouse.up()
  await expect(tile).toHaveCSS('left', '425px')
  const { hits, edits } = await page.evaluate(() => window.recorded)
  expect(edits).toHaveLength(1)
  expect(hits.slice(atRest).map((h) => h.full)).toEqual([true, false])
  expect(hits.at(-1)?.rects).toEqual([{ x: 420, y: 192, w: 266, h: 190 }])
})

test('a release at a new position works when a remote desktop coalesces drag events', async ({ page }) => {
  const { tile } = await desktop(page, true)
  // Keep the physical mouse down so setPointerCapture operates on a real pointer.
  await page.mouse.move(315, 90)
  await page.mouse.down()
  await tile.dispatchEvent('pointerup', {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    clientX: 424,
    clientY: 295,
    bubbles: true,
  })
  await page.mouse.up()
  await expect(tile).toHaveCSS('left', '365px')
  await expect(tile).toHaveCSS('top', '277px')
  expect(await page.evaluate(() => window.recorded.edits)).toHaveLength(1)
})

test('another pointer cannot finish a resize and cancellation does not commit', async ({ page }) => {
  const { tile } = await desktop(page, false)
  await page.mouse.move(510, 250)
  await page.mouse.down()
  await page.mouse.move(579, 305, { steps: 4 })
  await tile.dispatchEvent('pointerup', { pointerId: 7, clientX: 132, clientY: 100, bubbles: true })
  await expect(tile).toHaveClass(/dragging/)
  await tile.dispatchEvent('pointercancel', { pointerId: 1, bubbles: true })
  await page.mouse.up()
  await expect(tile).not.toHaveClass(/dragging/)
  expect(await tile.boundingBox()).toMatchObject({ x: 256, y: 72, width: 256, height: 180 })
  const { edits, hits } = await page.evaluate(() => window.recorded)
  expect(edits).toEqual([])
  expect(hits.at(-1)?.full).toBe(false)
})

test('drag the imported Tide clock in Maple at the Windows VM work area size', async ({ page }) => {
  const { tile, id } = await desktop(page, true, true)
  const panels = page.locator('.surface .box-panel')
  await expect(panels).toHaveCount(5)
  await expect(tile.locator('[data-grip]')).toContainText('潮汐时刻')
  await expect(tile).toHaveCSS('left', '390px')
  await expect(tile).toHaveCSS('top', '252px')
  if (process.env.DESKSCENE_SHOTS)
    await page.screenshot({ path: process.env.DESKSCENE_SHOTS + '/maple-before.png', animations: 'disabled' })
  const neighbors = await panels.evaluateAll((nodes) => nodes.slice(0, 4).map((e) => e.getAttribute('style')))
  await page.mouse.move(442, 273)
  await page.mouse.down()
  await page.mouse.move(393, 55, { steps: 12 })
  await expect(tile).toHaveClass(/lifted/)
  await expect(page.locator('.guide.along-y')).toHaveCSS('top', '223px')
  await page.keyboard.down('Alt')
  await expect(page.locator('.guide')).toHaveCount(0)
  await expect(tile).toHaveCSS('left', '341px')
  await page.mouse.move(394, 55)
  await expect(page.locator('.guide')).toHaveCount(0)
  await page.keyboard.up('Alt')
  await expect(page.locator('.guide.along-y')).toHaveCSS('top', '223px')
  await page.mouse.move(393, 55)
  await expect(page.locator('.guide.along-y')).toHaveCSS('top', '223px')
  await page.mouse.up()
  await expect(page.locator('.guide')).toHaveCount(0)
  await expect(tile).not.toHaveClass(/dragging/)
  await expect(tile).toHaveCSS('left', '336px')
  // The nearer bottom edge of the writing plan takes precedence over the grid.
  // round((.06 + .25) * 720) - 185 = 38.
  await expect(tile).toHaveCSS('top', '38px')
  const plan = await panels.filter({ hasText: '写作计划' }).boundingBox()
  expect(plan!.y + plan!.height).toBe(38 + 185)
  await expect(tile).toHaveCSS('width', '244px')
  await expect(tile).toHaveCSS('height', '185px')
  if (process.env.DESKSCENE_SHOTS)
    await page.screenshot({ path: process.env.DESKSCENE_SHOTS + '/maple-after.png', animations: 'disabled' })
  expect(await panels.evaluateAll((nodes) => nodes.slice(0, 4).map((e) => e.getAttribute('style')))).toEqual(
    neighbors,
  )
  expect(await page.evaluate(() => window.recorded.edits)).toEqual([
    { type: 'patch', panel: id, patch: { x: 336 / 1024, y: 38 / 720, w: 244 / 1024, h: 185 / 720 } },
  ])
})

for (const template of ['prism', 'observatory', 'arcade', 'friends']) {
  test('new template fits the Windows 1024 by 720 work area: ' + template, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-08-31T02:24:20Z'))
    await desktop(page, true, false, template)
    await expect(page.locator('.entry')).toHaveCount(6)
    await expect(page.locator('.surface .type-clock .bigtime')).toContainText('10:24')
    const content = page.locator('.surface .box-panel :is(.fitems,.widget)')
    if (process.env.DESKSCENE_SHOTS)
      await page.screenshot({
        path: process.env.DESKSCENE_SHOTS + '/surface-' + template + '.png',
        animations: 'disabled',
      })
    const overflow = await content.evaluateAll((nodes) =>
      nodes
        .map((n) => [n.className, n.scrollWidth - n.clientWidth, n.scrollHeight - n.clientHeight] as const)
        .filter(([, w, h]) => w > 1 || h > 1),
    )
    expect(overflow).toEqual([])
    const rects = await page
      .locator('.surface .box-panel')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    const button = (await page.locator('.back-btn').boundingBox())!
    expect(
      rects.every(
        (b) =>
          b.bottom <= button.y ||
          b.top >= button.y + button.height ||
          b.right <= button.x ||
          b.left >= button.x + button.width,
      ),
    ).toBe(true)
    expect(rects.every((b) => b.top >= 0 && b.left >= 0 && b.bottom <= 720 && b.right <= 1024)).toBe(true)
    await expect(page.locator('.surface .box-panel')).toHaveCount(
      makeScene(template).layouts.main.panels.length,
    )
    await expect(page.locator('.notice.err')).toHaveCount(0)
  })
}

test('Escape retracts a live clock drag without sending an edit and leaves the next gesture responsive', async ({
  page,
}) => {
  const { tile } = await desktop(page, true, true)
  await page.mouse.move(442, 273)
  await page.mouse.down()
  await page.mouse.move(393, 55, { steps: 14 })
  await expect(tile).toHaveClass(/lifted/)
  await expect(page.locator('.size-tip')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(tile).not.toHaveClass(/dragging/)
  await page.mouse.up()
  await expect(tile).toHaveCSS('left', '390px')
  await expect(tile).toHaveCSS('top', '252px')
  await expect(page.locator('.guide')).toHaveCount(0)
  expect(await page.evaluate(() => window.recorded.edits)).toEqual([])
  await page.mouse.move(632, 434)
  await page.mouse.down()
  await page.mouse.move(676, 502, { steps: 8 })
  await expect(page.locator('.size-tip')).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('.size-tip')).toHaveCount(0)
  expect(await page.evaluate(() => window.recorded.edits)).toHaveLength(1)
})
test('drag guide breaks above and below the transparent clock face', async ({ page }) => {
  const { tile } = await desktop(page, true, true)
  await page.mouse.move(442, 273)
  await page.mouse.down()
  await page.mouse.move(442, 75, { steps: 10 })
  const guide = page.locator('.guide.along-x')
  await expect(guide).toHaveCSS('left', '512px')
  const { y, height } = (await tile.boundingBox())!
  const runs = await guide
    .locator('i')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
  expect(runs.length).toBeGreaterThanOrEqual(2)
  expect(runs.every((r) => r.bottom < y || r.top > y + height)).toBe(true)
  await page.mouse.up()
})

for (const wallpaper of [true, false])
  test(
    'desktop pets use a stable native region, a single commit, and cancel cleanly, wallpaper=' + wallpaper,
    async ({ page }) => {
      await desktop(page, wallpaper, false, 'friends')
      const cat = page.locator('[data-pet=cat]'),
        button = cat.locator('button')
      await expect(cat).toHaveCSS('left', '126px')
      const original = (await cat.boundingBox())!
      const grab = { x: original.x + original.width / 2, y: original.y + original.height / 2 }
      const initial = await page.evaluate(() => window.recorded.hits.length)
      await button.click()
      await expect(cat.locator('svg')).toHaveAttribute('data-mood', 'happy')
      expect(await page.evaluate(() => window.recorded.edits)).toEqual([])
      await page.mouse.move(grab.x, grab.y)
      await page.mouse.down()
      await page.mouse.move(grab.x + 50, grab.y - 2, { steps: 5 })
      await expect(cat).toHaveClass(/lifting/)
      await expect.poll(() => page.evaluate(() => window.recorded.hits.at(-1)?.full)).toBe(true)
      await page.keyboard.press('Escape')
      await page.mouse.up()
      await expect(cat).toHaveCSS('left', original.x + 'px')
      await expect.poll(() => page.evaluate(() => window.recorded.hits.at(-1)?.full)).toBe(wallpaper)
      expect(await page.evaluate(() => window.recorded.edits)).toEqual([])
      await expect.poll(() => cat.evaluate((el) => el.getAnimations().length)).toBe(0)
      await page.mouse.move(grab.x, grab.y)
      await page.mouse.down()
      await page.mouse.move(grab.x + 129, grab.y - 5, { steps: 10 })
      await expect(cat).toHaveClass(/lifting/)
      await button.dispatchEvent('pointerup', { pointerId: 7, button: 0, clientX: 119, clientY: 181 })
      await expect(cat).toHaveClass(/lifting/)
      await page.mouse.up()
      await expect(cat).not.toHaveClass(/lifting/)
      await expect(cat).toHaveCSS('left', original.x + 129 + 'px')
      const { hits, edits } = await page.evaluate(() => window.recorded)
      expect(edits).toHaveLength(1)
      expect(edits[0]).toMatchObject({ type: 'perch', patch: { id: 'cat' } })
      expect(edits[0].patch.home?.x).toBeCloseTo((grab.x + 129) / 1024, 2)
      expect(hits.slice(initial).map((h) => h.full)).toEqual(wallpaper ? [] : [true, false, true, false])
      if (!wallpaper) {
        const inside = (x: number, y: number) =>
          hits.at(-1)!.rects.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)
        expect(hits.at(-1)!.rects).toHaveLength(12)
        expect(inside(grab.x, grab.y)).toBe(false)
        expect(inside(grab.x + 129, grab.y - 5)).toBe(true)
        expect(inside(5, 5)).toBe(false)
        expect(inside(300, 700)).toBe(false)
        expect(inside(480, 170)).toBe(true)
      }
    },
  )
test('screen sleep and pointer cancellation cannot leak pet drag state', async ({ page }) => {
  await desktop(page, false, false, 'friends')
  const button = page.getByLabel('摸摸栗栗')
  for (const cancelled of ['pointercancel', 'blur']) {
    await page.mouse.move(512, 100)
    await page.mouse.down()
    await page.mouse.move(610, 89, { steps: 8 })
    await expect(page.locator('.lifting')).toHaveCount(1)
    if (cancelled === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    else await button.dispatchEvent('pointercancel', { pointerId: 1, bubbles: true })
    await page.mouse.up()
    await expect(page.locator('.lifting')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => window.recorded.hits.at(-1)?.full)).toBe(false)
    expect(await page.evaluate(() => window.recorded.edits)).toEqual([])
  }
  await button.click()
  await expect(page.locator('.friend-panda')).toHaveAttribute('data-mood', 'happy')
})
test('coalesced pointer release is honored for a desktop pet without changing panels', async ({ page }) => {
  await desktop(page, true, false, 'friends')
  const button = page.getByLabel('摸摸点点')
  const origin = await button.boundingBox()
  expect(origin).toBeTruthy()
  await page.mouse.move(837, 100)
  await page.mouse.down()
  await button.dispatchEvent('pointerup', { pointerId: 1, button: 0, clientX: 727, clientY: 100 })
  await page.mouse.up()
  const edits = await page.evaluate(() => window.recorded.edits)
  expect(edits).toHaveLength(1)
  expect(edits[0]).toMatchObject({ type: 'perch', patch: { id: 'bot' } })
  await expect(page.locator('.type-pomodoro')).toHaveCSS('left', '691px')
})

for (const wallpaper of [true, false]) {
  test(
    'self-directed desktop visits leave no saved edits or stale targets, wallpaper=' + wallpaper,
    async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-01T05:00:00Z') })
      await page.clock.pauseAt(new Date('2026-12-01T05:05:00Z'))
      await desktop(page, wallpaper, false, 'friends')
      const cat = page.locator('.companion[data-pet=cat]')
      const cast = page.locator('.companions')
      const original = (await cat.boundingBox())!
      const initial = await page.evaluate(() => window.recorded.hits.at(-1))
      for (let i = 0; i < 65 && (await cast.getAttribute('data-trip')) !== 'meet'; i++)
        await page.clock.runFor(220)
      await expect(cast).toHaveAttribute('data-trip', 'meet')
      await page.clock.runFor(920)
      await expect(page.locator('.meeting-mark')).toBeVisible()
      const current = (await cat.boundingBox())!
      expect(current.x - original.x).toBeGreaterThan(146)
      const hits = await page.evaluate(() => window.recorded.hits)
      if (wallpaper) expect(hits).toEqual([initial])
      else {
        expect(
          hits.every(
            (h) =>
              !h.full &&
              h.rects.length <= 13 &&
              h.rects.every((b) => Object.values(b).every(Number.isInteger)),
          ),
        ).toBe(true)
        const inside = (b: { x: number; y: number; width: number; height: number }) =>
          hits
            .at(-1)!
            .rects.some(
              (q) =>
                q.x <= b.x + b.width / 2 &&
                q.x + q.w > b.x + b.width / 2 &&
                q.y <= b.y + b.height / 2 &&
                q.y + q.h > b.y + b.height / 2,
            )
        expect(inside(original)).toBe(false)
        expect(inside(current)).toBe(true)
        expect(inside((await page.locator('.meeting-mark').boundingBox())!)).toBe(true)
        expect(hits.length).toBeLessThan(180)
      }
      await page.clock.runFor(10500)
      expect(await cast.getAttribute('data-trip')).toBeNull()
      expect(await cat.boundingBox()).toEqual(original)
      expect(await page.evaluate(() => window.recorded.hits.at(-1))).toEqual(initial)
      expect(await page.evaluate(() => window.recorded.edits)).toEqual([])
    },
  )
}
test('on a transparent desktop drag a visiting cat from its visible point and keep only the user edit', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-01T05:00:00Z') })
  await page.clock.pauseAt(new Date('2026-12-01T05:05:00Z'))
  await desktop(page, false, false, 'friends')
  const cat = page.locator('.companion[data-pet=cat]')
  const cast = page.locator('.companions')
  for (let i = 0; i < 65 && (await cast.getAttribute('data-trip')) !== 'meet'; i++)
    await page.clock.runFor(215)
  await expect(cast).toHaveAttribute('data-trip', 'meet')
  const start = (await cat.boundingBox())!
  const x = start.x + start.width / 2,
    y = start.y + start.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 76, y - 9, { steps: 4 })
  await expect(cat).toHaveClass(/lifting/)
  expect(await page.evaluate(() => window.recorded.hits.at(-1)?.full)).toBe(true)
  await page.keyboard.down('Alt')
  await page.mouse.up()
  await page.keyboard.up('Alt')
  const log = await page.evaluate(() => window.recorded)
  expect(log.edits).toHaveLength(1)
  expect(log.edits[0]).toMatchObject({ type: 'perch', patch: { id: 'cat' } })
  expect(log.edits[0].patch.home?.x).toBeCloseTo((x - 76) / 1024, 3)
  expect(log.hits.at(-1)?.full).toBe(false)
  expect(await cast.getAttribute('data-trip')).toBeNull()
})

test('clock recovers after visible wall-time changes and page resume', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T01:03:00Z') })
  await page.clock.pauseAt(new Date('2026-12-30T01:04:11Z'))
  const { tile } = await desktop(page, true)
  const time = tile.locator('time.bigtime')
  await expect(time).toHaveText('09:04')
  await page.clock.setSystemTime(new Date('2026-12-30T02:04:11Z'))
  await page.clock.runFor(2010)
  await expect(time).toHaveText('10:04')
  await page.clock.setSystemTime(new Date('2026-12-29T15:59:56Z'))
  await page.clock.runFor(2010)
  await expect(time).toHaveText('23:59')
  await page.clock.runFor(2050)
  await expect(time).toHaveText('00:00')
  await page.clock.setSystemTime(new Date('2026-12-30T00:02:01Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('resume')))
  await expect(time).toHaveText('08:02')
  await expect(tile.locator('.seconds-display span')).toHaveCount(0)
})
