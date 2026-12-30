import { shallowRef, watch, type Ref } from 'vue'
import type { Box, Theme } from './model'
import { finishFor } from './themes'

type Size = { width: number; height: number }
type LandscapeSource = { element: HTMLElement | undefined; image: string }

// One small, screen-aligned wallpaper sample, shared by every unobstructed tile.
// A Gaussian blur attenuates high frequencies. Keep about six pixels per sigma
// and bound the texture even on large, high-DPI or very wide displays.
export function sampleSize({ width, height }: Size, blur: number) {
  const factor = Math.min(
    1,
    6 / Math.max(1, blur),
    768 / Math.max(width, height),
    Math.sqrt(196608 / (width * height)),
  )
  return { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) }
}

export function cover(source: Size, target: Size): Box {
  const fit = Math.max(target.width / source.width, target.height / source.height)
  const w = source.width * fit,
    h = source.height * fit
  return { x: (target.width - w) / 2, y: (target.height - h) / 2, w, h }
}

// Backdrop filters also sample lower tiles. Keep the live effect where a
// wallpaper-only sample would hide the item underneath.
export function overlapping(boxes: { id: string; rect: Box }[]) {
  const blocked = new Set<string>()
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i].rect
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j].rect
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        blocked.add(boxes[i].id)
        blocked.add(boxes[j].id)
      }
    }
  }
  return blocked
}

async function wallpaperSource(root: HTMLElement, theme: Theme, small: Size) {
  const photo = root.querySelector('img')
  if (photo) {
    await photo.decode()
    return photo
  }
  const svg = root.querySelector('svg')?.cloneNode(true) as SVGSVGElement | undefined
  if (!svg) return
  // Only our bundled illustration is serialized. Never include the board,
  // filenames, widget text or any part of the operating system desktop.
  svg.setAttribute('width', String(small.width))
  svg.setAttribute('height', String(small.height))
  for (const key of ['sky', 'haze', 'horizon', 'peak', 'foot'] as const)
    svg.style.setProperty('--' + key, theme[key])
  const src = new Image()
  src.src =
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await src.decode()
  return src
}

function buffer(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return el
}

async function frostMap(root: HTMLElement, theme: Theme, size: Size, cancelled: () => boolean) {
  const small = sampleSize(size, theme.blur)
  const { width: w, height: h } = small
  const sigma = (theme.blur * w) / size.width
  const pad = Math.ceil(3 * sigma) + 1
  const out = buffer(w, h)
  const ctx = out.getContext('2d')
  if (!ctx || !('filter' in ctx)) return
  const src = await wallpaperSource(root, theme, small)
  if (cancelled() || !src || !src.naturalWidth || !src.naturalHeight) return
  const source = buffer(w + 2 * pad, h + 2 * pad)
  const painter = source.getContext('2d')
  if (!painter) return
  try {
    const r = cover({ width: src.naturalWidth, height: src.naturalHeight }, small)
    painter.fillStyle = theme.sky
    painter.fillRect(0, 0, source.width, source.height)
    painter.drawImage(src, pad + r.x, pad + r.y, r.w, r.h)
    // Clamp all four edges before filtering so panels against a screen edge
    // stay opaque and do not develop a dark fringe.
    painter.drawImage(source, pad, pad, 1, h, 0, pad, pad, h)
    painter.drawImage(source, pad + w - 1, pad, 1, h, pad + w, pad, pad, h)
    painter.drawImage(source, 0, pad, source.width, 1, 0, 0, source.width, pad)
    painter.drawImage(source, 0, pad + h - 1, source.width, 1, 0, pad + h, source.width, pad)
    const sat = getComputedStyle(root.parentElement!).getPropertyValue('--saturation').trim()
    ctx.filter = 'blur(' + sigma + 'px) saturate(' + sat + ')'
    if (ctx.filter === 'none') return
    ctx.drawImage(source, -pad, -pad)
    const url = out.toDataURL('image/png')
    if (url.startsWith('data:image/png;')) return 'url("' + url + '")'
  } finally {
    source.width = out.width = 0
  }
}

export function useFrostMap(
  landscape: Ref<LandscapeSource | undefined>,
  theme: Ref<Theme>,
  size: Ref<Size>,
  enabled: () => boolean,
) {
  const map = shallowRef('')
  watch(
    [
      () => landscape.value?.element,
      () => landscape.value?.image,
      () => {
        const t = theme.value
        return enabled() && t.blur > 0
          ? [
              t.art,
              t.image,
              t.sky,
              t.haze,
              t.horizon,
              t.peak,
              t.foot,
              finishFor(t),
              t.blur,
              size.value.width,
              size.value.height,
            ].join('|')
          : ''
      },
    ],
    ([root, , key], _, invalidate) => {
      map.value = ''
      if (!root || !key || size.value.width < 2 || size.value.height < 2) return
      let cancelled = false
      const timer = window.setTimeout(async () => {
        try {
          const image = await frostMap(root, theme.value, size.value, () => cancelled)
          if (!cancelled && image) map.value = image
        } catch {
          // Keep live glass when an engine cannot decode a source or filter a canvas.
        }
      }, 90)
      invalidate(() => {
        cancelled = true
        window.clearTimeout(timer)
      })
    },
    { flush: 'post', immediate: true },
  )
  return map
}
