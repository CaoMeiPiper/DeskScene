// Deterministic offline coverage for custom monitors, visibility and pet movement.
// The first seed runs by default. Pass DESKSCENE_EXTRA=2 for the second set.
// Run: DESKSCENE_EXTRA=2 npm test -- extended.test.ts
import { it, expect, vi } from 'vitest'
import { getEventListeners } from 'node:events'
import { templates, makeScene } from '../src/themes'
import { virtualDisplay, type Display, type WindowInfo, type Placement, type Box } from '../src/model'
import {
  arrange,
  boundBox,
  overlap,
  pixels,
  planWindows,
  captureFrame,
  changedIcons,
  iconGrid,
  type Arrangement,
} from '../src/geometry'
import { visibleClock, visibleTicker, displayTicker } from '../src/ticker'
import { editDock } from '../src/motion'
import { petDefaults } from '../src/pets/companions'
import { seatsFor } from '../src/pets/perches'
import { planTrip } from '../src/pets/trails'
import { choreograph, snapshot } from '../src/pets/choreography'
import { currentSeats } from '../src/pets/outing'

const round = process.env.DESKSCENE_EXTRA === '2' ? 2 : 1
let seed = 866763 + round
function rng(n: number) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return Math.floor((n * seed) / 4294967296)
}
const screens =
  round === 1
    ? [
        [768, 1366],
        [900, 1600],
        [1080, 1920],
        [1365, 767],
        [1535, 823],
        [2560, 1080],
        [3440, 1440],
        [3840, 2160],
      ]
    : [
        [720, 1280],
        [1001, 1503],
        [1440, 2560],
        [1281, 721],
        [1919, 1039],
        [2360, 1080],
        [3841, 1601],
        [5120, 2880],
      ]
function check(v: unknown, type: string, context: unknown) {
  if (!v) throw new Error(type + ' ' + JSON.stringify(context))
}
it('round-trips window positions on offset displays and keeps distinct icon positions in bounds', () => {
  let windows = 0,
    icons = 0
  for (const [width, height] of screens) {
    for (const scale of [1, 1.25, 1.5, 1.75, 2, 2.5]) {
      const d: Display = {
        ...virtualDisplay,
        id: 'side',
        primary: false,
        x: -width - 11,
        y: 21 - height,
        width,
        height,
        scale,
      }
      for (let i = 0; i < 175; i++) {
        const w = 100 + rng(width - 99),
          h = 75 + rng(height - 74)
        const frame = { x: d.x + rng(width - w + 1), y: d.y + rng(height - h + 1), w, h }
        const q: WindowInfo = { id: 'target', title: 'hello', key: 'viewer', app: 'Viewer', frame }
        const slot = captureFrame(q, d)
        check(slot, 'missing capture', { d, frame })
        const p: Placement = {
          app: q.app,
          key: q.key,
          targetId: q.id,
          ordinal: 0,
          monitor: d.id,
          slot: slot!,
          exact: true,
        }
        const out = planWindows([{ ...q, id: 'other' }, q], [p, p], [virtualDisplay, d], false)
        const now = out.moves[0]
        check(out.moves.length === 1 && now.id === q.id && out.missing.length === 1, 'ID mismatch', out)
        check(
          (Object.keys(frame) as (keyof Box)[]).every((k) => now.frame[k] === frame[k]),
          'round trip',
          { frame, now },
        )
        check(!planWindows([q], [p], [virtualDisplay], false).moves.length, 'disconnected', frame)
        windows++
      }
      for (const dir of ['left', 'right', 'top'] as const)
        for (const stride of [72, 96, 128]) {
          const points = iconGrid(10000, d, dir, stride)
          const unique = new Set(points.map(({ x, y }) => x + '/' + y))
          check(unique.size === points.length && points.length, 'duplicates', d)
          for (const p of points)
            check(p.x >= d.x && p.y >= d.y && p.x < d.x + width && p.y < d.y + height, 'outside', { d, p })
          const before = points.map((p, i) => ({ id: String(i), name: String(i), ...p }))
          const after = before.map((p, i) => (i % 2 ? { ...p, y: p.y - 1 } : p))
          const edits = changedIcons([...after, ...after], before)
          check(
            edits.next.length === Math.floor(points.length / 2) && edits.before.length === edits.next.length,
            'duplicate writes',
            d,
          )
          icons += points.length
        }
    }
  }
  console.log(
    'EXTRA offset-displays',
    JSON.stringify({ round, windows, icons, geometries: screens.length, scales: 6 }),
  )
}, 30000)
it('handles 1000 monitor, panel and clock subscription cycles without accumulating timers', () => {
  vi.useFakeTimers()
  try {
    const tab = Object.assign(new EventTarget(), { hidden: true })
    vi.stubGlobal('document', tab)
    vi.stubGlobal('window', { setTimeout, clearTimeout, setInterval, clearInterval })
    function visible(yes: boolean) {
      tab.hidden = !yes
      tab.dispatchEvent(new Event('visibilitychange'))
    }
    let calls = 0
    const count = () => {
      calls++
    }
    const clock = visibleClock(count),
      items = visibleTicker(2000, count)
    for (let i = 0; i < 1000; i++) {
      const watcher = displayTicker(count)
      const unsub = Array.from({ length: 1 + rng(15) }, () => [clock(!!rng(2)), items()])
      check(vi.getTimerCount() === 0, 'new hidden timers', i)
      visible(true)
      check(vi.getTimerCount() === 3, 'active timer sharing', i)
      vi.advanceTimersByTime(2100 + rng(6000))
      watcher.setLive(true)
      visible(false)
      check(vi.getTimerCount() === 1, 'hidden with desktop', i)
      watcher.setLive(false)
      const at = calls
      vi.advanceTimersByTime(24 * 3600000)
      check(calls === at && vi.getTimerCount() === 0, 'hidden polling', i)
      for (const pair of unsub.reverse()) {
        for (const stop of pair) {
          stop()
          stop()
        }
      }
      watcher.stop()
      check(
        vi.getTimerCount() === 0 &&
          getEventListeners(tab, 'visibilitychange').length === 0 &&
          getEventListeners(tab, 'resume').length === 0,
        'remaining timer or observer',
        i,
      )
    }
    console.log(
      'EXTRA timers',
      JSON.stringify({
        round,
        cycles: 1000,
        pending: vi.getTimerCount(),
        listeners:
          getEventListeners(tab, 'visibilitychange').length + getEventListeners(tab, 'resume').length,
      }),
    )
  } finally {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
}, 30000)
it('checks pet bodies in portrait, odd pixel, wide and high resolution scenes', () => {
  const modes: (Arrangement | undefined)[] = [
    undefined,
    'grid',
    'sides',
    'rows',
    'column',
    'masonry',
    'cascade',
  ]
  let tried = 0,
    routed = 0,
    frames = 0,
    greetings = 0
  const ids = new Set<string>()
  for (const [width, height] of screens) {
    const field = { width, height }
    for (const { id } of templates)
      for (const mode of modes) {
        const layout = makeScene(id).layouts.main
        if (mode) arrange(layout.panels, mode, field)
        const tiles = layout.panels.map((p) => ({
          ...pixels(boundBox(p, 144 / width, 94 / height), field),
          id: p.id,
          kind: p.kind,
          fold: p.collapsed,
        }))
        const reserved = [editDock(tiles, field)]
        const config = { ...petDefaults(), size: [64, 80, 96, 112, 128, 144, 160][rng(7)] }
        const seats = seatsFor(config, tiles, field, reserved),
          world = { tiles, seats, reserved, field }
        for (let turn = 0; turn < 3; turn++) {
          tried++
          const route = planTrip(world, turn, true)
          if (!route) continue
          routed++
          ids.add(route.actor.id)
          if (route.greeting) greetings++
          const track = choreograph(route)
          for (let ms = 0; ms < track.ms; ms += round === 1 ? 61 : 53) {
            frames++
            const frame = snapshot(track, ms),
              actors = currentSeats(seats, frame)
            for (const [j, b] of actors.entries()) {
              if (b.mini || !frame.poses[b.id]) continue
              const inside =
                b.x >= 1.999 && b.y >= 1.999 && b.x + b.w <= width - 1.999 && b.y + b.h <= height - 1.999
              const other = [...tiles, ...reserved, ...actors.slice(j + 1)].find(
                (target) => overlap(target, b) > 0.001,
              )
              if (!inside || other)
                throw new Error(
                  'crossing ' +
                    JSON.stringify({
                      id,
                      mode,
                      turn,
                      size: config.size,
                      width,
                      height,
                      ms,
                      b,
                      other,
                      actor: route.actor.id,
                      stage: frame.kind,
                    }),
                )
            }
          }
          const returned = currentSeats(seats, snapshot(track, track.ms))
          check(JSON.stringify(returned) === JSON.stringify(seats), 'final position', { id, mode, turn })
        }
      }
  }
  expect(ids.size).toBe(3)
  expect(greetings).toBeGreaterThan(0)
  expect(tried).toBe(screens.length * templates.length * modes.length * 3)
  console.log(
    'EXTRA journeys',
    JSON.stringify({ round, tried, routed, skipped: tried - routed, frames, greetings, actors: ids.size }),
  )
}, 120000)
