// Capture only the offline preview in a fresh, network-disabled test context.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { access } from 'node:fs/promises'

const file = resolve(process.argv[2] || 'dist/DeskScene-Pets.html')
const movie = resolve(process.argv[3] || 'DeskScene-walks.mp4')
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
  await page.waitForSelector('.outing-button')
  await page.addStyleTag({
    content:
      '.exit-full,.outing-button,.notice{visibility:hidden!important}.screen-space{transform-origin:0 0!important;transition:none!important;}',
  })
  // Only hide preview chrome and move the camera. Every body position, joint,
  // eye movement and reaction comes from the normal, offline application.
  await page.evaluate(() => {
    const tracks = new WeakMap()
    window.lens = ({ dt, scale, x, y }) => {
      const view = document.querySelector('.screen-space')
      view.style.transform = 'translate3d(' + -x * scale + 'px,' + -y * scale + 'px,0) scale(' + scale + ')'
      for (const a of document.getAnimations()) {
        if (a.playState === 'finished' || !a.effect) continue
        const max = a.effect.getComputedTiming().endTime
        if (!tracks.has(a)) a.pause()
        const at = (tracks.get(a) || 0) + dt
        if (at >= max) {
          a.finish()
          continue
        }
        a.currentTime = at
        tracks.set(a, at)
      }
    }
  })
  const stage = () =>
    page
      .locator('.companions')
      .evaluate((el) => [el.dataset.trip, el.dataset.guest, el.dataset.game, el.dataset.returning])
  const start = () =>
    page.locator('.outing-button').evaluate((el) => {
      if (el.disabled) throw Error('previous trip still in progress')
      el.click()
    })
  const skip = async () => {
    await start()
    for (let i = 0; i < 90; i++) {
      await page.clock.runFor(285)
      if (!(await stage())[0]) return
    }
    throw Error('Unfinished rehearsal')
  }
  let number = 0
  const ease = (t) => {
    t = Math.max(0, Math.min(1, t))
    return t * t * t * (10 + t * (6 * t - 15))
  }
  async function expose(lens) {
    const dt = Math.round(((number + 1) * 1000) / fps) - Math.round((number * 1000) / fps)
    await page.clock.runFor(dt)
    await page.evaluate((data) => window.lens(data), { ...lens, dt })
    const png = await page.screenshot({ timeout: 15000 })
    if (!encoder.stdin.write(png)) await once(encoder.stdin, 'drain')
    number++
  }
  const neutral = { scale: 1, x: 0, y: 0 }
  const visit = async (guest, game, mag, tx, ty = 0) => {
    await page.clock.runFor(3430)
    for (let n = 0; n < 14; n++) await expose(neutral)
    await start()
    const [first, id, mark] = await stage()
    if (first !== 'notice' || id !== guest || mark !== game)
      throw Error(JSON.stringify({ guest, first, id, mark }))
    const startFrame = number
    let relative = -1,
      end = 0
    let last = ''
    while (number - startFrame <= fps * 25) {
      const [kind, , , back] = await stage()
      if (kind !== last) {
        console.log(number, guest, game, kind || 'home', back)
        last = kind
      }
      if (!kind && !end) end = number
      if (back === 'true' && relative < 0) relative = number
      const t = (number - startFrame) / fps
      const rise = ease((t - 0.14) / 2.22)
      const backStart = guest === 'panda' ? 4.45 : 1.89
      const fall = relative < 0 ? 0 : ease(((number - relative) / fps - backStart) / 2.63)
      const u = rise * (1 - fall)
      const z = 1 + u * (mag - 1)
      const a = ((mag - 1) * u * mag) / (z * (mag - 1))
      await expose({ scale: z, x: tx * a, y: ty * a * ease((t - 2.3) / 4.4) })
      if (end && number - end > 16) return
    }
    throw Error('Visit failed to finish')
  }
  const scene = async (label, theme) => {
    await page.keyboard.press('Escape')
    await page.locator('.scene-link').filter({ hasText: label }).click()
    if (theme) {
      await page.getByTitle('外观主题', { exact: true }).first().click()
      await page.locator('.pick-theme').filter({ hasText: theme }).click()
    }
    await page.getByRole('button', { name: '全屏预览', exact: true }).first().click()
    await page.locator('.companions').waitFor()
    await page.clock.runFor(240)
  }
  await visit('cat', 'nuzzle', 1.98, 136)
  await scene('林间踏石')
  await skip()
  await visit('panda', 'five', 1.72, 590, 42)
  await scene('伙伴时光', '星夜漫游')
  await skip()
  await skip()
  await visit('bot', 'spark', 1.92, 551)
  if (errors.length) throw Error(errors.join('\n'))
  console.log(number + ' offline frames at ' + fps + ' fps')
} finally {
  encoder.stdin.end()
  await browser.close()
  const [status] = await result
  if (status) throw Error('Encoder exited ' + status)
}
