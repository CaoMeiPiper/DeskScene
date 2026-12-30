import { describe, it, expect } from 'vitest'
import {
  breeds,
  petDefaults,
  cleanPets,
  cleanPerch,
  petName,
  shortName,
  remapPets,
  cues,
  charms,
} from '../src/pets/companions'
import {
  riding,
  seatsFor,
  petRegions,
  homeAt,
  center,
  responder,
  flightStyle,
  type Field,
  type Ledge,
  type Seat,
} from '../src/pets/perches'
import { templates, makeScene, defaults, themes } from '../src/themes'
import { boundBox, pixels, overlap, arrange, type Arrangement } from '../src/geometry'
import { editDock } from '../src/motion'
import { kindNames, type Box, type Panel } from '../src/model'
import { share, hydrate, importScene } from '../src/transfer'

const field = { width: 1024, height: 720 }
const panels = makeScene('friends').layouts.main.panels
const board = (ps: Panel[], d: Field = field): Ledge[] =>
  ps.map((p) => ({
    ...pixels(boundBox(p, 144 / d.width, 94 / d.height), d),
    id: p.id,
    kind: p.kind,
    fold: p.collapsed,
  }))
const tiles = board(panels)
function positioned(seats: Seat[], ledges: Ledge[], d: Field, reserved: Box[], what: string) {
  expect(
    seats.map((s) => s.id),
    what,
  ).toEqual(breeds)
  for (const [i, s] of seats.entries()) {
    expect(s.x >= 0 && s.y >= 0 && s.x + s.w <= d.width && s.y + s.h <= d.height, what).toBe(true)
    expect(
      seats.slice(i + 1).every((k) => !overlap(s, k)),
      what,
    ).toBe(true)
    expect(
      reserved.every((k) => !overlap(s, k)),
      what,
    ).toBe(true)
    if (!s.mini)
      expect(
        ledges.every((k) => !overlap(s, k)),
        what,
      ).toBe(true)
    else {
      const b = ledges.find((b) => b.id === s.tile)!
      expect(s.x >= b.x && s.y >= b.y && s.x + s.w <= b.x + b.w - 55 && s.y + s.h <= b.y + 44, what).toBe(
        true,
      )
    }
  }
}
describe('local companions and portable scene compatibility', () => {
  it('never introduces pets into legacy workspaces or other default templates', () => {
    const state = hydrate(defaults())
    for (const s of state.scenes) expect(s.layouts.main.pets).toBeUndefined()
    for (const t of templates)
      expect(!!makeScene(t.id).layouts.main.pets?.enabled).toBe(['friends', 'terraces'].includes(t.id))
    expect(seatsFor(undefined, tiles, field)).toEqual([])
    expect(seatsFor({ ...petDefaults(), enabled: false }, tiles, field)).toEqual([])
  })
  it('provides a tailored charm for every palette and a reaction for every widget', () => {
    expect(new Set(themes.map((t) => charms[t.art].name)).size).toBe(11)
    expect(Object.keys(cues).sort()).toEqual(Object.keys(kindNames).sort())
  })
  it('normalizes untrusted fields, positions, names, choices and sizes', () => {
    expect(cleanPets(false, [])).toBeUndefined()
    expect(cleanPets({ members: 'not a list' }, [])).toBeUndefined()
    expect(
      cleanPets(
        {
          enabled: true,
          members: ['cat', 'cat', 'bot', null, 'dog'],
          mode: 'fire',
          linked: 0,
          size: 900,
          names: { cat: '  桃\u202e桃\n ' },
          homes: { bot: { x: 1.2, y: -4, tile: 'gone', edge: 'top' }, cat: { x: null, y: 0 } },
        },
        [],
      ),
    ).toEqual({
      ...petDefaults(['cat', 'bot']),
      size: 160,
      names: { cat: '桃桃' },
      homes: { bot: { x: 1, y: 0 } },
    })
    expect(cleanPets({ enabled: true, members: [{}], size: 1 }, [])).toEqual({ ...petDefaults([]), size: 64 })
    expect(cleanPerch({ x: Infinity, y: 0 }, [])).toBeUndefined()
    expect(cleanPerch({ x: 0, y: 0, tile: 'yes', edge: 'over' }, ['yes'])).toEqual({ x: 0, y: 0 })
    expect(shortName('🍊'.repeat(16))).toBe('🍊'.repeat(12))
    expect(petName('panda')).toBe('栗栗')
  })
  it('remembers local names and per-screen choices, only exports anonymous bindings', () => {
    const state = defaults(),
      s = makeScene('friends')
    state.scenes.push(s)
    const settings = s.layouts.main.pets!,
      tile = s.layouts.main.panels[0].id
    settings.homes.cat = { x: 0.22, y: 0.3, tile, edge: 'top' }
    settings.names.cat = 'private-name'
    settings.fixed = true
    settings.mode = 'playful'
    s.layouts['extra-1'] = { off: false, panels: [], pets: petDefaults(['bot']) }
    const loaded = hydrate(state).scenes.at(-1)!
    expect(loaded.layouts.main.pets).toEqual(settings)
    expect(loaded.layouts['extra-1'].pets?.members).toEqual(['bot'])
    for (const shareTitles of [true, false]) {
      const pack = share(s, shareTitles)
      expect(JSON.stringify(pack)).not.toContain('private-name')
      expect(JSON.stringify(pack)).not.toContain(tile)
      expect(pack.layouts[0].pets?.homes.cat?.tile).toBe('slot-0')
      pack.layouts[0].pets!.names.cat = 'untrusted'
      const copy = importScene(pack, ['main', 'other']).layouts
      expect(copy.main.panels[0].id).not.toBe(tile)
      expect(copy.main.pets).toMatchObject({
        mode: 'playful',
        fixed: true,
        homes: { cat: { tile: copy.main.panels[0].id, edge: 'top' } },
      })
      expect(copy.main.pets?.names).toEqual({})
      expect(copy.other.pets?.members).toEqual(['bot'])
    }
    expect(settings.names.cat).toBe('private-name')
  })
  it('rebinds anchors on duplicate and falls back gracefully on deletion', () => {
    const p = petDefaults()
    p.names.cat = '米粒'
    p.homes.cat = { x: 0.2, y: 0.2, tile: 'a', edge: 'top' }
    const clone = remapPets(p, ['a'], ['b'])!
    expect(clone.homes.cat?.tile).toBe('b')
    expect(clone.names.cat).toBe('米粒')
    expect(remapPets(clone, ['b'], [])?.homes.cat).toEqual({ x: 0.2, y: 0.2 })
    expect(p.homes.cat?.tile).toBe('a')
  })
})
describe('pet placement and choreography', () => {
  it('assigns the three favorite perches, exactly on card tops on both platforms', () => {
    for (const d of [field, { width: 1440, height: 900 }, { width: 2560, height: 1440 }]) {
      const ledges = board(panels, d)
      const seats = seatsFor(petDefaults(), ledges, d, [editDock(ledges, d)])
      expect(seats.map((s) => s.tile)).toEqual(ledges.slice(0, 3).map((p) => p.id))
      seats.forEach((s, i) => {
        expect(s.y + s.h).toBe(ledges[i].y)
        expect(Math.abs(center(s).x - center(ledges[i]).x)).toBeLessThanOrEqual(0.5)
        expect(s.h).toBeGreaterThanOrEqual(95)
      })
      expect(ledges.map((b) => responder(seats, b))).toEqual(['cat', 'panda', 'bot', 'cat', 'panda', 'bot'])
    }
  })
  it('keeps all three visible in every preset and auto layout at compact and high DPI sizes', () => {
    const modes: Arrangement[] = ['grid', 'sides', 'column', 'masonry', 'rows', 'cascade']
    for (const d of [
      field,
      { width: 800, height: 570 },
      { width: 1536, height: 864 },
      { width: 2160, height: 1440 },
    ]) {
      for (const key of [...templates.map((t) => t.id), ...modes.map((m) => 'auto-' + m)]) {
        const ps = makeScene(key.startsWith('auto-') ? 'friends' : key).layouts.main.panels
        if (key.startsWith('auto-')) arrange(ps, key.slice(5) as Arrangement, d)
        const blocks = board(ps, d),
          dock = [editDock(blocks, d)]
        for (const size of [64, 112, 160]) {
          const s = seatsFor({ ...petDefaults(), size }, blocks, d, dock)
          positioned(s, blocks, d, dock, key + ' @ ' + d.width + ' / ' + size)
        }
      }
    }
  })
  it('handles an entirely filled screen using only the decoration slots', () => {
    const max = [{ ...tiles[0], x: 0, y: 0, w: field.width, h: field.height }]
    const seats = seatsFor(petDefaults(), max, field)
    positioned(seats, max, field, [], 'max')
    expect(seats.every((s) => s.mini)).toBe(true)
    expect(petRegions(seats)).toEqual([])
  })
  it('snaps to a widget, uses free positions with Alt and follows the anchor when moved', () => {
    const p = petDefaults(['cat']),
      s = seatsFor(p, tiles, field)[0]
    const t = tiles[2],
      at = center(t)
    const exact = homeAt(at, s, tiles, field, true)
    expect(exact.tile).toBeUndefined()
    const snap = homeAt(at, s, tiles, field)
    expect(snap).toMatchObject({ tile: t.id, edge: 'top' })
    p.homes.cat = snap
    const next = seatsFor(p, tiles, field)[0]
    expect(next.tile).toBe(t.id)
    const moved = seatsFor(p, [{ ...t, x: t.x - 70 }], field)[0]
    expect(moved.x).toBe(next.x - 70)
    const free = homeAt({ x: 355, y: 66 }, s, tiles, field, true)
    p.homes.cat = free
    const final = seatsFor(p, tiles, field)[0]
    expect(final.tile).toBeUndefined()
    expect(Math.abs(center(final).x - 355)).toBeLessThan(1)
    expect(p.homes.cat).toEqual(free)
  })
  it('keeps a legitimate home through collapse, background collisions, and restoration', () => {
    const p = petDefaults(),
      s = seatsFor(p, tiles, field)[0]
    p.homes.cat = homeAt(center(s), s, tiles, field)
    const before = JSON.stringify(p)
    const folded = [{ ...tiles[0], fold: true, h: 44 }, ...tiles.slice(1)]
    const alt = seatsFor(p, folded, field, [s])
    positioned(alt, folded, field, [s], 'fold')
    expect(alt[0]).not.toEqual(s)
    expect(seatsFor(p, tiles, field)[0]).toEqual(s)
    expect(JSON.stringify(p)).toBe(before)
  })
  it('bounds transparent regions and never makes a full-screen rectangle for a resting pet', () => {
    const seats = seatsFor(petDefaults(), tiles, field)
    const strips = petRegions(seats)
    expect(strips).toHaveLength(6)
    expect(strips.every((r) => r.w < 160 && r.h < 90)).toBe(true)
    for (const s of seats) {
      expect(strips.some((r) => overlap(r, { ...center(s), w: 1, h: 1 }))).toBe(true)
    }
  })
  it('rides a dragged component even while passing a neighbor and leaves peers still', () => {
    const a = seatsFor(petDefaults(), tiles, field)
    const b = { ...tiles[0], x: tiles[0].x + 316, y: tiles[0].y + 26, w: tiles[0].w + 44 }
    const moved = riding(a, tiles[0].id, tiles[0], b, field)
    expect(moved[0].x).toBe(a[0].x + 338)
    expect(moved[0].y).toBe(a[0].y + 26)
    expect(moved.slice(1)).toEqual(a.slice(1))
  })
  it('arcs to nearby open seats, fades across controls, and skips tiny moves', () => {
    const a = { x: 10, y: 100, w: 50, h: 40 },
      b = { ...a, x: 240 }
    expect(flightStyle(a, a, [])).toBeUndefined()
    const leap = flightStyle(a, b, [])!
    expect(leap.frames.length).toBeGreaterThan(12)
    expect(leap.duration).toBeLessThanOrEqual(520)
    const fade = flightStyle(a, b, [{ x: 126, y: 57, w: 60, h: 110 }])!
    expect(fade.frames.some((f) => f.opacity === 0)).toBe(true)
  })
})
