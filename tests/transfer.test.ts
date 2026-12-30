import { describe, it, expect } from 'vitest'
import {
  share,
  hydrate,
  publicPanel,
  importScene,
  cleanTheme,
  parsePlugin,
  activityData,
} from '../src/transfer'
import { defaults, builtins, makeScene, themes } from '../src/themes'
import { panel, sortedEntries, type Item, leftDays, formatBytes } from '../src/model'

const bounds = { x: 0.05, y: 0.08, w: 0.44, h: 0.52 }
const build = () => {
  const scene = makeScene('blank', 'secret scene')
  scene.theme.image = 'secret wallpaper'
  scene.theme.iconPack = { app: 'secret icon' }
  scene.theme.name = 'secret theme'
  scene.icons = 'saved'
  scene.points = [{ id: 'secret file', x: 120, y: 380 }]
  scene.windows = [
    { app: 'secret project', ordinal: 0, monitor: 'secret screen', key: 'private', slot: bounds },
  ]
  scene.layouts.main.panels = [
    panel('files', bounds, 'secret title', {
      source: 'secret binding',
      pins: ['secret pin'],
      rule: 'secret filter',
      category: 'archive',
      also: ['other'],
    }),
    panel('tasks', bounds, 'secret title', { tasks: [{ id: 'uid', label: 'secret task', done: false }] }),
    panel('note', bounds, 'secret title', { text: 'secret content' }),
    panel('extension', bounds, 'secret title', { plugin: { ...builtins[0], caption: 'secret caption' } }),
  ]
  return scene
}
describe('portable scenes', () => {
  it('redacts names, paths, user content, native positions, plugins and binary assets by default', () => {
    const exported = share(build())
    const text = JSON.stringify(exported)
    expect(text).not.toContain('secret')
    expect(text).not.toContain('private')
    const s = importScene(exported, ['new-display'])
    expect(s.layouts['new-display'].panels[0]).toMatchObject({
      also: ['other'],
      category: 'archive',
      source: 'none',
      pins: [],
    })
    expect(s.icons).toBe('off')
    expect(s.windows).toEqual([])
    expect(s.theme.image).toBeUndefined()
  })
  it('includes optional display labels and plugin text without notes, bindings or positions', () => {
    const text = JSON.stringify(share(build(), true))
    expect(text).toContain('secret caption')
    expect(text).toContain('secret title')
    for (const forbidden of [
      'secret task',
      'secret content',
      'secret file',
      'secret binding',
      'secret wallpaper',
      'secret pin',
      'secret filter',
      'secret screen',
    ])
      expect(text).not.toContain(forbidden)
  })
  it('does not honor a supplied local source, running timer, native actions or untrusted CSS', () => {
    const v = share(build())
    const tile = v.layouts[0].panels[0]
    Object.assign(tile, {
      w: 7,
      y: -1,
      x: -Infinity,
      tint: 'url(fake)',
      source: 'desktop',
      pins: ['privileged'],
      end: 1234567,
      activity: [1, 2],
      title: ' hello\nworld ',
      tasks: ['test'],
      also: ['archive', 'not-a-kind'],
    })
    const s = importScene({
      ...v,
      icons: 'top',
      windows: [{}],
      theme: { ...v.theme, image: 'preset', accent: 'blue;opacity:0' },
    })
    expect(s.layouts.main.panels[0]).toMatchObject({
      w: 1,
      x: 0,
      y: 0,
      source: 'none',
      tint: '',
      title: 'hello world',
      also: ['archive'],
      pins: [],
      tasks: [],
      activity: [],
      end: 0,
    })
    expect(s.theme.accent).toBe(themes[0].accent)
    expect(s.theme.image).toBeUndefined()
    expect(s.icons).toBe('off')
  })
  it('rejects unknown panels, oversized layouts and unknown versions', () => {
    for (const invalid of ['constructor', '__proto__', 'unlisted', '', null])
      expect(() => importScene({ ...share(build()), layouts: [{ panels: [{ kind: invalid }] }] })).toThrow()
    expect(() =>
      importScene({ ...share(build()), layouts: [{ panels: Array(49).fill({ kind: 'files' }) }] }),
    ).toThrow()
    expect(() => importScene({ ...share(build()), version: 2 })).toThrow()
  })
  it('preserves local values and rejects unusable backups', () => {
    const state = defaults()
    state.scenes[0] = build()
    state.scenes[0].theme.image = '12345678-9abc-4def-8312-abcd12345678'
    const after = hydrate(state)
    expect(after.active).toEqual(after.scenes[0].id)
    expect(after.scenes[0].theme.image).toBe(state.scenes[0].theme.image)
    expect(after.scenes[0].layouts.main.panels[2].text).toBe('secret content')
    expect(() => hydrate({ scenes: [], version: 1 })).toThrow()
    expect(() =>
      hydrate({ ...state, scenes: [{ ...state.scenes[0], layouts: { main: { panels: [null] } } }] }),
    ).toThrow()
  })
  it('generates independent local IDs and clamps theme parameters', () => {
    const scene = build()
    const t = cleanTheme({ ...scene.theme, alpha: -42, radius: 100 })
    expect(t.radius).toBe(54)
    expect(t.alpha).toBe(28)
    expect(importScene(share(scene)).id).not.toBe(importScene(share(scene)).id)
    expect(publicPanel(scene.layouts.main.panels[0])).not.toHaveProperty('rule')
  })
})
describe('declarative widgets', () => {
  it('rejects script attributes and unknown tokens', () => {
    expect(() => parsePlugin({ ...builtins[0], script: 'bad' })).toThrow()
    expect(() => parsePlugin({ ...builtins[0], headline: '{{unknown}}' })).toThrow()
    expect(() => parsePlugin({ ...builtins[0], version: 2 })).toThrow()
    for (const entry of builtins) expect(parsePlugin(entry).headline).toEqual(entry.headline)
  })
  it('reads sparse daily records including GitHub GraphQL and leap days', () => {
    const data = activityData({
      data: {
        user: {
          contributionsCollection: {
            contributionCalendar: {
              weeks: [
                {
                  contributionDays: [
                    { date: '2024-02-28', contributionCount: 3 },
                    { date: '2024-03-01', contributionCount: 5 },
                  ],
                },
              ],
            },
          },
        },
      },
    })
    expect(data.activity.slice(-3)).toEqual([3, 0, 5])
    expect(data.activityEnd).toBe('2024-03-01')
    expect(data.activity).toHaveLength(371)
    expect(() => activityData([2, 3])).toThrow()
  })
})
describe('folder views', () => {
  const data: Item[] = [
    { id: '1', name: '周报10.PDF', kind: 'document', ext: 'pdf', size: 15, modified: 1 },
    { id: '2', name: '周报2.pdf', kind: 'document', ext: 'pdf', size: 70, modified: 2 },
    { id: '3', name: 'index.ts', kind: 'code', ext: 'ts', size: 3, modified: 4 },
    { id: '4', name: '录音.wav', kind: 'audio', ext: 'wav', size: 90, modified: 3 },
  ]
  const group = panel('files', bounds, 'demo', { category: 'document', also: ['code'], rule: '.PDF，index' })
  it('combines file types, names, extension, case-insensitive search and natural sorting', () => {
    expect(sortedEntries(data, group, '周报').map((i) => i.id)).toEqual(['2', '1'])
    expect(sortedEntries(data, { ...group, sort: 'modified' }).map((i) => i.id)).toEqual(['3', '2', '1'])
    expect(sortedEntries(data, { ...group, sort: 'size', reverse: true }).map((i) => i.id)).toEqual([
      '3',
      '1',
      '2',
    ])
    expect(data[0].id).toBe('1')
  })
  it('formats duration and size across date boundaries', () => {
    expect(leftDays('2028-03-01', new Date(2028, 1, 28, 22, 10))).toBe(2)
    expect(formatBytes(2048, true)).toBe('2.0 KB/s')
  })
})
