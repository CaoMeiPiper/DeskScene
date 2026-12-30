import type { PetKind } from '../model'
import type { Pose } from './choreography'

const TAU = Math.PI * 2
const trim = (n: number) => Math.round(n * 1000) / 1000
const translation = (x: number, y: number) => 'translate(' + trim(x) + 'px,' + trim(y) + 'px)'
const rotate = (n: number) => ' rotate(' + trim(n) + 'deg)'
const scale = (x: number, y: number) => ' scale(' + trim(x) + ',' + trim(y) + ')'

// One cycle includes a planted phase and an airborne return. The horizontal
// slope during contact is the negative of the body's forward displacement.
export function pawCycle(phase: number, stride: number) {
  const t = phase - Math.floor(phase),
    stance = 0.56
  if (t <= stance) return { x: (stance * 0.5 - t) * stride, y: 0, turn: 0 }
  const u = (t - stance) / (1 - stance)
  const swing = u - Math.sin(TAU * u) / TAU
  const lift = Math.sin(Math.PI * u) ** 2
  return {
    x: (swing - (t - stance) - stance / 2) * stride,
    y: -lift * 12.2,
    turn: Math.sin(TAU * u) * -14 * Math.sign(stride),
  }
}
export interface Joint {
  curve: string
  x: number
  y: number
  angle: number
}
export function rigFor(id: PetKind, p: Pose, pixel = false) {
  const bot = id === 'bot',
    panda = id === 'panda'
  const f = p.face,
    d = Math.sign(f),
    speed = p.speed,
    air = p.air,
    bend = p.bend
  const sway = Math.sin(p.phase * TAU) * speed
  const bounce = Math.cos(p.phase * TAU * 2) * speed
  const offset = bot ? 0 : sway * (panda ? 2.8 : 1.36)
  const stretch = Math.abs(f) * 0.04
  const yaw = f * (bot ? 4 : panda ? 7.2 : 9.4)
  const lean = f * p.lean
  const bodyX = f * (bot ? 0 : 5.2) * speed + offset + lean * 6
  const bodyY = bot ? -7 * speed - 1.2 * sway + 3 * bend : -9 * speed - 2.35 * bounce + 4 * bend - 2 * air
  const shift = bot ? 0 : 8.5 * f * speed
  const bobTilt = bot ? -sway * 2 : sway * (panda ? 2.5 : 1.4)
  const quantize = (v: number) => (pixel ? Math.round(v / 2) * 2 : v)
  const front: Joint[] = [],
    rear: Joint[] = []
  // Bind each transform directly to its joint. Inheriting changing CSS
  // properties from the SVG root invalidates all descendants on each frame.
  const style = {
    pose: {
      transform: rotate(p.pitch) + scale(1 + 0.058 * bend - 0.041 * air, 1 - 0.094 * bend + 0.055 * air),
    },
    body: { transform: translation(quantize(bodyX), quantize(bodyY)) + rotate(bobTilt) },
    head: {
      transform:
        translation(quantize(yaw + lean * 9), quantize(-0.5 * bodyY - 1.6 * air + 3 * p.lean)) +
        rotate(-0.45 * p.pitch - 0.72 * bobTilt) +
        scale(1 - stretch, 1),
    },
    eyes: { transform: translation(quantize(p.lookX * 1.45), quantize(p.lookY)) },
    open: { opacity: 1 - p.eyes },
    asleep: { opacity: p.eyes },
    shadow: {
      transform: translation(0, p.lift) + scale(1 - 0.44 * air - 0.08 * speed + 0.063 * bend, 1 - 0.52 * air),
      opacity: Math.max(0, 1 - air * 2.25),
    },
    tail: {
      transform: scale(1 - 2 * Math.max(0, f), 1) + rotate(-3 - 8 * speed + 9 * sway - 10 * air + bend * 8),
    },
    sensor: { transform: rotate(-p.pitch * 1.9 + sway * 3) },
    jet: { opacity: Math.min(1, speed + air) },
    paws: [] as { transform: string }[],
    pads: [] as { opacity: number }[],
  }
  for (let i = 0; i < 2; i++) {
    const sign = i ? 1 : -1,
      reaching = sign === d ? p.reach : 0
    const paw = pawCycle(p.phase + i * 0.5, p.stride * 128)
    let dx = shift + paw.x * speed + sign * (4 * air) + f * 6 * air
    let dy = paw.y * speed - air * (sign === d ? 14 : 7) + bend * 1.6
    let spin = paw.turn * speed - sign * air * 16
    if (bot) {
      dx = -8 * f * speed + sign * (4 * air)
      dy = -speed * 3 + sign * sway * 2.8 - 6 * air
      spin = sign * (air * 38 + speed * 14) - f * 24 * speed
    }
    {
      const ox = bot ? (i ? 116 : 39) : i ? 98 : 51
      const oy = bot ? 100 : 116
      dx += sign * reaching * (bot ? 36 : i ? 55 : 48)
      dy -= reaching * (bot ? 34 : 49)
      spin += reaching * sign * 19
      const x = ox + dx,
        y = oy + dy
      const sx = bodyX + (bot ? (i ? 108 : 46) : i ? 98 : 51)
      const sy = bodyY + (bot ? 96 : 99)
      const curve =
        'M' +
        trim(sx) +
        ' ' +
        trim(sy) +
        ' Q' +
        trim((x + sx) / 2 + sign * (bot ? 2 : 4)) +
        ' ' +
        trim((y + sy) / 2 + (bot ? 4 : 1)) +
        ' ' +
        trim(x) +
        ' ' +
        trim(y)
      front.push({ curve, x, y, angle: spin })
    }
    if (bot) {
      // Robot hand groups have an existing rotated coordinate system.
      const r = pixel ? 0 : (sign * 24 * Math.PI) / 180
      const x = dx - bodyX,
        y = dy - bodyY
      dx = x * Math.cos(r) - y * Math.sin(r)
      dy = x * Math.sin(r) + y * Math.cos(r)
    }
    style.paws.push({ transform: translation(quantize(dx), quantize(dy)) + rotate(spin) })
    style.pads.push({ opacity: reaching })
    if (!bot) {
      const hind = pawCycle(p.phase + i * 0.5 + 0.61, p.stride * 128)
      const base = 75 + sign * 14 - f * 26
      const x = base + hind.x * speed,
        y = 116 + hind.y * speed
      const curve =
        'M' +
        trim(75 + sign * 13 - f * 19 + offset) +
        ' 95 Q' +
        trim(base - f * 7) +
        ' 106 ' +
        trim(x) +
        ' ' +
        trim(y)
      rear.push({ curve, x, y, angle: hind.turn * speed })
    }
  }
  return { style, front, rear, opacity: Math.min(1, speed * 2), reach: Math.min(1, p.reach * 2) }
}
