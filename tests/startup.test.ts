import { describe, expect, it } from 'vitest'
import { defaults } from '../src/themes'
import { defaultPrefs } from '../src/model'
import { hydrate, importScene, share } from '../src/transfer'

describe('startup preferences', () => {
  it('leaves registration to the operating system and does not publish on first run', () => {
    const prefs = defaultPrefs()
    expect(prefs).toMatchObject({ restore: false, loginQuiet: true, launchScene: '', keep: true })
    expect(Object.keys(prefs)).not.toContain('autostart')
  })
  it('keeps 1.4.0 restore behavior when upgrading', () => {
    const old = defaults()
    const state = hydrate({ ...old, prefs: { restore: true, keep: false } })
    expect(state.prefs).toMatchObject({ restore: true, keep: false, loginQuiet: true, launchScene: '' })
    expect(state.active).toBe(old.active)
  })
  it('saves a specific scene without switching the current workspace', () => {
    const old = defaults()
    const id = old.scenes[1].id
    Object.assign(old.prefs, { restore: true, launchScene: id, loginQuiet: false })
    const state = hydrate(JSON.parse(JSON.stringify(old)))
    expect(state.prefs).toMatchObject({ launchScene: id, loginQuiet: false, restore: true })
    expect(state.active).toBe(old.active)
    state.scenes.splice(1, 1)
    expect(hydrate(state).prefs.launchScene).toBe('')
  })
  it('rejects malformed values and unknown scene IDs', () => {
    const old = defaults()
    Object.assign(old.prefs, { restore: 'true', loginQuiet: 'false', launchScene: 'absent' })
    expect(hydrate(old).prefs).toMatchObject({ restore: false, loginQuiet: true, launchScene: '' })
  })
  it('does not share or import startup preferences with a theme or scene', () => {
    const old = defaults()
    old.prefs.launchScene = old.scenes[1].id
    const pack = share(old.scenes[0], true)
    expect(pack).not.toHaveProperty('prefs')
    const imported = importScene({ ...pack, loginQuiet: false, prefs: { autostart: true } })
    expect(imported).not.toHaveProperty('prefs')
    expect(imported).not.toHaveProperty('loginQuiet')
  })
})
