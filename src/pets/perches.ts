import { pixels } from '../geometry'
import type { Panel, Box, Kind, PetKind, PetSettings, Perch } from '../model'
import { restrict } from '../model'
import { species } from './companions'

export type Field = { width: number; height: number }
export type Ledge = Box & { id: string; kind: Kind; fold: boolean }
export type Seat = Box & { id: PetKind; mini?: boolean; tile?: string; edge?: Perch['edge'] }
type Point = { x: number; y: number }
export const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })
const metric = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
function crosses(b: Box, q: Box, g = 0) {
  return b.x < q.x + q.w + g && q.x < b.x + b.w + g && b.y < q.y + q.h + g && q.y < b.y + b.h + g
}
const fits = (b: Box, d: Field) =>
  b.x >= 2 && b.y >= 2 && b.x + b.w <= d.width - 2 && b.y + b.h <= d.height - 2
const edges = ['top', 'right', 'left', 'bottom'] as const
export function edgePoint(b: Box, edge: (typeof edges)[number], w: number, h: number) {
  const c = center(b)
  if (edge === 'top') return { x: c.x, y: b.y - h / 2 }
  if (edge === 'bottom') return { x: c.x, y: b.y + b.h + h / 2 + 6 }
  return { x: edge === 'right' ? b.x + b.w + w / 2 + 6 : b.x - w / 2 - 6, y: c.y }
}
function newSeat(id: PetKind, p: Point, w: number, h: number, tile?: string, edge?: Perch['edge']): Seat {
  return { id, x: Math.round(p.x - w / 2), y: Math.round(p.y - h / 2), w, h, tile, edge }
}
function atHome(home: Perch, d: Field) {
  return { x: d.width * home.x, y: d.height * home.y }
}
export function responder(seats: Seat[], tile: Ledge | undefined) {
  if (!tile) return seats[0]?.id
  const at = center(tile)
  const score = (s: Seat) => {
    if (s.tile === tile.id) return -100000
    const pos = center(s),
      rank = species[s.id].favorite.indexOf(tile.kind)
    return Math.hypot(at.x - pos.x, at.y - pos.y) + (rank < 0 ? 160 : rank * 14)
  }
  return [...seats].sort((a, b) => score(a) - score(b))[0]?.id
}

// Follow the held edge in a straight line. Re-solve the full placement only
// on release, so crossing a cramped area doesn't make other pets teleport.
export function riding(seats: Seat[], id: string, before: Box, after: Box, d: Field) {
  return seats.map((s) => {
    if (s.tile !== id) return s
    let dx = after.x - before.x,
      dy = after.y - before.y
    if (s.edge) {
      const a = edgePoint(before, s.edge, s.w, s.h),
        b = edgePoint(after, s.edge, s.w, s.h)
      dx = b.x - a.x
      dy = b.y - a.y
    }
    return {
      ...s,
      x: restrict(Math.round(s.x + dx), 2, d.width - s.w - 2),
      y: restrict(Math.round(s.y + dy), 2, d.height - s.h - 2),
    }
  })
}
// Positions are resolved in the logical desktop, including the scaled editor.
// Only an intentional drag writes a home. Rearranging cards never rewrites the layout.
export function seatsFor(
  settings: PetSettings | undefined,
  tiles: Ledge[],
  d: Field,
  reserved: Box[] = [],
): Seat[] {
  if (!settings?.enabled || d.width < 100 || d.height < 85) return []
  const result: Seat[] = []
  const priority = [...settings.members].sort(
    (a, b) => Number(Boolean(settings.homes[b])) - Number(Boolean(settings.homes[a])),
  )
  const size = Math.round(settings.size * restrict(Math.min(d.width / 1024, d.height / 820), 0.77, 1.15))
  for (const id of priority) {
    const home = settings.homes[id],
      free = home && atHome(home, d)
    const candidates = species[id].favorite
    const rank = (b: Ledge) => {
      const i = candidates.indexOf(b.kind)
      return (i < 0 ? 8 : i) + (b.fold ? 25 : 0)
    }
    const order = tiles.slice().sort((a, b) => rank(a) - rank(b))
    const preferred = home ? tiles.find((b) => b.id === home.tile) : order[0]
    let chosen: Seat | undefined,
      score = Infinity
    const canUse = (s: Seat) => {
      if (!fits(s, d) || reserved.some((r) => crosses(s, r, 3)) || result.some((r) => crosses(s, r, 7)))
        return false
      return tiles.every((b) => !crosses(s, b))
    }
    function consider(s: Seat, cost: number) {
      if (cost >= score || !canUse(s)) return
      score = cost
      chosen = s
    }
    // Prefer open space beside the associated component before shrinking.
    for (const factor of [1, 0.78, 0.56, 0.4]) {
      const h = Math.round(size * factor),
        w = Math.round(h * 1.25),
        penalty = (1 - factor) * 460
      if (h < 31) continue
      const ideal = preferred && home?.edge ? edgePoint(preferred, home.edge, w, h) : free
      if (ideal && !preferred?.fold) {
        const pt = {
          x: restrict(ideal.x, w / 2 + 3, d.width - w / 2 - 3),
          y: restrict(ideal.y, h / 2 + 3, d.height - h / 2 - 3),
        }
        consider(newSeat(id, pt, w, h, preferred?.id, preferred ? home?.edge : undefined), penalty)
      }
      for (const b of order) {
        for (const edge of edges) {
          const p = edgePoint(b, edge, w, h)
          const bias = ideal ? metric(p, ideal) * 0.6 : rank(b) * 16
          const side = edge === 'top' ? 0 : edge === 'bottom' ? 76 : 60
          consider(
            newSeat(id, p, w, h, b.id, edge),
            penalty + bias + side + (b.fold ? 260 : 0) + (ideal ? 28 : 0),
          )
          if (edge === 'top' && b.w > w * 1.55) {
            for (const dx of [-1, 1])
              consider(
                newSeat(id, { x: p.x + (dx * (b.w - w)) / 2, y: p.y }, w, h, b.id, edge),
                penalty + bias + (ideal ? 65 : 27) + (b.fold ? 260 : 0),
              )
          }
        }
      }
      if (score < penalty + 108) break
      const ref =
        ideal ||
        (preferred
          ? center(preferred)
          : { x: d.width * { cat: 0.26, panda: 0.5, bot: 0.74 }[id], y: d.height * 0.77 })
      // Try spaces between/under components, as well as the screen edges.
      const xs = [ref.x, d.width * 0.5, d.width * 0.26, d.width * 0.74, w / 2 + 8, d.width - w / 2 - 8]
      const ys = [ref.y, d.height - h / 2 - 10, d.height * 0.52, d.height * 0.77, h / 2 + 10]
      const tryGap = (x: number, y: number) =>
        consider(newSeat(id, { x, y }, w, h), penalty + 129 + metric({ x, y }, ref) * 0.19)
      for (const x of xs) for (const y of ys) tryGap(x, y)
      for (const b of tiles) {
        if (score <= penalty + 130) break
        for (const x of [b.x - w / 2 - 7, b.x + b.w + w / 2 + 7])
          for (const y of [ref.y, b.y + h / 2, b.y + b.h - h / 2]) tryGap(x, y)
      }
      if (chosen && score < penalty + 205) break
    }
    // Dense grids have no background strip. Use the title's decorative icon slot.
    if (!chosen) {
      const titleOrder = order
        .slice()
        .sort(
          (a, b) =>
            Number(result.some((s) => s.mini && s.tile === a.id)) -
            Number(result.some((s) => s.mini && s.tile === b.id)),
        )
      for (const b of titleOrder) {
        if (b.w < 110 || b.h < 40) continue
        const index = result.filter((s) => s.mini && s.tile === b.id).length
        const buttons = b.kind === 'files' && !b.fold ? (b.w <= 230 ? 101 : 125) : b.w <= 230 ? 57 : 73
        if (b.w < 17 + (index + 1) * 34 + buttons + 20) continue
        const s: Seat = { id, x: b.x + 13 + index * 34, y: b.y + 9, w: 30, h: 25, mini: true, tile: b.id }
        if (
          fits(s, d) &&
          !reserved.some((r) => crosses(s, r, 3)) &&
          !result.some((r) => crosses(s, r, 3)) &&
          !tiles.slice(tiles.indexOf(b) + 1).some((r) => crosses(s, r))
        ) {
          chosen = s
          break
        }
      }
    }
    if (chosen) result.push(chosen)
  }
  return result.sort((a, b) => settings.members.indexOf(a.id) - settings.members.indexOf(b.id))
}
export function homeAt(
  pt: Point,
  size: Pick<Seat, 'w' | 'h'>,
  tiles: Ledge[],
  d: Field,
  precise = false,
): Perch {
  const home: Perch = { x: restrict(pt.x / d.width, 0, 1), y: restrict(pt.y / d.height, 0, 1) }
  if (precise) return home
  let best = Math.max(34, size.h * 0.67)
  for (const b of tiles) {
    const inside = pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h
    for (const edge of edges) {
      const p = edgePoint(b, edge, size.w, size.h)
      if (p.x < size.w / 2 || p.x > d.width - size.w / 2 || p.y < size.h / 2 || p.y > d.height - size.h / 2)
        continue
      const cost = inside && edge === 'top' ? -1 : metric(pt, p)
      if (cost < best) {
        home.tile = b.id
        home.edge = edge
        best = cost
      }
    }
  }
  return home
}
export const poster = { width: 1600, height: 900 }
export function previewSeats(pets: PetSettings | undefined, panels: Panel[]) {
  const blocks = panels.map((p) => {
    const b = pixels(p, poster)
    return { ...b, h: p.collapsed ? 54 : b.h, id: p.id, kind: p.kind, fold: p.collapsed }
  })
  return seatsFor(pets, blocks, poster)
}
// Two strips per body. These same extents
// are used by SetWindowRgn (Windows) and the mouse tracker (macOS).
export function petRegions(seats: Seat[]): Box[] {
  return seats
    .filter((s) => !s.mini)
    .flatMap((s) => {
      const y = Math.max(0, s.y - 4),
        b = s.y + s.h
      const x = Math.max(0, s.x - 2),
        width = s.w + 4
      const cut = Math.round(s.h * 0.4),
        inseam = Math.round(width * 0.07)
      return [
        { x: x + inseam, y, w: width - 2 * inseam, h: cut + 5 },
        { x, y: y + cut + 4, w: width, h: b - y - cut + 2 },
      ]
    })
}
export function flightStyle(from: Box, to: Box, blocks: Box[]) {
  const a = center(from),
    b = center(to),
    dist = metric(a, b)
  const lift = Math.max(0, Math.min(33, Math.min(from.y, to.y) - 6, dist * 0.18))
  const dx = from.x - to.x,
    dy = from.y - to.y
  if (dist < 1.1 && Math.abs(from.h - to.h) < 1.1) return
  const path = (t: number) => ({
    x: from.x - dx * t,
    y: from.y - dy * t - 4 * lift * t * (1 - t),
    w: to.w,
    h: to.h,
  })
  // A long path crossing a widget fades through instead of sweeping across controls.
  const fade = dist > 600 || [0.2, 0.38, 0.52, 0.7, 0.85].some((t) => blocks.some((r) => crosses(path(t), r)))
  if (fade)
    return {
      duration: 300,
      frames: [
        { transform: 'translate(' + dx + 'px,' + dy + 'px)', opacity: 1 },
        { transform: 'translate(' + dx + 'px,' + (dy + 4) + 'px) scale(.94)', opacity: 0, offset: 0.4 },
        { transform: 'translateY(-5px) scale(.96)', opacity: 0, offset: 0.42 },
        { transform: 'none', opacity: 1 },
      ] as Keyframe[],
    }
  const frames: Keyframe[] = []
  for (let i = 0; i <= 22; i++) {
    const t = i / 22,
      u = t * t * (3 - 2 * t),
      p = path(u),
      tilt = Math.sign(-dx) * 4 * Math.sin(2 * Math.PI * t)
    frames.push({
      transform:
        'translate(' +
        (p.x - to.x) +
        'px,' +
        (p.y - to.y) +
        'px) rotate(' +
        tilt +
        'deg) scale(' +
        (from.w / to.w + (1 - from.w / to.w) * u) +
        ',' +
        (from.h / to.h + (1 - from.h / to.h) * u + 0.028 * Math.sin(Math.PI * t)) +
        ')',
      offset: t,
    })
  }
  return { duration: restrict(225 + dist * 0.53, 255, 520), frames }
}
