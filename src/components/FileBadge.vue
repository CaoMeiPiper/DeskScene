<script lang="ts">
const iconCache = new Map<string, Promise<string>>()
let running = 0
const queue: (() => void)[] = []
async function readImage(source: string, item: Item) {
  const key = source + '|' + item.id + '|' + item.modified
  if (iconCache.has(key)) return iconCache.get(key)!
  const promise = (async () => {
    if (running >= 4) await new Promise<void>((r) => queue.push(r))
    running++
    try {
      const binary = await api.file<string>(source, item.id, item.kind === 'app' ? 'icon' : 'preview')
      if (item.kind !== 'app') return binary
      const pixels = Uint8ClampedArray.from(atob(binary), (s) => s.charCodeAt(0))
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 96
      canvas.getContext('2d')?.putImageData(new ImageData(pixels, 96, 96), 0, 0)
      return canvas.toDataURL('image/png')
    } catch {
      return ''
    } finally {
      running--
      queue.shift()?.()
    }
  })()
  if (iconCache.size > 72) iconCache.delete(iconCache.keys().next().value!)
  iconCache.set(key, promise)
  return promise
}
</script>
<script setup lang="ts">
import { computed, ref, watch, onUnmounted, onMounted } from 'vue'
import { api, native } from '../bridge'
import type { Item, Theme } from '../model'
import { BookOpen, Compass, SquareTerminal, CalendarDays, Image as PhotoIcon, Calculator } from '@lucide/vue'
import { itemIcons } from '../icons'
const props = defineProps<{ item: Item; theme: Theme; source: string; preview: boolean }>()
const root = ref<HTMLSpanElement>(),
  shown = ref(false),
  src = ref('')
const pack = computed(() => props.theme.iconPack?.[props.item.kind])
const sampleIcons = [BookOpen, Compass, SquareTerminal, CalendarDays, PhotoIcon, Calculator]
const sampleColors = ['#c89120', '#1787ce', '#243047', '#df534c', '#208c73', '#687088']
const demoIndex = computed(() =>
  !native && /^app[0-5]$/.test(props.item.id) ? Number(props.item.id.slice(-1)) : -1,
)
const paint = computed(
  () =>
    ({
      folder: '#479aea',
      audio: '#cf5484',
      video: '#9166de',
      archive: '#ad77bd',
      image: '#47a681',
      document: '#4b80d2',
      code: '#328980',
      app: '#467ad1',
      other: '#748498',
      all: '#958281',
    })[props.item.kind],
)
const tint = computed(() =>
  props.theme.icons === 'mono'
    ? 'currentColor'
    : props.item.ext === 'pdf'
      ? '#e15c64'
      : /xlsx|csv|xls/.test(props.item.ext)
        ? '#319b72'
        : sampleColors[demoIndex.value] || paint.value,
)
let observer: IntersectionObserver
onMounted(() => {
  observer = new IntersectionObserver((e) => {
    if (e[0].isIntersecting) {
      shown.value = true
      observer.disconnect()
    }
  })
  if (root.value) observer.observe(root.value)
})
onUnmounted(() => observer?.disconnect())
watch(
  () => [shown.value, props.item.id, props.item.modified, props.theme.icons, props.preview, props.source],
  async (_, __, cancel) => {
    let ignore = false
    cancel(() => (ignore = true))
    src.value = ''
    const file = props.item
    const allowed =
      (file.kind === 'app' && props.theme.icons === 'soft') ||
      (props.preview &&
        file.kind === 'image' &&
        file.size < 1200_000 &&
        /^(jpeg|jpg|png|webp)$/.test(file.ext))
    if (!native || !shown.value || pack.value || file.missing || !allowed) return
    const image = await readImage(props.source, file)
    if (!ignore) src.value = image
  },
  { immediate: true },
)
</script>
<template>
  <span
    ref="root"
    class="badge-file"
    :class="[theme.icons, item.kind, { missing: item.missing }]"
    :style="{ color: tint }"
  >
    <img v-if="pack || src" :src="pack || src" alt="" draggable="false" />
    <svg v-else-if="theme.icons === 'soft' && item.kind === 'folder'" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="currentColor" d="M2 11Q2 6 7 6H19L24 11H41Q46 11 46 16V37Q46 42 41 42H7Q2 42 2 37Z" />
      <rect x="5" y="13" width="38" height="22" rx="3" fill="#fff" />
      <rect x="1" y="16" width="46" height="27" rx="4" fill="currentColor" />
      <path d="M5 16H43Q47 16 47 20V28L1 35V20Q1 16 5 16Z" fill="#fff" opacity=".2" />
    </svg>
    <svg
      v-else-if="theme.icons === 'soft' && ['archive', 'code', 'document', 'other'].includes(item.kind)"
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <path fill="#fff" d="M7 6Q7 2 11 2H29L41 14V42Q41 46 37 46H11Q7 46 7 42Z" />
      <path fill="#dfe4ed" d="M29 2L41 14H32Q29 14 29 11Z" />
      <rect x="3" y="21" width="37" height="16" rx="4" fill="currentColor" />
      <text
        x="21.5"
        y="32.5"
        fill="#fff"
        text-anchor="middle"
        font-family="Arial"
        font-size="10"
        font-weight="700"
      >
        {{ (item.ext || 'FILE').slice(0, 4).toUpperCase() }}
      </text>
    </svg>
    <span v-else class="badge-glyph">
      <component
        :is="sampleIcons[demoIndex] || itemIcons[item.kind]"
        :stroke-width="theme.icons === 'pixel' ? 2.7 : 1.75"
      />
    </span>
  </span>
</template>
<style scoped>
.badge-file {
  width: var(--icon-size);
  height: var(--icon-size);
  display: grid;
  place-content: stretch;
  flex: none;
  filter: drop-shadow(0 2px 3px #08122520);
}
.badge-file img,
.badge-file svg,
.badge-glyph {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  min-height: 0;
  min-width: 0;
}
.badge-glyph {
  padding: 9%;
}
.soft .badge-glyph,
.pixel .badge-glyph {
  background: currentColor;
  border-radius: 26%;
  padding: 18%;
  box-shadow: inset 0 1px 2px #fff7;
}
.badge-file .badge-glyph svg {
  width: 100%;
  height: 100%;
}
.soft .badge-glyph {
  background: linear-gradient(148deg, #ffffff39, transparent 55%, #0d19301f), currentColor;
  box-shadow:
    inset 0 1.5px 1.5px #ffffff95,
    inset 0 -1px 1px #0916371a;
}
.soft img {
  border-radius: 18%;
}
.soft .badge-glyph svg,
.pixel .badge-glyph svg {
  color: #fff;
}
.pixel .badge-glyph {
  border-radius: 0;
  box-shadow:
    inset 3px 3px #fff5,
    inset -3px -3px #0004;
}
.missing {
  opacity: 0.5;
}
</style>
