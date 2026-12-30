import { describe, expect, it } from 'vitest'
import { alignmentGuides, visibleSegments, editDock } from '../src/motion'
import { pixels, overlap } from '../src/geometry'
import { chooseFinish, defaults, finishFor, makeScene, templates, themeCSS, themes } from '../src/themes'
import { cleanTheme, hydrate, importScene, share } from '../src/transfer'
import { virtualDisplay } from '../src/model'

describe('theme materials and migration', () => {
  it('distinguishes all eleven drawings and defines usable foreground tokens', () => {
    expect(new Set(themes.map((t) => t.art)).size).toBe(11)
    for (const theme of themes) {
      const style = themeCSS(theme)
      expect(style['--blur']).toBe(theme.blur + 'px')
      expect(style['--face']).toBeTruthy()
      expect(style['--tone-ink']).toMatch(/^#[a-f0-9]{6}$/)
      expect(finishFor(theme)).toMatch(/^(matte|crystal|frost)$/)
    }
  })
  it('changes material without changing the palette and restores the base', () => {
    const scene = makeScene('prism'),
      t = scene.theme
    const original = { ...t }
    Object.assign(t, chooseFinish(t, 'matte'))
    expect(t).toMatchObject({ alpha: 96, blur: 0, shadow: 9, panel: original.panel })
    Object.assign(t, chooseFinish(t, 'frost'))
    expect(t).toMatchObject({ blur: 32, alpha: 67 })
    Object.assign(t, chooseFinish(t, 'auto'))
    expect(t).toEqual(original)
    expect(finishFor(t)).toBe('crystal')
  })
  it('preserves explicitly exported material and leaves references and private wallpaper behind', () => {
    const scene = makeScene('observatory')
    Object.assign(scene.theme, chooseFinish(scene.theme, 'crystal'), { image: scene.id })
    const copy = importScene(share(scene))
    expect(copy.theme.image).toBeUndefined()
    expect(copy.theme).toMatchObject({ finish: 'crystal', blur: 24, art: 'orbit' })
    expect(copy.layouts.main.panels).toHaveLength(5)
    expect(cleanTheme({ finish: 'metal', alpha: 2, blur: 200 })).toMatchObject({
      finish: 'auto',
      blur: 48,
      alpha: 28,
    })
  })
  it('migrates v1 built-in skies and saved presets while preserving custom and photo themes', () => {
    const state = defaults()
    const legacy = { id: 'night', art: 'lake', sky: '#0d1539', alpha: 73 }
    Object.assign(state.scenes[0].theme, legacy, { finish: undefined })
    const copy = hydrate({ ...state, presets: [legacy, null, { ...legacy, id: 'jade', sky: '#65a6ad' }] })
    expect(copy.scenes[0].theme).toMatchObject({ finish: 'auto', alpha: 73, id: 'night', art: 'night' })
    expect(copy.presets.map((p) => p.art)).toEqual(['night', 'forest'])
    expect(cleanTheme({ ...legacy, image: state.active }, true)).toMatchObject({
      art: 'lake',
      image: state.active,
    })
    expect(cleanTheme({ ...legacy, sky: '#164899' }, true).art).toBe('lake')
    expect(hydrate({ ...state, presets: undefined }).presets).toEqual([])
  })
  it('provides thirteen independent layouts with non-overlapping new widgets at desktop and VM sizes', () => {
    expect(new Set(templates.map((t) => t.id)).size).toBe(14)
    for (const id of ['prism', 'arcade', 'observatory', 'friends', 'terraces']) {
      const s = makeScene(id)
      expect(s.wallpaper).toBe(true)
      for (const d of [virtualDisplay, { width: 1024, height: 720 }]) {
        const boxes = s.layouts.main.panels.map((p) => pixels(p, d))
        for (const [i, b] of boxes.entries()) {
          expect(b.w).toBeGreaterThanOrEqual(148)
          expect(b.h).toBeGreaterThanOrEqual(94)
          expect(b.x + b.w).toBeLessThanOrEqual(d.width)
          expect(b.y + b.h).toBeLessThanOrEqual(d.height)
          expect(boxes.slice(i + 1).every((next) => overlap(b, next) === 0)).toBe(true)
        }
      }
    }
  })
})
describe('visible guides', () => {
  const area = { width: 1024, height: 720 }
  const active = { x: 336, y: 38, w: 244, h: 185 },
    peer = { x: 696, y: 43, w: 287, h: 180 }
  it('matches the bottom edge on the Windows work area', () => {
    expect(alignmentGuides(active, [peer], area, 'move')).toEqual([
      { axis: 'y', at: 223, begin: 321, end: 998 },
    ])
  })
  it('shows full-length guides for the two canvas midpoints only once', () => {
    expect(alignmentGuides({ x: 390, y: 268, w: 244, h: 184 }, [], area, 'move')).toEqual([
      { axis: 'x', at: 512, begin: 0, end: 720 },
      { axis: 'y', at: 360, begin: 0, end: 1024 },
    ])
  })
  it('restricts guides to the edges moved by the current handle', () => {
    expect(alignmentGuides(active, [peer], area, 'n')).toEqual([])
    expect(alignmentGuides(active, [peer], area, 'e')).toEqual([])
    expect(alignmentGuides(active, [peer], area, 'se')).toHaveLength(1)
    expect(alignmentGuides({ ...active, y: 40 }, [peer], area, 'move')).toEqual([])
  })
})

it('places the editor shortcut away from widgets and uses a compact fallback on a filled screen', () => {
  const d = { width: 1024, height: 720 }
  const b = makeScene('prism').layouts.main.panels.map((p) => pixels(p, d))
  const dock = editDock(b, d)
  expect(dock.x + dock.w / 2).toBe(512)
  expect(b.some((p) => overlap(p, dock) > 0)).toBe(false)
  const small = editDock([{ x: 0, y: 0, w: 1024, h: 720 }], d)
  expect(small.w).toBe(small.h)
})

it('splits vertical and horizontal guides at transparent and overlapping tiles', () => {
  const cols = [
    { x: 364, y: 36, w: 297, h: 187 },
    { x: 372, y: 569, w: 281, h: 115 },
  ]
  const lines = alignmentGuides(cols[0], [cols[1]], { width: 1024, height: 720 }, 'move')
  expect(lines[0].at).toBe(512)
  expect(visibleSegments(lines[0], cols)).toEqual([
    { begin: 0, end: 30 },
    { begin: 229, end: 563 },
    { begin: 690, end: 720 },
  ])
  const g = { axis: 'y' as const, at: 43, begin: 10, end: 995 }
  expect(visibleSegments(g, [...cols, { x: 608, y: 33, w: 194, h: 112 }])).toEqual([
    { begin: 10, end: 358 },
    { begin: 808, end: 995 },
  ])
  expect(visibleSegments({ ...g, at: 36 }, [cols[0]])).toEqual([{ begin: 10, end: 995 }])
})
