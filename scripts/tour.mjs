// Capture only the offline preview in a fresh, network-disabled test context.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { access } from 'node:fs/promises'

const file = resolve(process.argv[2] || 'dist/DeskScene.html')
const companions = process.argv.includes('--pets')
const movie = resolve(process.argv[3] || 'DeskScene-tour.mp4')
const ffmpeg = process.env.FFMPEG || 'ffmpeg'
await access(file)
const browser = await chromium.launch({ channel: process.env.DESKSCENE_TEST_BROWSER || undefined })
const fps = 30
const encoder = spawn(
  ffmpeg,
  [
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    String(fps),
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    '-i',
    'pipe:0',
    '-an',
    '-pix_fmt',
    'yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-threads',
    '3',
    '-crf',
    '16',
    '-movflags',
    '+faststart',
    movie,
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] },
)
const result = once(encoder, 'close')
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    colorScheme: 'light',
    offline: true,
    timezoneId: 'Asia/Shanghai',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(6000)
  // Use a fixed start, then advance the actual app clock and animations together.
  await page.clock.install({ time: new Date('2026-12-29T02:23:00Z') })
  await page.clock.pauseAt(new Date('2026-12-29T02:24:04Z'))
  await page.goto(pathToFileURL(file).href)
  const title = (s) => page.getByTitle(s, { exact: true }).first()
  const one = (s) => page.locator(s).first()
  const theme = (s) => page.locator('.quick-themes').getByTitle(s, { exact: true })
  const prepare = async (l) => l.evaluate((el) => el.click())
  await one('.type-clock').waitFor()
  await prepare(title('模板与扩展'))
  await prepare(page.locator('.template-card').filter({ hasText: companions ? '伙伴时光' : '浮光看板' }))
  await one('.type-calendar').waitFor()
  for (const text of ['归档本周的照片', '整理桌面文件', '专心读书 25 分钟']) {
    await page.getByLabel('新增待办').fill(text)
    await page.keyboard.press('Enter')
  }
  await prepare(one('.todo input'))
  await prepare(title('全屏预览'))
  await page.clock.runFor(3600)
  if (companions) await page.addStyleTag({ content: '.exit-full,.notice{visibility:hidden !important}' })
  await page.evaluate(() => {
    const cursor = document.createElement('div')
    cursor.id = 'demo-pointer'
    cursor.style.cssText =
      'position:fixed;pointer-events:none;z-index:99999;left:0;top:0;filter:drop-shadow(0 2px 3px #05182635)'
    cursor.innerHTML =
      '<svg width="66" height="66" viewBox="-33 -33 66 66"><circle r="0" fill="#f1faff44" stroke="#ffffffcd" stroke-width="1.5"/><path fill="#102235" stroke="white" stroke-width="1.8" stroke-linejoin="round" d="M0 0L3.6 21.8L9 16.1L14.2 25L18.5 22.5L13 13.4L21 12.1Z"/></svg>'
    document.body.append(cursor)
    const tracks = new WeakMap()
    window.renderCursor = ({ x, y, pressed, elapsed }) => {
      cursor.style.transform =
        'translate(' + (x - 33) + 'px,' + (y - 33) + 'px) scale(' + (pressed ? 0.92 : 1) + ')'
      cursor.querySelector('circle').setAttribute('r', pressed ? '16' : '0')
      for (const a of document.getAnimations()) {
        const max = a.effect.getComputedTiming().endTime
        if (a.playState === 'finished') continue
        if (!tracks.has(a)) a.pause()
        const at = (tracks.get(a) || 0) + elapsed
        if (at >= max) {
          a.finish()
          continue
        }
        a.currentTime = at
        tracks.set(a, at)
      }
    }
  })
  let x = 743,
    y = 424,
    pressed = false,
    frames = 0
  const shot = async (count = 1) => {
    for (let i = 0; i < count; i++) {
      const dt = Math.round(((frames + 1) * 1000) / fps) - Math.round((frames * 1000) / fps)
      await page.clock.runFor(dt)
      await page.evaluate((s) => window.renderCursor(s), { x, y, pressed, elapsed: dt })
      const png = await page.screenshot({ timeout: 9000 })
      if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain')
      frames++
    }
  }
  async function move(tx, ty, steps = 18, curve = 0) {
    const ox = x,
      oy = y
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        e = t * t * t * (10 + t * (-15 + 6 * t))
      x = ox + (tx - ox) * e
      y = oy + (ty - oy) * e + curve * Math.sin(Math.PI * e)
      await page.mouse.move(x, y)
      await shot()
    }
  }
  async function go(locator, n = 18) {
    const r = await locator.boundingBox()
    if (!r) throw Error('Missing visible control ' + String(locator))
    await move(r.x + r.width / 2, r.y + r.height / 2, n, -Math.min(34, Math.abs(r.x - x) * 0.038))
  }
  async function click(locator, hold = 13, steps = 18) {
    await go(locator, steps)
    await shot(3)
    pressed = true
    await page.mouse.down()
    await shot(3)
    pressed = false
    await page.mouse.up()
    await shot(hold)
  }
  const check = async (s) => {
    if (!(await one(s).isVisible())) throw Error('Expected ' + s)
    console.log('Frame', frames, s)
  }
  const esc = async () => {
    await page.keyboard.press('Escape')
    await shot(10)
  }
  if (companions) {
    // Rehearse actual program interactions on the offline sample. Freeze the
    // animator to exactly one clock step per encoded frame, including blinks.
    const pet = (id) => one('[data-pet="' + id + '"] .pet-touch')
    await check('.studio.focus .friend-cat')
    await move(409, 154, 26, -25)
    await click(pet('cat'), 18, 15)
    await check('.pose-happy.friend-cat')
    await click(page.locator('.todo input').nth(1), 35, 20)
    await check('.todo:nth-child(2).complete')
    await click(title('下一个月'), 18, 24)
    await check('.pose-read.friend-panda')
    await click(title('回到本月'), 20, 12)
    await click(one('.type-player .play'), 39, 22)
    await check('.pose-dance.friend-bot')
    await click(one('.type-pomodoro .play'), 43, 18)
    await check('.timer-cluster.running')
    await check('.pose-sleep.friend-cat')
    await check('.pose-sleep.friend-panda')
    await check('.pose-sleep.friend-bot')
    await click(one('.type-pomodoro button[title="重置"]'), 32, 12)
    await check('.pose-wake.friend-panda')
    await go(pet('panda'), 24)
    pressed = true
    await page.mouse.down()
    await shot(4)
    await move(x + 180, y - 24, 31, -22)
    await check('.pose-carry.friend-panda')
    await shot(5)
    pressed = false
    await page.mouse.up()
    await shot(15)
    await page.keyboard.press('Control+z')
    await shot(26)
    await esc()
    await check('.studio .design-tools')
    await go(theme('雨后青山'), 23)
    await shot(24)
    await check('.art-forest .friend-cat')
    await go(theme('像素假日'), 20)
    await shot(26)
    await check('.paint-pixel.friend-panda')
    await click(theme('樱花手信'), 17, 14)
    await check('.art-sakura .friend-bot')
    await click(title('桌面宠物'), 19, 30)
    await check('.pet-room')
    await click(one('.rehearsal .subtle:nth-child(2)'), 24, 25)
    await check('.pet-model .pose-cheer')
    await click(one('.rehearsal .subtle:nth-child(3)'), 46, 12)
    await check('.pet-model .pose-dance')
    await click(one('.app-head .primary'), 15, 26)
    await check('.studio.focus .art-sakura')
    await move(978, 485, 23, 14)
    await shot(43)
  } else {
    await check('.studio.focus')
    await shot(33)
    await click(page.locator('.todo input').nth(1), 17, 19)
    await check('.todo:nth-child(2).complete')
    await click(one('.type-pomodoro .play'), 26, 21)
    await check('.timer-cluster.running')
    await esc()
    await check('.studio .design-tools')
    const block = one('.type-clock')
    await go(block.locator('.wtitle'), 25)
    await shot(5)
    const b = await block.boundingBox(),
      c = await one('.desktop-canvas').boundingBox()
    pressed = true
    await page.mouse.down()
    await shot(3)
    await move(x + c.x + c.width / 2 - b.x - b.width / 2, y, 30, 17)
    await shot(10)
    await check('.guide.along-x i')
    pressed = false
    await page.mouse.up()
    await shot(16)
    await click(page.locator('[title^="撤销"]'), 17, 16)
    await click(page.locator('.type-calendar').getByTitle('收起'), 18, 20)
    await check('.type-calendar.fold')
    await click(page.locator('.type-calendar').getByTitle('展开'), 17, 3)
    await esc()
    await go(theme('星夜漫游'), 20)
    await shot(31)
    await check('.art-night.desktop-canvas')
    await go(theme('雨后青山'), 13)
    await shot(30)
    await check('.art-forest.desktop-canvas')
    await go(theme('像素假日'), 17)
    await shot(32)
    await check('.art-pixel.desktop-canvas')
    await click(theme('深空轨道'), 26, 19)
    await check('.art-orbit.desktop-canvas')
    await click(title('全屏预览'), 22, 21)
    await move(712, 704, 23, 40)
    await shot(41)
    await check('.studio.focus .art-orbit')
  }
  if (errors.length) throw Error(errors.join(' | '))
  console.log('Recorded', frames, 'frames at', fps, 'fps')
} finally {
  encoder.stdin.end()
  await browser.close()
}
const [exit] = await result
if (exit) throw Error('Video encoder stopped with code ' + exit)
