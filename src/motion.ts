import { nextTick, onBeforeUnmount, watch, type Ref } from 'vue'
import type { Box } from './model'
import { pixels } from './geometry'

type Tile = Box & { id: string; collapsed: boolean; locked: boolean }
type Frame = { width: number; height: number }
type MoveOptions = {
  canvas: Ref<HTMLElement | undefined>
  tiles: () => Tile[]
  size: () => Frame
  enabled: () => boolean
  scene: () => string
}
const ease = 'cubic-bezier(.2,.85,.23,1)'
export function reduced() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
// Only animate the contents. Pointer capture, resize handles and native hit regions
// stay in the final layout, and live pointer updates are never eased.
export function useReflow({ canvas, tiles, size, enabled, scene }: MoveOptions) {
  const running = new Map<string, Animation>()
  let skip = '',
    generation = 0
  function stop(id: string) {
    running.get(id)?.cancel()
    running.delete(id)
  }
  function cancel() {
    generation++
    running.forEach((a) => a.cancel())
    running.clear()
  }
  onBeforeUnmount(cancel)
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  media.addEventListener('change', cancel)
  onBeforeUnmount(() => media.removeEventListener('change', cancel))
  watch(enabled, (ok) => {
    if (!ok) cancel()
  })
  watch(
    () => ({
      key: scene(),
      rects: tiles().map((t) => ({
        id: t.id,
        fold: t.collapsed,
        locked: t.locked,
        x: t.x,
        y: t.y,
        w: t.w,
        h: t.h,
      })),
    }),
    async (current, last) => {
      const held = skip
      skip = ''
      if (!enabled() || reduced()) {
        cancel()
        return
      }
      const revision = ++generation
      const changedScene = current.key !== last.key
      const previous = new Map(last.rects.map((t) => [t.id, t]))
      const next = new Map(current.rects.map((t) => [t.id, t]))
      // Locking a tile during an undo must also settle the old hit targets.
      for (const id of running.keys()) {
        if (!next.has(id) || next.get(id)?.locked !== previous.get(id)?.locked) stop(id)
      }
      // If undo, redo or a second fold arrives mid-flight, continue from the
      // current painted rectangle. Reading here avoids a jump to the old target.
      const live = new Map<string, Box>()
      if (running.size && canvas.value && !changedScene) {
        const rect = canvas.value.getBoundingClientRect()
        const scale = rect.width / size().width
        if (scale > 0)
          for (const [id, animation] of running) {
            const a = previous.get(id),
              b = next.get(id)
            if (!a || !b || (a.fold === b.fold && a.w === b.w && a.h === b.h && a.x === b.x && a.y === b.y))
              continue
            const el = (animation.effect as KeyframeEffect).target
            if (!el) continue
            const frame = el.getBoundingClientRect()
            live.set(id, {
              x: (frame.left - rect.left) / scale,
              y: (frame.top - rect.top) / scale,
              w: frame.width / scale,
              h: frame.height / scale,
            })
          }
      }
      await nextTick()
      if (!canvas.value || revision !== generation || !enabled() || reduced()) return
      const dimensions = size()
      if (dimensions.width < 2) return
      for (const tile of canvas.value.querySelectorAll<HTMLElement>('[data-panel]')) {
        const id = tile.dataset.panel!
        const layer = tile.querySelector<HTMLElement>('.glass-body'),
          b = next.get(id)
        if (!layer || !b || id === held) continue
        const a = previous.get(id)
        let frames: Keyframe[]
        if (!a || changedScene) {
          frames = [
            { opacity: 0, transform: 'translateY(7px) scale(.99)' },
            { opacity: 1, transform: 'none' },
          ]
        } else {
          const x = live.get(id) || pixels(a, dimensions),
            y = pixels(b, dimensions)
          if (a.fold && !live.has(id)) x.h = 44
          if (b.fold) y.h = 44
          if (
            Math.abs(x.x - y.x) < 0.2 &&
            Math.abs(x.y - y.y) < 0.2 &&
            Math.abs(x.w - y.w) < 0.2 &&
            Math.abs(x.h - y.h) < 0.2
          ) {
            if (live.has(id)) stop(id)
            continue
          }
          frames = between(x, y)
        }
        play(id, layer, frames, a && a.fold !== b.fold ? 220 : 300)
      }
    },
  )
  function between(x: Box, y: Box): Keyframe[] {
    const start: Keyframe = { transform: 'translate(' + (x.x - y.x) + 'px,' + (x.y - y.y) + 'px)' }
    const end: Keyframe = { transform: 'none' }
    if (x.w !== y.w) {
      start.width = x.w + 'px'
      end.width = y.w + 'px'
    }
    if (x.h !== y.h) {
      start.height = x.h + 'px'
      end.height = y.h + 'px'
    }
    return [start, end]
  }
  function play(id: string, layer: HTMLElement, frames: Keyframe[], duration: number) {
    stop(id)
    const effect = layer.animate(frames, { duration, easing: ease })
    // Align the first frame with the painted rectangle we just measured.
    // Otherwise a fast reverse can run before the first tick on a busy WebView.
    if (document.timeline.currentTime != null) effect.startTime = document.timeline.currentTime
    running.set(id, effect)
    effect.onfinish = () => {
      if (running.get(id) === effect) running.delete(id)
    }
  }
  return {
    interrupt: stop,
    async revert(id: string, start: Box, end: Box) {
      const revision = generation
      await nextTick()
      if (revision !== generation || !enabled() || reduced() || !canvas.value) return
      const tile = Array.from(canvas.value.querySelectorAll<HTMLElement>('[data-panel]')).find(
        (n) => n.dataset.panel === id,
      )
      const layer = tile?.querySelector<HTMLElement>('.glass-body')
      if (layer) play(id, layer, between(start, end), 240)
    },
    released(id: string) {
      skip = id
      void nextTick(() => {
        if (skip === id) skip = ''
      })
    },
  }
}

type Guide = { axis: 'x' | 'y'; at: number; begin: number; end: number }
// Align a center to its actual reference even for odd tile widths.
export function alignmentGuides(active: Box, peers: Box[], screen: Frame, handle: string) {
  const result: Guide[] = []
  for (const axis of ['x', 'y'] as const) {
    const vertical = axis === 'x',
      other = vertical ? 'y' : 'x',
      span = vertical ? 'w' : 'h',
      otherSpan = vertical ? 'h' : 'w'
    const extent = vertical ? screen.width : screen.height
    const extentAcross = vertical ? screen.height : screen.width
    const start = active[axis],
      end = start + active[span]
    const checks =
      handle === 'move'
        ? [start, end, (start + end) * 0.5]
        : handle.includes(vertical ? 'w' : 'n')
          ? [start]
          : handle.includes(vertical ? 'e' : 's')
            ? [end]
            : []
    for (const at of checks) {
      if (at < 1 || at >= extent - 1) continue
      const center = Math.abs(at - extent / 2) <= 0.5
      const aligned = peers.filter(
        (b) => Math.abs(b[axis] - at) <= 0.5 || Math.abs(b[axis] + b[span] - at) <= 0.5,
      )
      if (!center && !aligned.length) continue
      const combined = [active, ...aligned]
      const begin = center ? 0 : Math.max(0, Math.min(...combined.map((b) => b[other])) - 15)
      const finish = center
        ? extentAcross
        : Math.min(extentAcross, Math.max(...combined.map((b) => b[other] + b[otherSpan])) + 15)
      const reference = center
        ? extent / 2
        : Math.abs(aligned[0][axis] - at) <= 0.5
          ? aligned[0][axis]
          : aligned[0][axis] + aligned[0][span]
      result.push({ axis, at: Math.round(reference), begin, end: finish })
      break
    }
  }
  return result
}

// Split a line at each widget interior. Leave the aligned edges intact, and
// leave a narrow air gap before and after intersecting glass or translucent text.
export function visibleSegments(g: Guide, blocks: Box[]) {
  const vertical = g.axis === 'x'
  const cuts = blocks
    .filter((b) => (vertical ? b.x < g.at && g.at < b.x + b.w : b.y < g.at && g.at < b.y + b.h))
    .map((b) => (vertical ? [b.y - 6, b.y + b.h + 6] : [b.x - 6, b.x + b.w + 6]))
    .sort(([a], [b]) => a - b)
  const parts: { begin: number; end: number }[] = []
  let cursor = g.begin
  for (const [start, end] of cuts) {
    if (cursor >= g.end || start >= g.end) break
    if (start - cursor >= 6) parts.push({ begin: cursor, end: start })
    cursor = Math.max(cursor, end)
  }
  if (g.end - cursor >= 6) parts.push({ begin: cursor, end: g.end })
  return parts
}

// Try the right corner and the lower middle before falling back to the top.
// Only committed positions participate so the button never chases the pointer.
export function editDock(blocks: Box[], frame: Frame) {
  const w = 108,
    h = 32,
    margin = 12
  const xs = [frame.width - w - margin, Math.round((frame.width - w) / 2), margin]
  const ys = [frame.height - h - margin, margin]
  for (const y of ys)
    for (const x of xs) {
      if (
        blocks.every((b) => b.x + b.w + 6 <= x || x + w + 6 <= b.x || b.y + b.h + 6 <= y || y + h + 6 <= b.y)
      )
        return { x, y, w, h }
    }
  return { x: Math.max(0, frame.width - h - 7), y: Math.max(0, frame.height - h - 7), w: h, h }
}
