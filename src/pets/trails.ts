import { restrict, type Box, type PetKind } from '../model'
import type { Field, Ledge, Seat } from './perches'

// Positions are ground contacts, in the same logical pixels as the cards.
// A trip is transient. It never changes the saved perch or the undo stack.
export interface Spot {
  x: number
  y: number
  tile?: string
}
export interface TrailWorld {
  field: Field
  tiles: Ledge[]
  seats: Seat[]
  reserved: Box[]
}
export type Greeting = 'nuzzle' | 'five' | 'spark'
export interface Leg {
  from: Spot
  to: Spot
  arc: number
  ms: number
}
export interface Trip {
  actor: Seat
  host?: Seat
  watcher?: Seat
  greeting?: Greeting
  courtesy?: Leg
  legs: Leg[]
}
export const feet = (s: Seat): Spot => ({
  x: s.x + s.w / 2,
  y: s.y + s.h,
  tile: s.edge === 'top' ? s.tile : undefined,
})
export function atSpot(actor: Seat, point: Spot): Seat {
  return {
    ...actor,
    x: point.x - actor.w / 2,
    y: point.y - actor.h,
    tile: point.tile,
    edge: point.tile ? 'top' : undefined,
  }
}
export const reverseLeg = (leg: Leg): Leg => ({ ...leg, from: leg.to, to: leg.from })
export function along(leg: Leg, t: number): Spot {
  const { from: a, to: b, arc } = leg
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t - 4 * arc * t * (1 - t),
    tile: !arc || t <= 0 ? a.tile : t >= 1 ? b.tile : undefined,
  }
}
const apex = (l: Leg) => (l.arc ? restrict(0.5 + (l.from.y - l.to.y) / (8 * l.arc), 0, 1) : 0)

// Intersect the horizontal sweep with each obstacle, then check the vertical
// extrema on that interval. Thin cards between frames cannot be skipped.
export function clearLeg(l: Leg, s: Seat, world: TrailWorld) {
  const { from: a, to: b } = l,
    edge = s.w / 2,
    dx = b.x - a.x
  const high = apex(l)
  if (
    Math.min(a.x, b.x) - edge < 2 ||
    Math.max(a.x, b.x) + edge > world.field.width - 2 ||
    along(l, high).y - s.h < 1.999 ||
    Math.max(a.y, b.y) > world.field.height - 2
  )
    return false
  const blocked = (box: Box, g: number) => {
    const min = box.x - edge - g,
      max = box.x + box.w + edge + g
    if (Math.min(a.x, b.x) >= max || Math.max(a.x, b.x) <= min) return false
    let lo = 0,
      hi = 1
    if (dx !== 0) {
      const t1 = (min - a.x) / dx,
        t2 = (max - a.x) / dx
      lo = Math.max(0, Math.min(t1, t2))
      hi = Math.min(1, Math.max(t1, t2))
    }
    if (hi <= lo) return false
    const top = along(l, restrict(high, lo, hi)).y - s.h
    const bottom = Math.max(along(l, lo).y, along(l, hi).y)
    return bottom > box.y - g + 0.001 && top < box.y + box.h + g - 0.001
  }
  return (
    !world.tiles.some((r) => blocked(r, 0)) &&
    !world.reserved.some((r) => blocked(r, 3)) &&
    !world.seats.some((r) => r.id !== s.id && blocked(r, 2))
  )
}

function walk(a: Spot, b: Spot, s: Seat): Leg {
  const speed = { cat: 1.13, panda: 0.92, bot: 1.38 }[s.id]
  return { from: a, to: b, arc: 0, ms: Math.round(235 + (1000 * Math.abs(b.x - a.x)) / (s.h * speed)) }
}
function jump(a: Spot, b: Spot, s: Seat): Leg | undefined {
  const dx = Math.abs(b.x - a.x),
    dy = Math.abs(b.y - a.y),
    h = s.h
  const headroom = Math.min(a.y, b.y) - h - 6
  const height = Math.min(headroom, h * (s.id === 'bot' ? 0.38 : 0.56), 0.24 * dx + h * 0.13)
  if (height < Math.min(10, h * 0.15) || dy > h * 1.55) return
  // A single parabola reaches the requested clearance above the higher ledge.
  // With different ledge heights, the apex is deliberately off centre.
  const arc = (Math.sqrt(height) + Math.sqrt(height + dy)) ** 2 / 4
  const acceleration = h * { cat: 14.4, panda: 13.7, bot: 9.4 }[s.id]
  const sec = Math.sqrt((8 * arc) / acceleration)
  if (dx > h * (s.id === 'bot' ? 6.8 : 5.6) * Math.max(0.38, sec)) return
  return { from: a, to: b, arc, ms: Math.round(1000 * restrict(sec, 0.38, 1.02)) }
}
function route(s: Seat, target: Spot, w: TrailWorld): Leg[] | undefined {
  const a = feet(s),
    b = target,
    dx = b.x - a.x,
    sign = Math.sign(dx),
    h = s.h
  const dist = Math.abs(dx),
    dy = Math.abs(b.y - a.y)
  if ((dist < h * 0.33 && dy < h * 0.28) || dist > h * 8.5) return
  const same = a.tile === b.tile && dy < 0.01
  if (same) {
    const l = walk(a, b, s)
    if (dist <= h * 3.9 && clearLeg(l, s, w)) return [l]
    return
  }
  const runway = (p: Spot, dir: number) => {
    const tile = w.tiles.find((r) => r.id === p.tile)
    if (!tile) return 0
    const room = dir > 0 ? tile.x + tile.w - p.x : p.x - tile.x
    const len = Math.min(h * 2.2, dist * 0.59, room - h * 0.34)
    return len >= h * 0.24 ? len : 0
  }
  const takeoff = runway(a, sign),
    landing = Math.min(runway(b, -sign), Math.max(0, dist - takeoff - h * 0.64))
  // Prefer a few planted steps. Shorten the run-up if a higher platform
  // requires an earlier takeoff, and try a direct hop as the last option.
  for (const [pre, post] of [
    [takeoff, landing],
    [takeoff, 0],
    [takeoff * 0.55, landing],
    [0, landing],
    [0, 0],
  ]) {
    const u = { ...a, x: a.x + sign * pre },
      v = { ...b, x: b.x - sign * post }
    if (Math.abs(v.x - u.x) < h * 0.29 && dy < h * 0.15) continue
    const l = jump(u, v, s)
    if (!l) continue
    const legs = [...(pre ? [walk(a, u, s)] : []), l, ...(post ? [walk(v, b, s)] : [])]
    if (legs.every((leg) => clearLeg(leg, s, w))) return legs
  }
}
// Pick a clear stepping stone between two homes. Bound the search so huge
// custom workspaces don't turn a casual stroll into a long pathfinding job.
function excursion(s: Seat, b: Spot, w: TrailWorld) {
  const a = feet(s)
  const direct = route(s, b, w)
  const span = Math.abs(a.x - b.x)
  if (span < s.h * 2.8 || span > s.h * 11 || !a.tile || !b.tile || a.tile === b.tile) return direct
  const between = w.tiles.filter((tile) => {
    const x = tile.x + tile.w / 2
    return (
      !tile.fold &&
      tile.w > s.h * 0.84 &&
      tile.id !== a.tile &&
      tile.id !== b.tile &&
      x > Math.min(a.x, b.x) + s.h * 0.74 &&
      x < Math.max(a.x, b.x) - s.h * 0.74 &&
      tile.y > s.h + 8 &&
      Math.abs(tile.y - a.y) <= s.h * 1.55 &&
      Math.abs(tile.y - b.y) <= s.h * 1.55
    )
  })
  const score = (q: Ledge) => Math.abs(2 * q.x + q.w - a.x - b.x) + Math.abs(2 * q.y - a.y - b.y)
  for (const tile of between.sort((l, r) => score(l) - score(r)).slice(0, 5)) {
    const p = { x: tile.x + tile.w / 2, y: tile.y, tile: tile.id }
    const first = route(s, p, w)
    if (!first) continue
    const second = route(atSpot(s, p), b, w)
    if (!second) continue
    // If both legs include steps on the same ledge, keep one continuous
    // stride instead of stopping at the centre and accelerating again.
    const end = first[first.length - 1],
      start = second[0]
    if (!end.arc && !start.arc)
      return [...first.slice(0, -1), walk(end.from, start.to, s), ...second.slice(1)]
    return [...first, ...second]
  }
  return direct
}
const gestures: Greeting[] = ['nuzzle', 'five', 'spark']
function visit(s: Seat, friend: Seat, w: TrailWorld, turn: number): Trip | undefined {
  const a = feet(s),
    b = feet(friend)
  if (Math.max(s.h, friend.h) > Math.min(s.h, friend.h) * 1.45) return
  const deck = w.tiles.find((tile) => tile.id === b.tile)
  // A pet at the edge may overhang a corner, but the weight stays over the card.
  const dir = Math.sign(a.x - b.x) || 1
  for (const side of [dir, -dir]) {
    const separation = (s.w + friend.w) / 2 + Math.max(5, 0.045 * s.h)
    let dest = b,
      courtesy: Leg | undefined
    if (deck) {
      const spare = deck.w - separation - 0.34 * friend.h
      const preferredInset = a.y < b.y ? restrict(spare, 0.42 * s.h, 0.89 * s.h) : 0.42 * s.h
      const space = side > 0 ? deck.x + deck.w - b.x : b.x - deck.x
      const border = (side > 0 ? b.x : w.field.width - b.x) - friend.w / 2 - 2
      const makeRoom = Math.min(border, Math.max(0, preferredInset + separation - space))
      if (space + makeRoom < separation + 0.3 * s.h) continue
      if (makeRoom > 1.1 * friend.h) continue
      if (makeRoom > 1) {
        dest = { ...b, x: b.x - side * Math.min(border, Math.max(makeRoom, 0.28 * friend.h)) }
        const margin = Math.min(dest.x - deck.x, deck.x + deck.w - dest.x)
        if (margin < 0.34 * friend.h - 0.001) continue
        const step = walk(b, dest, friend)
        if (!clearLeg(step, friend, w)) continue
        courtesy = step
      }
    }
    const x = dest.x + side * separation
    const point = { x, y: dest.y, tile: dest.tile }
    const adjusted = courtesy ? atSpot(friend, dest) : friend
    const legs = excursion(s, point, { ...w, seats: w.seats.map((q) => (q.id === friend.id ? adjusted : q)) })
    if (!legs) continue
    const greeting = gestures[(turn + Math.floor(turn / 3)) % gestures.length]
    const watcher = w.seats.find((peer) => {
      if (peer.mini || peer.id === s.id || peer.id === friend.id) return false
      const q = feet(peer)
      return Math.abs(q.y - b.y) < 1.9 * s.h && Math.abs(q.x - b.x) < 8.5 * s.h
    })
    return { actor: s, host: friend, watcher, greeting, legs, courtesy }
  }
}
function solo(s: Seat, w: TrailWorld, turn: number): Trip | undefined {
  const a = feet(s),
    h = s.h
  const dir = (turn % 2 ? -1 : 1) * (s.id === 'bot' ? -1 : 1)
  const origin = w.tiles.find((t) => t.id === a.tile)
  const choices = [2.7, 1.76, 3.32, 2.28, 1.42]
  const reach = h * choices[turn % choices.length]
  const candidates: Spot[] = []
  for (const t of w.tiles) {
    if (t.id === a.tile || t.fold || t.y < h + 5 || t.w < 0.63 * h) continue
    for (const x of [t.x + t.w / 2, t.x + 0.42 * h, t.x + t.w - 0.42 * h])
      candidates.push({ x, y: t.y, tile: t.id })
  }
  const score = (p: Spot) =>
    Math.abs(Math.abs(a.x - p.x) - reach) +
    Math.abs(a.y - p.y) * 0.78 +
    (Math.sign(p.x - a.x) === dir ? 0 : h * 0.62)
  candidates.sort((u, v) => score(u) - score(v))
  for (const p of candidates) {
    const legs = route(s, p, w)
    if (legs) return { actor: s, legs }
  }
  // A low ceiling, a packed grid or a free-floating home may rule out a jump.
  // Walk on the current ledge instead of crossing through an occupied card.
  for (const sign of [dir, -dir]) {
    const max = origin ? (sign > 0 ? origin.x + origin.w - a.x : a.x - origin.x) - 0.29 * h : h * 2.4
    for (const amount of [Math.min(1.73, (reach / h) * 0.61), 1.15, 0.76, 0.44]) {
      const run = Math.min(amount * h, max)
      if (run < h * 0.36) continue
      const legs = route(s, { ...a, x: a.x + sign * run }, w)
      if (legs) return { actor: s, legs }
    }
  }
}
export function planTrip(
  w: TrailWorld,
  turn: number,
  social: boolean,
  preferred?: PetKind,
): Trip | undefined {
  const actors = w.seats.filter((s) => !s.mini && s.h >= 30)
  if (!actors.length) return
  const desired = preferred ? actors.findIndex((p) => p.id === preferred) : turn % actors.length
  const n = Math.max(0, desired)
  const order = actors.slice(n).concat(actors.slice(0, n))
  for (const s of order) {
    if (preferred && s.id !== preferred) continue
    if (social) {
      const peers = actors.filter((p) => p.id !== s.id)
      if (Math.floor(turn / actors.length) % 2 === 0) peers.reverse()
      peers.sort((a, b) =>
        Math.abs(a.x - s.x) - Math.abs(b.x - s.x) > s.h
          ? 1
          : Math.abs(b.x - s.x) - Math.abs(a.x - s.x) > s.h
            ? -1
            : 0,
      )
      for (const host of peers) {
        const t = visit(s, host, w, turn)
        if (t) return t
      }
    }
    const alone = solo(s, w, turn)
    if (alone) return alone
  }
}
