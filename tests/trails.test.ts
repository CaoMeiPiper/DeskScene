import { describe, it, expect } from 'vitest'
import { templates, makeScene } from '../src/themes'
import { boundBox, pixels, arrange, overlap, type Arrangement } from '../src/geometry'
import { cleanPets, petDefaults, breeds } from '../src/pets/companions'
import { editDock } from '../src/motion'
import { importScene, share } from '../src/transfer'
import { seatsFor, type Seat, type Field } from '../src/pets/perches'
import {
  along,
  clearLeg,
  atSpot,
  feet,
  planTrip,
  reverseLeg,
  type Trip,
  type TrailWorld,
} from '../src/pets/trails'
import { choreograph, snapshot, stepTime } from '../src/pets/choreography'
import { movingRegions, currentSeats } from '../src/pets/outing'
import { pawCycle, rigFor } from '../src/pets/gait'

const displays = [
  [800, 570],
  [1024, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
] as const
function world(
  name = 'friends',
  field: Field = { width: 1024, height: 720 },
  arrangement?: Arrangement,
  size?: number,
): TrailWorld {
  const layout = makeScene(name).layouts.main
  if (arrangement) arrange(layout.panels, arrangement, field)
  const tiles = layout.panels.map((p) => ({
    ...pixels(boundBox(p, 144 / field.width, 94 / field.height), field),
    id: p.id,
    kind: p.kind,
    fold: p.collapsed,
  }))
  const reserved = [editDock(tiles, field)]
  const config = layout.pets || petDefaults()
  if (size) config.size = size
  const seats = seatsFor(config, tiles, field, reserved)
  return { tiles, seats, reserved, field }
}
function checkTrip(w: TrailWorld, trip: Trip, label: string) {
  const r = choreograph(trip)
  // Sample the composed timeline independently of the collision planner.
  // This includes the host's courtesy steps and the entire return journey.
  for (let ms = 0; ms <= r.ms; ms += 83) {
    const f = snapshot(r, ms)
    const bodies = currentSeats(w.seats, f)
    for (const [i, q] of bodies.entries()) {
      if (q.mini || !f.poses[q.id]) continue
      if (
        q.x < 1.999 ||
        q.y < 1.999 ||
        q.x + q.w > w.field.width - 1.999 ||
        q.y + q.h > w.field.height - 1.999 ||
        [...w.tiles, ...w.reserved, ...bodies.slice(i + 1)].some((b) => overlap(b, q) > 0.001)
      ) {
        throw Error(JSON.stringify({ label, ms, kind: f.kind, q, bodies, tiles: w.tiles }))
      }
    }
  }
  expect(currentSeats(w.seats, snapshot(r, r.ms))).toEqual(w.seats)
}
describe('journeys across widgets', () => {
  it('migrates previous pet preferences, preserves opt-outs and keeps the route out of exports', () => {
    const pets = cleanPets({ enabled: true, members: ['cat'] }, [])!
    expect([pets.roam, pets.social]).toEqual([true, true])
    const s = makeScene('friends')
    Object.assign(s.layouts.main.pets!, { roam: false, social: false })
    const portable = share(s, true)
    expect(importScene(portable).layouts.main.pets).toMatchObject({ roam: false, social: false })
    expect(cleanPets({ ...pets, roam: 'on', social: 1 }, [])).toMatchObject({ roam: false, social: false })
    expect(JSON.stringify(portable)).not.toMatch(/"trip"|"elapsed"|"watcher"/)
  })
  it.each(displays)('walks, leaps twice, greets and retraces a stepped route at %ix%i', (width, height) => {
    const w = world('terraces', { width, height })
    for (let turn = 0; turn < 3; turn++) {
      const trip = planTrip(w, turn, true)!
      expect(trip.actor.id).toBe(breeds[turn])
      expect(trip.greeting).toBe(['nuzzle', 'five', 'spark'][turn])
      const jumps = trip.legs.filter((l) => l.arc > 0)
      expect(jumps).toHaveLength(2)
      expect(jumps[0].to.tile).toBe(jumps[1].from.tile)
      expect(jumps[1].to.tile).toBe(trip.host!.tile)
      expect(trip.legs.some((l) => !l.arc)).toBe(true)
      for (const leg of jumps) {
        expect(leg.from.y).not.toBe(leg.to.y)
        expect(along(leg, 0.5).y).toBeLessThan(Math.min(leg.from.y, leg.to.y))
        expect(along(leg, 0.37).y).toBeCloseTo(along(reverseLeg(leg), 0.63).y, 7)
      }
      checkTrip(w, trip, 'terraces ' + width)
    }
  })
  it('handles presets, automatic layouts and reserved edit controls without clipping', () => {
    const modes: Arrangement[] = ['grid', 'rows', 'masonry', 'sides', 'column', 'cascade']
    const specs: [string, Arrangement?][] = [
      ...templates.map((t) => [t.id] as [string]),
      ...modes.map((m) => ['friends', m] as [string, Arrangement]),
    ]
    let runs = 0
    for (const [width, height] of [
      [800, 570],
      [1024, 720],
      [1536, 864],
      [2160, 1440],
    ]) {
      for (const [id, mode] of specs)
        for (const size of [64, 112, 160]) {
          const w = world(id, { width, height }, mode, size)
          for (let t = 0; t < 3; t++) {
            const trip = planTrip(w, t, true)
            if (!trip) continue
            runs++
            checkTrip(w, trip, [width, id, mode, size, t].join('/'))
          }
        }
    }
    expect(runs).toBeGreaterThan(480)
  })
  it('rejects a one-pixel obstruction between two frames and checks the shifted apex', () => {
    const s: Seat = { id: 'cat', x: 30, y: 190, w: 40, h: 32 }
    const a = feet(s),
      b = { x: 446, y: 110 }
    const l = { from: a, to: b, arc: 68, ms: 562 }
    const w: TrailWorld = { seats: [s], field: { width: 500, height: 300 }, tiles: [], reserved: [] }
    expect(clearLeg(l, s, w)).toBe(true)
    const high = along(l, 0.5 + (a.y - b.y) / (8 * l.arc))
    expect(high.y).toBeLessThan(along(l, 0.5).y)
    w.reserved = [{ x: high.x, y: high.y - s.h - 3.1, w: 1, h: 1 }]
    expect(clearLeg(l, s, w)).toBe(false)
    w.reserved = [{ x: 221, y: 20, w: 1, h: 210 }]
    expect(clearLeg(reverseLeg(l), s, w)).toBe(false)
    w.reserved = []
    w.seats.push({ ...atSpot(s, along(l, 0.13)), id: 'bot' })
    expect(clearLeg(l, s, w)).toBe(false)
  })
  it('never sends an icon-sized pet out or jumps through a packed surface', () => {
    const w = world()
    w.seats = w.seats.map((s) => ({ ...s, mini: true }))
    expect(planTrip(w, 0, true)).toBeUndefined()
    w.seats = [{ id: 'panda', x: 3, y: 3, w: 120, h: 96 }]
    w.field = { width: 126, height: 102 }
    w.tiles = []
    expect(planTrip(w, 0, true)).toBeUndefined()
    expect(planTrip({ ...w, seats: [] }, 0, false)).toBeUndefined()
  })
  it('allows a solitary walk and supports independent roaming without a greeting', () => {
    const w = world()
    for (const id of breeds) {
      const t = planTrip(w, 0, false, id)!
      expect(t.actor.id).toBe(id)
      expect([t.greeting, t.host, t.watcher]).toEqual([undefined, undefined, undefined])
      checkTrip(w, t, id)
    }
    w.seats = w.seats.slice(0, 1)
    expect(planTrip(w, 2, true)?.actor.id).toBe('cat')
    expect(planTrip(w, 0, false, 'panda')).toBeUndefined()
  })
  it('keeps native rectangles integral, small, current and clear of the vacated perch', () => {
    const w = world()
    const trip = planTrip(w, 0, true)!
    const r = choreograph(trip)
    expect(trip.courtesy).toBeDefined()
    for (let time = 0; time <= r.ms; time += 32) {
      const f = snapshot(r, time)
      const boxes = movingRegions(w.seats, f, snapshot(r, time + 48))
      if (
        !boxes.every(
          (b) => Object.values(b).every(Number.isInteger) && b.w > 0 && b.h > 0 && b.w < 210 && b.h < 135,
        )
      )
        throw Error(JSON.stringify({ time, boxes }))
      const covered = (x: number, y: number) =>
        boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
      for (const q of currentSeats(w.seats, f))
        if (!covered(q.x + q.w / 2, q.y + q.h / 2)) throw Error('missed body at ' + time)
      if (f.ornament?.opacity && !covered(f.ornament.x, f.ornament.y)) throw Error('clipped mark at ' + time)
      if (f.kind === 'meet' && covered(feet(trip.actor).x, feet(trip.actor).y - trip.actor.h / 2))
        throw Error('stale hit target')
    }
  })
})
describe('timing and gestures', () => {
  it('keeps paws planted in world space then lifts them during the return stroke', () => {
    for (const stride of [-70, 62]) {
      const contact = (t: number) => t * stride + pawCycle(t, stride).x
      expect(contact(0.1)).toBeCloseTo(contact(0.53), 9)
      expect(pawCycle(0.2, stride).y).toBe(0)
      expect(pawCycle(0.75, stride).y).toBeLessThan(-10)
      expect(pawCycle(0.99999999, stride).x).toBeCloseTo(pawCycle(0, stride).x, 4)
      expect(stepTime(0.01)).toBeLessThan(0.001)
      expect(stepTime(0.8) + stepTime(0.2)).toBeCloseTo(1)
    }
  })
  it('keeps the pose continuous around takeoff, landing, turns and homecoming', () => {
    const w = world('terraces')
    for (let n = 0; n < 3; n++) {
      const r = choreograph(planTrip(w, n, true)!)
      let ms = 0
      for (const b of r.beats) {
        ms += b.ms
        const f = snapshot(r, ms - 0.01),
          g = snapshot(r, ms + 0.01)
        for (const id of breeds) {
          const a = f.poses[id],
            c = g.poses[id]
          if (!a || !c) continue
          expect(Math.hypot(a.point.x - c.point.x, a.point.y - c.point.y)).toBeLessThan(0.04)
          expect(Math.abs(a.face - c.face)).toBeLessThan(0.02)
          expect(JSON.stringify(rigFor(id, a))).not.toMatch(/NaN|Infinity|null/)
        }
      }
    }
  })
  it('staggers reactions, invites the observer and passes the light back to its sender', () => {
    const w = world()
    const frame = (turn: number, u: number) => {
      const r = choreograph(planTrip(w, turn, true)!)
      return snapshot(r, r.arrival + u * (r.departure - r.arrival))
    }
    const cuddle = frame(0, 0.5)
    expect(cuddle.poses.cat!.eyes).toBe(1)
    expect(cuddle.poses.panda!.lean).toBeGreaterThan(0.7)
    expect(frame(1, 0.17).poses.panda!.reach).toBeGreaterThan(frame(1, 0.17).poses.bot!.reach)
    expect(frame(1, 0.44).poses.bot!.reach).toBeCloseTo(1)
    expect(frame(1, 0.7).poses.cat!.reach).toBeGreaterThan(0.35)
    expect(frame(2, 0.12).ornament!.x).toBeGreaterThan(frame(2, 0.5).ornament!.x)
    expect(frame(2, 0.9).ornament!.x).toBeCloseTo(frame(2, 0.12).ornament!.x, 4)
    expect(frame(2, 0.31).ornament!.y).toBeLessThan(frame(2, 0.5).ornament!.y)
  })
})
