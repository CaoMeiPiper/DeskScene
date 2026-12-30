import { restrict, type PetKind } from '../model'
import type { PetMood } from './companions'
import { along, feet, reverseLeg, type Trip, type Spot, type Leg, type Greeting } from './trails'
import type { Seat } from './perches'

export type Act =
  'notice' | 'step-aside' | 'walk' | 'glide' | 'launch' | 'leap' | 'settle' | 'meet' | 'turn' | 'rest'
export type Beat = { kind: Act; ms: number; from: Spot; to: Spot; dir: number; leg?: Leg; returning: boolean }
export type Routine = { trip: Trip; beats: Beat[]; ms: number; arrival: number; departure: number }
export type Pose = {
  point: Spot
  mood: PetMood
  face: number
  speed: number
  phase: number
  stride: number
  air: number
  bend: number
  pitch: number
  lift: number
  lookX: number
  lookY: number
  lean: number
  reach: number
  eyes: number
}
export type Ornament = { kind: Greeting; x: number; y: number; size: number; opacity: number; angle: number }
export type Snapshot = {
  kind: Act
  time: number
  returning: boolean
  progress: number
  poses: Partial<Record<PetKind, Pose>>
  ornament?: Ornament
}
const clamp = (n: number) => restrict(n, 0, 1)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a))
const hold = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d))
const ripple = (v: number) => Math.sin(v * Math.PI)
const direction = (leg: Leg) => Math.sign(leg.to.x - leg.from.x) || 1
const jumps = (l: Leg) => l.arc > 0
const speciesPace = { cat: 1, panda: 1.16, bot: 0.9 }

export function choreograph(trip: Trip): Routine {
  const { actor, legs, courtesy } = trip
  const beats: Beat[] = []
  let at = feet(actor),
    dir = direction(legs[0]),
    returning = false,
    ms = 0
  const beat = (kind: Act, duration: number, leg?: Leg) => {
    const to = leg?.to || at
    const dt = Math.round(duration)
    beats.push({ kind, ms: dt, from: at, to, leg, dir, returning })
    ms += dt
    at = to
  }
  const move = (l: Leg) => {
    dir = direction(l)
    if (jumps(l)) {
      beat('launch', 190 * speciesPace[actor.id])
      beat('leap', l.ms, l)
      beat('settle', 290 * speciesPace[actor.id])
    } else beat(actor.id === 'bot' ? 'glide' : 'walk', l.ms, l)
  }
  beat('notice', 510 * speciesPace[actor.id])
  if (courtesy) beat('step-aside', courtesy.ms)
  for (const l of legs) move(l)
  const arrival = ms
  beat(
    'meet',
    trip.greeting === 'spark'
      ? 2470
      : trip.greeting === 'five'
        ? 2110
        : trip.greeting === 'nuzzle'
          ? 2260
          : 1660,
  )
  const departure = ms
  returning = true
  beat('turn', 510 * speciesPace[actor.id])
  for (const l of [...legs].reverse()) move(reverseLeg(l))
  if (courtesy) beat('step-aside', courtesy.ms)
  beat('rest', 520)
  return { trip, beats, ms, arrival, departure }
}
export function stillAt(point: Spot, face = 0): Pose {
  return {
    point,
    mood: 'idle',
    face,
    speed: 0,
    phase: 0,
    stride: 0,
    air: 0,
    bend: 0,
    pitch: 0,
    lift: 0,
    lookX: face * 3.2,
    lookY: 0,
    lean: 0,
    reach: 0,
    eyes: 0,
  }
}
// Constant velocity between two sinusoidal acceleration ramps. Walking
// phase comes from distance travelled, never from the monitor's frame rate.
export function stepTime(t: number) {
  const r = 0.2,
    u = Math.min(t, 1 - t)
  if (u >= r) return (t - r * 0.5) / (1 - r)
  const v = (u - (r * Math.sin((Math.PI * u) / r)) / Math.PI) / (2 * (1 - r))
  return t < 0.5 ? v : 1 - v
}
function stroll(l: Leg, s: Seat, t: number) {
  const f = direction(l),
    k = stepTime(t)
  const p = stillAt(along(l, k), f)
  p.mood = s.id === 'bot' ? 'glide' : 'walk'
  p.speed = hold(t, 0, 0.2, 0.8, 1)
  p.stride = f * (s.id === 'panda' ? 0.49 : 0.55)
  p.phase = (Math.abs(l.to.x - l.from.x) * k) / (s.h * Math.abs(p.stride))
  p.pitch = f * p.speed * (s.id === 'bot' ? 7 : 2.6)
  p.lookY = 1.25 * p.speed
  return p
}

function locomotion(b: Beat, s: Seat, t: number) {
  const dir = b.dir
  if (b.kind === 'walk' || b.kind === 'glide') return stroll(b.leg!, s, t)
  const p = stillAt(b.from, dir)
  switch (b.kind) {
    case 'notice':
      p.face = dir * ramp(t, 0.11, 0.96)
      p.lookX = dir * 3.2 * ramp(t, 0, 0.46)
      p.lookY = -1.6 * ripple(t)
      p.pitch = dir * 3.5 * ripple(t)
      break
    case 'launch':
      p.mood = 'launch'
      p.bend = hold(t, 0, 0.59, 0.61, 1) * 0.95
      p.pitch = dir * 5 * p.bend
      p.lookY = -2.5 * ramp(t, 0, 0.83)
      break
    case 'leap': {
      p.mood = 'leap'
      const l = b.leg!
      p.point = along(l, t)
      p.air = ripple(t)
      p.lift = 4 * l.arc * t * (1 - t)
      p.pitch = dir * (-7 * Math.sin(2 * Math.PI * t) + 1.4 * p.air)
      p.lookY = lerp(-2.5, 2.2, ease(t))
      break
    }
    case 'settle':
      p.mood = 'settle'
      p.bend =
        s.id === 'bot' ? ripple(t) * 0.48 : hold(t, 0, 0.21, 0.22, 0.66) - 0.17 * hold(t, 0.54, 0.72, 0.77, 1)
      p.lookY = 2.2 * (1 - ease(t))
      p.pitch = dir * p.bend * 4
      break
    case 'turn':
      p.face = dir * (1 - 2 * ramp(t, 0.12, 0.96))
      p.lookX = dir * 3.2 * (1 - 2 * ramp(t, 0, 0.59))
      p.lookY = ripple(t)
      p.bend = 0.2 * ripple(t)
      break
    case 'rest':
      p.face = dir * (1 - ramp(t, 0, 0.85))
      p.lookX = dir * 3.2 * (1 - ramp(t, 0, 0.66))
      p.eyes = hold(t, 0.26, 0.39, 0.49, 0.67)
      break
  }
  return p
}
function meet(a: Pose, b: Pose, guest: Seat, host: Seat, kind: Greeting, t: number): Ornament {
  const h = Math.min(guest.h, host.h),
    dir = Math.sign(b.point.x - a.point.x)
  const x = (a.point.x + b.point.x) / 2
  const y = Math.min(a.point.y - guest.h * 0.59, b.point.y - host.h * 0.59)
  const size = h * 0.33
  if (kind === 'nuzzle') {
    const touch = (v: number) => hold(v, 0.09, 0.39, 0.65, 0.92) + 0.12 * hold(v, 0.42, 0.53, 0.54, 0.62)
    a.lean = touch(t) * 0.98
    b.lean = touch(t - 0.05) * 0.88
    a.eyes = hold(t, 0.19, 0.29, 0.71, 0.83)
    b.eyes = hold(t, 0.26, 0.35, 0.73, 0.88)
    a.pitch = dir * 5.2 * a.lean
    b.pitch = -dir * 6 * b.lean
    a.bend = 0.45 * a.lean
    b.bend = 0.41 * b.lean
    return {
      kind,
      x,
      y: y - h * (0.21 + 0.25 * ramp(t, 0.28, 0.87)),
      size: size * (0.78 + 0.24 * ripple(ramp(t, 0.31, 0.53))),
      opacity: hold(t, 0.28, 0.39, 0.62, 0.87),
      angle: -9 + 16 * ramp(t, 0.31, 0.84),
    }
  }
  if (kind === 'five') {
    // One partner offers a paw. The reply starts later. They make contact
    // together, with a short recoil and a soft return to the ground.
    a.reach = hold(t, 0.08, 0.42, 0.46, 0.8)
    b.reach = hold(t, 0.21, 0.43, 0.48, 0.77)
    a.lean = 0.36 * a.reach
    b.lean = 0.36 * b.reach
    a.eyes = hold(t, 0.39, 0.46, 0.56, 0.68)
    b.eyes = hold(t, 0.41, 0.47, 0.59, 0.7)
    a.pitch = dir * (-4 * a.reach + 7 * hold(t, 0.35, 0.44, 0.48, 0.55))
    b.pitch = -dir * (-4 * b.reach + 7 * hold(t, 0.35, 0.44, 0.48, 0.55))
    a.bend = 0.55 * hold(t, 0.03, 0.13, 0.14, 0.24) + 0.42 * hold(t, 0.46, 0.54, 0.55, 0.7)
    b.bend = 0.38 * hold(t, 0.1, 0.18, 0.23, 0.31) + 0.37 * hold(t, 0.46, 0.51, 0.56, 0.66)
    return {
      kind,
      x,
      y: y + 0.045 * h,
      size: size * (0.84 + 1.0 * ramp(t, 0.41, 0.63)),
      opacity: hold(t, 0.385, 0.42, 0.46, 0.67),
      angle: 0,
    }
  }
  // Pass a spark in a low arc, then pass it back. Both sets of eyes lead it.
  const u = ramp(t, 0.14, 0.48) - ramp(t, 0.57, 0.88)
  const source = a.point.x + dir * 0.47 * guest.h,
    end = b.point.x - dir * 0.47 * host.h
  const light = lerp(source, end, u)
  const f = ripple(u)
  a.lookX = restrict(((light - a.point.x) * 4) / h, -4, 4)
  b.lookX = restrict(((light - b.point.x) * 4) / h, -4, 4)
  a.lookY = b.lookY = -f * 3.4
  a.lean = 0.23 * (1 - u) * hold(t, 0, 0.16, 0.84, 1)
  b.lean = 0.25 * u
  a.reach = 0.66 * hold(t, 0.03, 0.12, 0.18, 0.33) + 0.6 * hold(t, 0.76, 0.87, 0.9, 0.98)
  b.reach = 0.64 * hold(t, 0.32, 0.49, 0.58, 0.71)
  a.pitch = -dir * 5 * f
  b.pitch = dir * 4 * f
  a.bend = 0.48 * hold(t, 0.03, 0.08, 0.12, 0.22) + 0.35 * hold(t, 0.84, 0.9, 0.94, 1)
  b.bend = 0.45 * hold(t, 0.38, 0.46, 0.55, 0.65)
  return {
    kind,
    x: light,
    y: lerp(a.point.y - guest.h * 0.445, b.point.y - host.h * 0.445, u) - h * f * 0.52,
    size: size * (0.85 + 0.19 * f + 0.105 * Math.sin(t * 22)),
    opacity: hold(t, 0.044, 0.12, 0.87, 0.97),
    angle: t * 210,
  }
}
export function snapshot(r: Routine, time: number): Snapshot {
  const { actor: s, host, watcher, legs, courtesy, greeting } = r.trip
  const now = restrict(time, 0, r.ms)
  let b = r.beats[0],
    start = 0
  for (const q of r.beats) {
    b = q
    if (start + q.ms >= now || q === r.beats[r.beats.length - 1]) break
    start += q.ms
  }
  const t = clamp((now - start) / b.ms)
  const p = locomotion(b, s, t)
  const frame: Snapshot = {
    kind: b.kind,
    time: now,
    progress: t,
    returning: b.returning,
    poses: { [s.id]: p },
  }
  if (host && greeting) {
    const toward = -direction(legs[legs.length - 1])
    const welcoming = hold(now, 160, 640, r.departure + 260, r.ms - 130)
    const moved = !!courtesy && b.kind !== 'notice' && b.kind !== 'rest'
    let friend = stillAt(moved ? courtesy.to : feet(host), toward * welcoming)
    if (courtesy && b.kind === 'step-aside') {
      friend = stroll(b.returning ? reverseLeg(courtesy) : courtesy, host, t)
      friend.face = toward * welcoming
      friend.lookX = friend.face * 3.2
    }
    // A waiting friend follows the flight and reacts just after landing.
    const dy = (p.point.y - friend.point.y) / host.h
    friend.lookY = restrict(dy * 3.5, -3.6, 3.6) * welcoming
    friend.pitch += toward * welcoming * (1.7 * Math.sin(now / 690) + 1.25 * dy)
    if (b.kind === 'settle') {
      friend.bend += 0.26 * hold(t, 0.08, 0.37, 0.42, 0.98)
      friend.eyes = hold(t, 0.16, 0.33, 0.44, 0.75)
    }
    if (b.kind === 'meet') {
      p.mood = friend.mood = greeting
      frame.ornament = meet(p, friend, s, host, greeting, t)
    }
    frame.poses[host.id] = friend
    if (watcher) {
      const home = feet(watcher)
      const response = stillAt(home)
      const left = Math.sign((p.point.x + friend.point.x) / 2 - home.x)
      const interest = hold(now, 490, 1120, r.departure + 100, r.departure + 1200)
      response.face = left * 0.56 * interest
      response.lookX = left * 3.8 * interest
      response.lookY = restrict(((p.point.y - home.y) * 3.5) / watcher.h, -3, 3) * interest
      response.pitch = left * (1.6 + 1.9 * Math.sin(now / 810)) * interest
      if (b.kind === 'meet') {
        if (frame.ornament)
          response.lookY =
            ((-(home.y - frame.ornament.y - watcher.h * 0.45) * 3.2) / watcher.h) * frame.ornament.opacity
        const nod = hold(t, 0.46, 0.55, 0.58, 0.78)
        response.bend = nod * 0.39
        response.eyes = nod * 0.97
        if (greeting === 'five') response.reach = 0.46 * hold(t, 0.51, 0.68, 0.76, 0.96)
      }
      frame.poses[watcher.id] = response
    }
  } else if (b.kind === 'meet') {
    p.lookX = 3.2 * p.face * Math.cos(t * 2 * Math.PI)
    p.lookY = 3 * ripple(t)
    p.bend = 0.32 * hold(t, 0.07, 0.3, 0.48, 0.83)
    p.pitch = p.face * 7 * ripple(t)
    p.eyes = hold(t, 0.3, 0.44, 0.54, 0.7)
  }
  return frame
}
