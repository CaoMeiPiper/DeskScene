import { describe, it, expect } from 'vitest'
import { panel, virtualDisplay, clone, type Box, type WindowInfo, type Placement } from '../src/model'
import {
  arrange,
  boundBox,
  iconGrid,
  captureFrame,
  planWindows,
  pixels,
  drag,
  overlap,
  placements,
  freeBox,
  type Handle,
} from '../src/geometry'
import { layouts } from '../src/icons'
import { templates } from '../src/themes'
import { groups, organizedScene } from '../src/organizer'
import { themes } from '../src/themes'

const main = virtualDisplay
const side = { ...main, id: 'west', x: -2560, y: -200, width: 2560, height: 1440, primary: false, scale: 1.5 }
const small = { width: 800, height: 560 }
const box: Box = { x: 0.1, y: 0.07, w: 0.2, h: 0.3 }
const handles: Handle[] = ['move', 'n', 's', 'e', 'w', 'nw', 'ne', 'se', 'sw']
function inside(b: Box) {
  return b.x >= 0 && b.y >= 0 && b.w > 0 && b.h > 0 && b.x + b.w <= 1.000001 && b.y + b.h <= 1.000001
}
function random(seed: number) {
  return () => {
    seed = (Math.imul(1103515245, seed) + 12345) >>> 0
    return seed / 0x100000000
  }
}
describe('board geometry', () => {
  it.each(handles)('%s stays reachable through snapping and screen changes', (handle) => {
    const r = random(12)
    for (const monitor of [main, side, small, { width: 375, height: 840 }]) {
      for (let sample = 0; sample < 180; sample++) {
        const b = boundBox({ x: r(), y: r(), w: r(), h: r() })
        const result = drag(b, (r() - 0.5) * 3800, (r() - 0.5) * 3200, handle, monitor, sample % 2 ? 16 : 0, [
          box,
        ])
        if (!inside(result) || result.w * monitor.width < 147.99 || result.h * monitor.height < 93.99)
          throw Error(JSON.stringify({ handle, monitor, b, result }))
      }
    }
  })
  it('snaps edges and permits a single pixel nudge', () => {
    const b = { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
      area = { width: 1000, height: 1000 }
    expect(drag(b, 197, 0, 'move', area, 16, []).x).toBe(0.3)
    expect(drag(b, 2, 1, 'move', area, 0, [])).toEqual({ ...b, x: 0.102, y: 0.101 })
  })
  it.each(layouts.map((l) => l[0]))('keeps locked content and fits %s', (mode) => {
    const panels = Array.from({ length: 9 }, (_, n) => panel('files', box, 'Sample', { locked: n === 3 }))
    const locked = clone(panels[3])
    arrange(panels, mode, main)
    expect(panels[3]).toEqual(locked)
    expect(panels.every(inside)).toBe(true)
  })
  it('prefers unused space on an empty or partially occupied board', () => {
    const a = freeBox([])
    const b = freeBox([panel('files', a)], true)
    expect(overlap(a, b)).toBe(0)
  })
  it('all presets fit without overlap', () => {
    for (const t of templates) {
      const list = t.panels()
      for (const [n, tile] of list.entries()) {
        expect(inside(tile), t.name).toBe(true)
        expect(
          list.slice(n + 1).every((v) => overlap(v, tile) < 0.00001),
          t.name,
        ).toBe(true)
      }
    }
  })
  it('covers each file type once for portrait and wide monitors', () => {
    const kinds = groups.flatMap((g) => g.types)
    expect(new Set(kinds).size).toBe(9)
    expect(kinds).toHaveLength(9)
    for (const portrait of [true, false]) {
      const s = organizedScene({
        title: '整理',
        source: 'desktop',
        theme: themes[0],
        monitor: 'west',
        portrait,
        wallpaper: true,
        sort: 'name',
      })
      expect(s.layouts.west.panels.every(inside)).toBe(true)
      expect(s.layouts.west.panels.every((t) => t.source === 'desktop')).toBe(true)
      expect(new Set(s.layouts.west.panels.map((t) => t.x)).size).toBe(portrait ? 2 : 3)
    }
  })
})
describe('physical desktop positions', () => {
  it.each(['left', 'right', 'top'] as const)('fills %s without duplicates or overflow', (dir) => {
    const list = iconGrid(8000, side, dir, 104)
    expect(new Set(list.map((p) => p.x + ',' + p.y)).size).toBe(list.length)
    expect(list.length).toBeGreaterThan(24)
    expect(list.every((p) => p.x >= side.x && p.y >= side.y && p.x < 0 && p.y < side.height + side.y)).toBe(
      true,
    )
  })
  it('rounds shared boundaries exactly even on odd screen sizes', () => {
    const result = placements['垂直三列'].map((b) => pixels(b, { width: 1365, height: 768 }))
    expect(result.reduce((n, b) => n + b.w, 0)).toBe(1365)
    expect(result[0].x + result[0].w).toBe(result[1].x)
  })
  const wins: WindowInfo[] = ['one', 'two'].map((id, i) => ({
    id,
    title: 'visible ' + id,
    app: 'Notes',
    key: 'notes-bin',
    frame: { x: -2050 + i * 100, y: -100, w: 1100, h: 888 },
  }))
  const slot: Placement = {
    app: 'Notes',
    key: 'notes-bin',
    targetId: 'one',
    ordinal: 1,
    slot: box,
    monitor: 'west',
  }
  it('uses stable identifiers before scan order, with strict direct operations', () => {
    const { moves } = planWindows(wins, [slot], [main, side])
    expect(moves[0].id).toBe('one')
    expect(moves[0].frame.x).toBe(-2299)
    const stale = { ...slot, targetId: 'lost' }
    expect(planWindows(wins, [stale], [side], false).moves).toHaveLength(0)
    expect(planWindows(wins, [stale], [side]).moves[0].id).toBe('two')
  })
  it('avoids duplicate placements and ignores a disconnected monitor', () => {
    expect(planWindows(wins, [slot, slot], [side]).moves).toHaveLength(1)
    expect(planWindows(wins, [slot], [main]).missing).toEqual(['Notes'])
  })
  it('round-trips an existing layout including negative screen coordinates', () => {
    const saved = captureFrame(wins[0], side)!
    expect(captureFrame(wins[0], main)).toBeNull()
    const { moves } = planWindows(wins, [{ ...slot, exact: true, slot: saved }], [main, side])
    expect(moves[0].frame).toEqual(wins[0].frame)
  })
  it('keeps small scanned windows pixel-exact on wide and portrait 5K displays', () => {
    for (const [width, height] of [
      [5120, 2880],
      [2880, 5120],
      [7680, 4320],
    ]) {
      const monitor = { ...side, x: -width - 11, y: 21 - height, width, height }
      for (const [w, h] of [
        [100, 75],
        [123, 745],
        [244, 81],
      ]) {
        for (const [x, y] of [
          [0, 0],
          [766, 105],
          [width - w, height - h],
        ]) {
          const frame = { x: monitor.x + x, y: monitor.y + y, w, h }
          const win = { ...wins[0], frame }
          const saved = captureFrame(win, monitor)!
          expect(
            planWindows([win], [{ ...slot, exact: true, slot: saved }], [monitor]).moves[0].frame,
          ).toEqual(frame)
        }
      }
    }
  })
  it.each([true, false])(
    'retains a usable small window at the far edge after downsizing, exact=%s',
    (exact) => {
      const huge = { ...side, width: 5120, height: 2880 }
      const tiny = { ...side, width: 1024, height: 720 }
      const win = { ...wins[0], frame: { x: huge.x + 5020, y: huge.y + 2805, w: 100, h: 75 } }
      const saved = captureFrame(win, huge)!
      const gap = exact ? 0 : 5
      const result = planWindows([win], [{ ...slot, exact, slot: saved }], [tiny]).moves[0].frame
      expect(result).toEqual({
        x: tiny.x + tiny.width - 100 - gap,
        y: tiny.y + tiny.height - 75 - gap,
        w: 100,
        h: 75,
      })
    },
  )
})
