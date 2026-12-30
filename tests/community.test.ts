import { test, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { importScene, parsePlugin, cleanTheme, activityData, share } from '../src/transfer'
import { assignPendingDisplays, kindNames, panel, virtualDisplay } from '../src/model'
import { defaults, makeScene } from '../src/themes'
import { linkPlan, applyLink } from '../src/references'

function examples(dir: string) {
  return readdirSync('community/' + dir)
    .filter((p) => p.endsWith('.json'))
    .map((path) => ({ path, file: JSON.parse(readFileSync('community/' + dir + '/' + path, 'utf8')) }))
}
test.each(examples('scenes'))('community scene $path imports offline', ({ file }) => {
  const scene = importScene(file, ['main', 'west'])
  expect(scene.icons).toBe('off')
  expect(scene.windows).toHaveLength(0)
  expect(share(scene, true).layouts.length).toBe(file.layouts.length)
  for (const layout of Object.values(scene.layouts)) {
    expect(layout.panels.length).toBeGreaterThan(0)
    for (const p of layout.panels) {
      expect(['none', 'pins']).toContain(p.source)
      expect(p.pins).toHaveLength(0)
    }
  }
})
test.each(examples('extensions'))('community extension $path is valid', ({ file }) => {
  expect(parsePlugin(file).title).toBe(file.title)
})
test.each(examples('themes'))('community theme $path loads', ({ file }) => {
  expect(cleanTheme(file.theme).name).toBe(file.theme.name)
})
test('sample GitHub activity decodes offline', () => {
  expect(activityData(examples('examples')[0].file).activity.length).toBe(371)
})
test('the standalone Agent Skill template round-trips without folder or placement bindings', () => {
  const raw = JSON.parse(readFileSync('skills/deskscene/assets/night-shift.json', 'utf8'))
  const original = importScene(raw)
  const copy = importScene(share(original, true))
  expect(copy.id).not.toBe(original.id)
  for (const scene of [original, copy]) {
    expect(scene).toMatchObject({
      name: '夜航专注',
      theme: { art: 'night', finish: 'frost' },
      icons: 'off',
      windows: [],
    })
    const { panels, pets } = scene.layouts.main
    expect(panels.map((p) => p.kind)).toEqual(['tasks', 'clock', 'pomodoro'])
    expect(panels[2]).toMatchObject({ minutes: 40, seconds: 2400 })
    expect(panels.every((p) => p.source === 'none' && !p.pins.length && !p.tasks.length && !p.text)).toBe(
      true,
    )
    expect(pets).toMatchObject({
      enabled: true,
      linked: true,
      roam: true,
      social: true,
      members: ['cat', 'panda', 'bot'],
    })
    pets!.members.forEach((id, i) => expect(pets!.homes[id]?.tile).toBe(panels[i].id))
  }
})
test('dragging between desktop layers preserves concurrent additions and never duplicates', () => {
  const b = { x: 0, y: 0, w: 0.25, h: 0.25 }
  const from = panel('files', b, 'A', { pins: ['A', 'B'] })
  const to = panel('files', b, 'B', { pins: ['C', 'D'] })
  const move = linkPlan(from, to, 'A', to.pins, 'C', true, false)
  to.pins.push('newer')
  expect(applyLink([from, to], move)).toBe(true)
  expect(to.pins).toEqual(['C', 'A', 'D', 'newer'])
  expect(from.pins).toEqual(['B'])
  expect(to.sort).toBe('manual')
  const copy = linkPlan(from, to, 'B', to.pins, 'C', false, true)
  applyLink([from, to], copy)
  applyLink([from, to], copy)
  expect(to.pins).toEqual(['B', 'C', 'A', 'D', 'newer'])
  expect(from.pins).toEqual(['B'])
  expect(() => linkPlan(from, { ...to, source: 'desktop' }, 'A', [], '', false, false)).toThrow()
})

test('a portable second screen binds once and retains its layout after disconnection', () => {
  const state = defaults()
  const raw = examples('scenes').find((e) => e.path === 'dual-orbit.json')!.file
  const s = importScene(raw)
  state.scenes.push(s)
  const pending = s.layouts['extra-1']
  expect(pending.panels).toHaveLength(4)
  const second = { ...virtualDisplay, id: 'second', primary: false }
  assignPendingDisplays(state, [virtualDisplay, second])
  expect(s.layouts.second).toBe(pending)
  expect(s.layouts['extra-1']).toBeUndefined()
  assignPendingDisplays(state, [virtualDisplay, { ...second, id: 'another' }])
  expect(s.layouts.second).toBe(pending)
  expect(s.layouts.another).toBeUndefined()
})

test('the two companion desktops cover every widget, keep perches on import, and carry no local effects', () => {
  const sample = examples('showcases').find((x) => x.path === 'blossom.json')!
  const journal = importScene(sample.file, ['main'])
  const desktop = journal.layouts.main
  expect(journal.icons).toBe('off')
  expect(journal.windows).toEqual([])
  expect(journal.wallpaper).toBe(true)
  expect(journal.theme.art).toBe('sakura')
  expect(desktop.pets?.members).toEqual(['cat', 'panda', 'bot'])
  expect(desktop.pets?.linked).toBe(true)
  const copy = importScene(share(journal, true), ['second']).layouts.second
  for (const [i, id] of (['cat', 'panda', 'bot'] as const).entries()) {
    expect(desktop.pets?.homes[id]?.tile).toBe(desktop.panels[i].id)
    expect(copy.pets?.homes[id]?.tile).toBe(copy.panels[i].id)
    expect(copy.panels[i].id).not.toBe(desktop.panels[i].id)
  }
  expect(desktop.panels.every((p) => !p.pins.length && !p.text && !p.activity.length)).toBe(true)
  const all = [...makeScene('friends').layouts.main.panels, ...desktop.panels].map((p) => p.kind)
  expect(all.sort()).toEqual(Object.keys(kindNames).sort())
})
