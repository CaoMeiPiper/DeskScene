import { describe, it, expect } from 'vitest'
import { changedIcons } from '../src/geometry'
import { defaults } from '../src/themes'
import { hydrate } from '../src/transfer'
import { hotkeyText, humanizeChord } from '../src/shortcuts'

describe('desktop icon changes', () => {
  const original = [
    { id: 'one', x: 51, y: 52 },
    { id: 'two', x: -200, y: 33 },
    { id: 'three', x: 0, y: 999 },
  ]
  it('does not send unchanged or missing entries to the OS', () => {
    const { next, before } = changedIcons([...original, { id: 'missing', x: 1, y: 2 }], original)
    expect(next).toEqual([])
    expect(before).toEqual([])
  })
  it('a single drag records a single original, independent of subsequent edits', () => {
    const target = original.map((p) => ({ ...p }))
    target[1].y = 360
    const { next, before } = changedIcons(target, original)
    target[1].y = 0
    expect(next).toEqual([{ id: 'two', x: -200, y: 360 }])
    expect(before).toEqual([original[1]])
    expect(changedIcons(before, next).next).toEqual([original[1]])
  })
  it('ignores duplicate entries and never rewrites neighbours on restore', () => {
    const moved = { ...original[2], x: 800 }
    expect(changedIcons([moved, moved], original)).toEqual({ next: [moved], before: [original[2]] })
    expect(changedIcons([original[2]], [{ ...original[1], x: 923 }, moved]).next).toEqual([original[2]])
  })
})
describe('shortcut profiles', () => {
  it('accepts v1.0.0 workspaces and keeps other user preferences', () => {
    const { prefs, ...ws } = defaults()
    const loaded = hydrate({ ...ws, prefs: { ...prefs, hotkeys: false, shortcutStyle: undefined } })
    expect(loaded.prefs.shortcutStyle).toBe('classic')
    expect(loaded.prefs.hotkeys).toBe(false)
    expect(hydrate({ ...ws, prefs: { ...prefs, shortcutStyle: 'invalid' } }).prefs.shortcutStyle).toBe(
      'classic',
    )
  })
  it('presents all actions of the alternate profile consistently', () => {
    const actions = [...Array.from({ length: 9 }, (_, i) => String(i + 1)), 'D', 'H']
    expect(actions.map((key) => hotkeyText('function', key))).toEqual(
      actions.map((_, i) => 'Ctrl + Shift + F' + (i + 1)),
    )
  })
  it('renders native registration failures in human-readable notation', () => {
    expect(humanizeChord('Ctrl+Alt+KeyH')).toBe(hotkeyText('classic', 'H'))
    expect(humanizeChord('Ctrl+Alt+Digit4', true)).toBe(hotkeyText('classic', '4', true))
    expect(humanizeChord('Ctrl+Shift+F11')).toBe(hotkeyText('function', 'H'))
  })
})
