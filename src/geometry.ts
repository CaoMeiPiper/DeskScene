import {
  restrict,
  type Box,
  type Display,
  type Panel,
  type Placement,
  type WindowInfo,
  type IconPoint,
} from './model'
export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export type Arrangement = 'grid' | 'sides' | 'rows' | 'column' | 'cascade' | 'masonry'
export const placements: Record<string, Box[]> = {
  左右平分: [
    { x: 0, y: 0, w: 0.5, h: 1 },
    { x: 0.5, y: 0, w: 0.5, h: 1 },
  ],
  主副分屏: [
    { x: 0, y: 0, w: 0.63, h: 1 },
    { x: 0.63, y: 0, w: 0.37, h: 1 },
  ],
  开发三窗: [
    { x: 0, y: 0, w: 0.6, h: 1 },
    { x: 0.6, y: 0, w: 0.4, h: 0.6 },
    { x: 0.6, y: 0.6, w: 0.4, h: 0.4 },
  ],
  垂直三列: [
    { x: 0, y: 0, w: 1 / 3, h: 1 },
    { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
    { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
  ],
  上下分屏: [
    { x: 0, y: 0, w: 1, h: 0.5 },
    { x: 0, y: 0.5, w: 1, h: 0.5 },
  ],
  四宫格: [0, 1, 2, 3].map((n) => ({ x: (n % 2) * 0.5, y: Math.floor(n / 2) * 0.5, w: 0.5, h: 0.5 })),
  居中专注: [{ x: 0.14, y: 0.06, w: 0.72, h: 0.88 }],
  最大化: [{ x: 0, y: 0, w: 1, h: 1 }],
}
export function boundBox(b: Box, minW = 0.06, minH = 0.048): Box {
  const w = restrict(b.w, minW, 1),
    h = restrict(b.h, minH, 1)
  return { x: restrict(b.x, 0, 1 - w), y: restrict(b.y, 0, 1 - h), w, h }
}
export function pixels(b: Box, s: { width: number; height: number }, gap = 0): Box {
  const x = Math.round(b.x * s.width) + gap,
    y = Math.round(b.y * s.height) + gap
  return {
    x,
    y,
    w: Math.max(1, Math.round((b.x + b.w) * s.width) - gap - x),
    h: Math.max(1, Math.round((b.y + b.h) * s.height) - gap - y),
  }
}
export function drag(
  b: Box,
  dx: number,
  dy: number,
  handle: Handle,
  screen: { width: number; height: number },
  snap: number,
  neighbors: Box[],
  minimum = [148, 94],
): Box {
  const { width: w, height: h } = screen,
    base = pixels(b, screen)
  const minW = Math.min(minimum[0], w),
    minH = Math.min(minimum[1], h)
  const horizontal = neighbors.flatMap((n) => [n.x * w, (n.x + n.w) * w]),
    vertical = neighbors.flatMap((n) => [n.y * h, (n.y + n.h) * h])
  function magnet(value: number, length: number, peers: number[], span = 0) {
    if (!snap) return Math.round(value)
    let near = Infinity,
      winning = Math.round(value / snap) * snap
    for (const v of [0, length, length / 2, ...peers]) {
      for (const target of [v, v - span, v - span / 2]) {
        const d = Math.abs(value - target)
        if (d <= Math.min(9, snap * 0.55) && d < near) {
          near = d
          winning = target
        }
      }
    }
    return Math.round(winning)
  }
  let { x, y, w: ww, h: hh } = base
  if (handle === 'move') {
    x = magnet(x + dx, w, horizontal, ww)
    y = magnet(y + dy, h, vertical, hh)
  } else {
    if (handle.includes('w')) {
      const end = x + ww
      x = restrict(magnet(x + dx, w, horizontal), 0, end - minW)
      ww = end - x
    }
    if (handle.includes('n')) {
      const end = y + hh
      y = restrict(magnet(y + dy, h, vertical), 0, end - minH)
      hh = end - y
    }
    if (handle.includes('e')) ww = restrict(magnet(x + ww + dx, w, horizontal) - x, minW, w - x)
    if (handle.includes('s')) hh = restrict(magnet(y + hh + dy, h, vertical) - y, minH, h - y)
  }
  return boundBox({ x: x / w, y: y / h, w: ww / w, h: hh / h }, minW / w, minH / h)
}
export function overlap(a: Box, b: Box) {
  return (
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  )
}
export function freeBox(panels: Panel[], wide: boolean = false): Box {
  let best: Box = { x: 0.035, y: 0.045, w: wide ? 0.31 : 0.238, h: wide ? 0.32 : 0.256 },
    score = Infinity
  for (let r = 0; r < 16; r++)
    for (let c = 0; c < 22; c++) {
      const b = { ...best, x: 0.025 + (c * (0.95 - best.w)) / 21, y: 0.035 + (r * (0.93 - best.h)) / 15 }
      const loss = panels.reduce((sum, a) => sum + overlap(b, a), 0)
      if (loss < score) {
        score = loss
        best = b
        if (loss === 0) return best
      }
    }
  return best
}
export function arrange(panels: Panel[], mode: Arrangement, display: Pick<Display, 'width' | 'height'>) {
  const items = panels.filter((p) => !p.locked),
    n = items.length
  if (!n) return
  const aspect = display.width / display.height,
    g = Math.min(0.018, 0.05 / Math.sqrt(n))
  const cols =
    mode === 'rows'
      ? Math.min(n, Math.max(1, Math.ceil(n / 2)))
      : mode === 'column'
        ? Math.ceil(n / 4)
        : mode === 'sides'
          ? Math.min(n, 2)
          : Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect * 0.78))))
  const heights = Array(cols).fill(0) as number[],
    buckets: Panel[][] = Array.from({ length: cols }, () => [])
  items.forEach((it, i) => {
    const col = mode === 'masonry' ? heights.indexOf(Math.min(...heights)) : i % cols
    heights[col] += it.h
    buckets[col].push(it)
  })
  if (mode === 'cascade') {
    items.forEach((it, i) =>
      Object.assign(it, {
        x: 0.06 + (0.51 * i) / n,
        y: 0.06 + (0.48 * i) / n,
        w: 0.37,
        h: 0.4,
        collapsed: false,
      }),
    )
    return
  }
  const reserved = panels.filter((p) => p.locked)
  const total = mode === 'column' ? Math.min(1, cols * 0.27) : 1
  buckets.forEach((list, c) => {
    let pos = g
    list.forEach((it) => {
      const sides = mode === 'sides',
        rows = list.length
      const h = (1 - g * (rows + 1)) * (mode === 'masonry' ? it.h / heights[c] : 1 / rows)
      const b = boundBox({
        x: sides ? (c === 0 ? g : 1 - g - 0.26) : g + (c * (total - g)) / cols,
        y: pos,
        w: sides ? 0.26 : (total - g) / cols - g,
        h,
      })
      pos += h + g
      if (reserved.some((r) => overlap(b, r) > 0.002)) {
        const alt = freeBox(reserved, true)
        if (
          reserved.reduce((t, r) => t + overlap(alt, r), 0) < reserved.reduce((t, r) => t + overlap(b, r), 0)
        )
          Object.assign(b, alt)
      }
      Object.assign(it, b, { collapsed: false })
      reserved.push(it)
    })
  })
}
// Both native window scanners skip frames smaller than 100 by 75. Use their
// units here so small windows survive a 5K capture and remain discoverable
// when the same scene is applied on a smaller screen.
const windowFloor = { w: 100, h: 75 }
function windowSlot(b: Box, screen: Display, gap = 0) {
  return boundBox(
    b,
    Math.min(1, (windowFloor.w + 2 * gap) / screen.width),
    Math.min(1, (windowFloor.h + 2 * gap) / screen.height),
  )
}
export function captureFrame(win: WindowInfo, display: Display): Box | null {
  const frame = win.frame
  const x = frame.x - display.x,
    y = frame.y - display.y
  const { width, height } = display
  if (x + frame.w / 2 < 0 || x + frame.w / 2 >= width || y + frame.h / 2 < 0 || y + frame.h / 2 >= height)
    return null
  return windowSlot({ x: x / width, y: y / height, w: frame.w / width, h: frame.h / height }, display)
}
export function planWindows(
  windows: WindowInfo[],
  placements: Placement[],
  screens: Display[],
  fallback = true,
) {
  const used = new Set<string>()
  const missing: string[] = []
  const moves = placements.flatMap((p) => {
    const display = screens.find((d) => d.id === p.monitor)
    const matches = windows.filter((w) => w.key === p.key)
    const target =
      matches.find((w) => w.id === p.targetId) ?? (fallback || !p.targetId ? matches[p.ordinal] : undefined)
    if (!target || !display || used.has(target.id)) {
      missing.push(p.app)
      return []
    }
    used.add(target.id)
    const gap = p.exact
      ? 0
      : Math.max(
          0,
          Math.min(
            5,
            Math.floor((display.width - windowFloor.w) / 2),
            Math.floor((display.height - windowFloor.h) / 2),
          ),
        )
    const b = pixels(windowSlot(p.slot, display, gap), display, gap)
    return [
      { ...target, maximized: p.maximized ?? false, frame: { ...b, x: b.x + display.x, y: b.y + display.y } },
    ]
  })
  return { missing, moves }
}
// A manual edit may involve a single icon. Never submit unchanged or missing
// entries to the operating system, including on restore.
export function changedIcons(target: IconPoint[], current: IconPoint[]) {
  const byId = new Map(current.map((p) => [p.id, p]))
  const next: IconPoint[] = []
  const before: IconPoint[] = []
  for (const pt of target) {
    const original = byId.get(pt.id)
    if (!original) continue
    byId.delete(pt.id)
    if (pt.x === original.x && pt.y === original.y) continue
    next.push({ ...pt })
    before.push({ ...original })
  }
  return { next, before }
}

export function iconGrid(n: number, d: Display, direction: 'left' | 'right' | 'top', step = 100) {
  const scale = d.scale || 1,
    padding = 58 * scale
  const w = d.width,
    h = d.height
  const a = Math.max(1, Math.floor((w - padding * 2) / (step * scale)) + 1)
  const b = Math.max(1, Math.floor((h - padding * 2) / (step * scale)) + 1)
  return Array.from({ length: Math.min(n, a * b) }, (_, i) => {
    const col = direction === 'top' ? i % a : Math.floor(i / b),
      row = direction === 'top' ? Math.floor(i / a) : i % b
    return {
      x:
        d.x +
        Math.round(direction === 'right' ? w - padding - col * step * scale : padding + col * step * scale),
      y: d.y + Math.round(padding + row * step * scale),
    }
  })
}
