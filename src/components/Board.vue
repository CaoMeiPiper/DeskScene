<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import {
  SlidersHorizontal,
  LockKeyhole,
  ChevronDown,
  ChevronUp,
  Layers3,
  GripHorizontal,
  Eye,
  PanelsTopLeft,
  PawPrint,
} from '@lucide/vue'
import { api, surface, native } from '../bridge'
import {
  dropInto,
  checkpoint,
  selectedId,
  select,
  problem,
  toast,
  tempMenu,
  attach,
  attempt,
  patch,
  previewOuting,
  notice,
} from '../studio'
import { type Display, type Scene, type Panel, type Prefs, type Box, type Item, type Theme } from '../model'
import { drag, type Handle, pixels, boundBox } from '../geometry'
import { applyLink, linkPlan } from '../references'
import { themeCSS, finishFor, darkPanel } from '../themes'
import { alignmentGuides, visibleSegments, editDock, useReflow } from '../motion'
import { widgetIcons } from '../icons'
import Landscape from './Landscape.vue'
import { overlapping, useFrostMap } from '../frost'
import Widget from './Widget.vue'
import FilePanel from './FilePanel.vue'
import PetLayer from '../pets/PetLayer.vue'
import { petRegions, seatsFor, riding, type Seat, type Ledge } from '../pets/perches'
import { cues, type PetMood } from '../pets/companions'
import type { Perch, PetKind } from '../model'

const props = defineProps<{ scene: Scene; monitor: Display; prefs: Prefs; zoom?: boolean; preview?: Theme }>()
const emit = defineEmits<{ moved: [] }>()
const root = ref<HTMLElement>(),
  canvas = ref<HTMLElement>()
const side = ref({ w: 0, h: 0 })
const available = computed(() => props.scene.layouts[props.monitor.id])
const panels = computed(() => available.value?.panels || [])
const theme = computed(() => props.preview || props.scene.theme)
type PanelDrag = {
  id: string
  point: number
  handle: Handle
  from: Box
  at: Box
  dx: number
  dy: number
  px: number
  py: number
  traveled: boolean
  snap: boolean
  riders: Seat[]
  startBox: Box
}
const moving = ref<PanelDrag | null>(null)
const hover = ref(''),
  hoverFile = ref(false)
const selectedMenu = ref('')
const handles: Handle[] = ['n', 's', 'w', 'e', 'nw', 'se', 'sw', 'ne']
const editable = computed(() => !surface && !props.zoom)
const size = computed(() => {
  if (surface) return { width: Math.max(1, side.value.w), height: Math.max(1, side.value.h) }
  const m = props.monitor
  return {
    width: Math.max(320, Math.round(m.width / m.scale)),
    height: Math.max(260, Math.round(m.height / m.scale)),
  }
})
const scale = computed(() =>
  surface ? 1 : Math.max(0.001, Math.min(side.value.w / size.value.width, side.value.h / size.value.height)),
)
const landscape = ref<InstanceType<typeof Landscape>>()
const stillGlass = computed(() => (surface || props.zoom) && props.prefs.energySaver)
const bareGlass = computed(() => surface && !props.scene.wallpaper && stillGlass.value)
const frost = useFrostMap(
  landscape,
  theme,
  size,
  () => !!stillGlass.value && !bareGlass.value && !props.scene.hidden && panels.value.length > 0,
)
const obscured = computed(() => overlapping(panels.value.map((p) => ({ id: p.id, rect: panelRect(p) }))))
const extent = computed(() => ({
  '--glass-map': frost.value || undefined,
  '--glass-size': size.value.width + 'px ' + size.value.height + 'px',
  width: size.value.width + 'px',
  height: size.value.height + 'px',
  left: (side.value.w - size.value.width * scale.value) / 2 + 'px',
  top: (side.value.h - size.value.height * scale.value) / 2 + 'px',
  transform: 'scale(' + scale.value + ')',
  ...themeCSS(theme.value),
}))
const reflow = useReflow({
  canvas,
  tiles: () => panels.value,
  size: () => size.value,
  scene: () => props.scene.id,
  enabled: () => theme.value.motion && (!surface || props.scene.wallpaper),
})
function bounds(p: Panel) {
  if (moving.value?.id === p.id) return moving.value.at
  return boundBox(p, Math.min(1, 144 / size.value.width), Math.min(1, 94 / size.value.height))
}
function panelRect(p: Panel) {
  const r = pixels(bounds(p), size.value)
  if (p.collapsed) r.h = 44
  return r
}
const dock = computed(() => {
  const d = size.value
  const blocks =
    props.scene.hidden || available.value?.off
      ? []
      : panels.value.map((p) => {
          const b = pixels(boundBox(p, Math.min(1, 144 / d.width), Math.min(1, 94 / d.height)), d)
          return p.collapsed ? { ...b, h: 44 } : b
        })
  const { x, y, w, h } = editDock(blocks, d)
  return {
    box: { x, y, w, h },
    compact: w === h,
    style: { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' },
  }
})
const pets = computed(() => available.value?.pets)
const petLayer = ref<InstanceType<typeof PetLayer>>(),
  petHeld = ref(false)
const petTiles = computed<Ledge[]>(() =>
  panels.value.map((p) => ({ ...panelRect(p), id: p.id, kind: p.kind, fold: p.collapsed })),
)
const tripRegions = ref<Box[]>()
const reserved = computed<Box[]>(() => {
  if (surface && props.scene.wallpaper) return [dock.value.box]
  if (!panels.value.length && editable.value)
    return [{ x: size.value.width / 2 - 122, y: size.value.height / 2 - 26, w: 244, h: 52 }]
  return []
})
function stroll() {
  if (!petLayer.value?.launch()) toast('给伙伴留一小段空位，再试试散步')
}
watch(
  () => !!props.zoom && previewOuting.value && petLayer.value?.canGo,
  (can) => {
    if (!can) return
    previewOuting.value = false
    stroll()
  },
  { flush: 'post' },
)
watch(
  () => props.zoom,
  (v) => {
    if (!v) previewOuting.value = false
  },
)
const petSeats = computed(() => {
  if (props.scene.hidden || !pets.value?.enabled || available.value?.off) return []
  const d = size.value
  const drag = moving.value
  const held = drag && petTiles.value.find((t) => t.id === drag.id)
  if (drag && held && drag.riders.length) return riding(drag.riders, drag.id, drag.startBox, held, d)
  return seatsFor(pets.value, petTiles.value, d, reserved.value)
})
const roosts = computed(() => {
  const counts: Record<string, number> = {}
  for (const s of petSeats.value) if (s.mini && s.tile) counts[s.tile] = (counts[s.tile] || 0) + 1
  return counts
})
function movePet(id: PetKind, home: Perch) {
  const config = pets.value
  if (!config?.enabled || config.fixed || !config.members.includes(id)) return
  if (JSON.stringify(home) === JSON.stringify(config.homes[id])) return
  if (!surface) checkpoint()
  config.homes[id] = home
  if (surface) void attempt(() => api.patch({ type: 'perch', patch: { id, home } }))
}
function signal(p: Panel, mood?: PetMood) {
  petLayer.value?.cue(p.id, mood || cues[p.kind])
}
function tap(p: Panel, e: MouseEvent) {
  if (
    !petLayer.value ||
    (e.target as Element).closest('button,select,input,textarea,label,.handle,[data-grip],.f-popup')
  )
    return
  if (['files', 'clock', 'activity', 'stats', 'extension', 'countdown', 'calendar'].includes(p.kind))
    signal(p)
}
const snapping = computed(() => moving.value?.traveled && moving.value.snap)
const guides = computed(() => {
  const active = moving.value
  if (!active || !snapping.value) return []
  const tile = panels.value.find((p) => p.id === active.id)
  if (!tile) return []
  const rect = panelRect(tile)
  const peers = panels.value.filter((p) => p.id !== tile.id).map(panelRect)
  return alignmentGuides(rect, peers, size.value, active.handle).map((g) => ({
    ...g,
    parts: visibleSegments(g, [rect, ...peers]),
  }))
})
function panelStyle(p: Panel) {
  const r = panelRect(p)
  return {
    width: r.w + 'px',
    height: r.h + 'px',
    left: r.x + 'px',
    top: r.y + 'px',
    '--glass-origin': -r.x + 'px ' + -r.y + 'px',
    '--panel-height': pixels(bounds(p), size.value).h + 'px',
    '--tile-color': p.tint || theme.value.panel,
    '--tile-alpha': p.alpha < 0 ? theme.value.alpha + '%' : p.alpha + '%',
  }
}
function control(p: Panel, mode: 'inspect' | 'menu' | 'select', e?: MouseEvent) {
  if (surface) {
    if (mode !== 'select') void api.patch({ type: 'edit', panel: p.id })
    return
  }
  if (!editable.value && mode === 'select') return
  select(p.id, mode === 'inspect')
  if (mode === 'menu' && e) tempMenu.value = { id: p.id, x: e.clientX, y: e.clientY }
}
let textAt = 0
function change(p: Panel, values: Partial<Panel>) {
  if (surface) {
    Object.assign(p, values)
    void api.patch({ type: 'patch', panel: p.id, patch: values }).catch(problem)
    return
  }
  const input = typeof values.text === 'string'
  patch(p, values, !input || Date.now() - textAt > 1500)
  if (input) textAt = Date.now()
}
function hide() {
  if (!props.prefs.hideOnDouble) return
  if (surface) {
    void api.patch({ type: 'toggle' })
    return
  }
  checkpoint()
  props.scene.hidden = !props.scene.hidden
}
function collect(p: Panel, id: string) {
  const target = panels.value.find((q) => q.kind === 'files' && q.source === 'pins' && q.id !== p.id)
  if (!target) {
    toast('请先添加一个快捷收纳分区')
    return
  }
  if (surface) change(target, { pins: [...new Set([...target.pins, id])] })
  else attach(target, [id])
  toast('已添加到「' + target.title + '」')
}
const fileViews = new Map<string, { order: () => string[] }>()
function rememberView(id: string, view: unknown) {
  if (view) fileViews.set(id, view as { order: () => string[] })
  else fileViews.delete(id)
}
type LinkDrag = {
  from: string
  item: Item
  x: number
  y: number
  ox: number
  oy: number
  point: number
  active: boolean
  cancelled?: boolean
  to: string
  anchor: string
  after: boolean
  copy: boolean
}
const linking = ref<LinkDrag>()
let preventClickUntil = 0
function grabLink(p: Panel, e: PointerEvent, item: Item) {
  if (
    e.button !== 0 ||
    petHeld.value ||
    moving.value ||
    linking.value ||
    (!editable.value && !surface) ||
    (e.target as Element).closest('.fmore')
  )
    return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  linking.value = {
    from: p.id,
    item,
    x: 0,
    y: 0,
    ox: e.clientX,
    oy: e.clientY,
    point: e.pointerId,
    active: false,
    to: '',
    anchor: '',
    after: false,
    copy: false,
  }
}
function trackLink(e: PointerEvent) {
  const d = linking.value
  if (!d || d.cancelled || d.point !== e.pointerId || !canvas.value) return
  if (!d.active && Math.hypot(e.clientX - d.ox, e.clientY - d.oy) < 5) return
  d.active = true
  const rect = canvas.value.getBoundingClientRect()
  d.x = Math.min(size.value.width - 248, Math.max(8, (e.clientX - rect.left) / scale.value + 12))
  d.y = Math.min(size.value.height - 50, Math.max(8, (e.clientY - rect.top) / scale.value + 13))
  const target = lookup(e.clientX, e.clientY)
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-item]')
  const anchor = hit?.getBoundingClientRect()
  d.to = target?.kind === 'files' && target.source === 'pins' ? target.id : ''
  d.anchor = hit?.dataset.item || ''
  d.after =
    !!anchor &&
    (target?.layout === 'list'
      ? e.clientY > anchor.top + anchor.height / 2
      : e.clientX > anchor.left + anchor.width / 2)
  d.copy = e.altKey || e.metaKey || e.ctrlKey
}
async function commitLink(d: LinkDrag) {
  const from = panels.value.find((p) => p.id === d.from)
  const to = panels.value.find((p) => p.id === d.to)
  if (!from) return
  if (!to) {
    toast('请拖到快捷收纳分区。原文件不会被移动。')
    return
  }
  if (from.id === to.id && d.anchor === d.item.id) return
  const id = from.source === 'pins' ? d.item.id : await api.file<string>(from.source, d.item.id, 'pin')
  const plan = linkPlan(from, to, id, fileViews.get(to.id)?.order() || [], d.anchor, d.after, d.copy)
  if (!surface) checkpoint()
  if (!applyLink(panels.value, plan)) throw Error('分区已变化，请再拖动一次。')
  if (surface) await api.patch({ type: 'relink', patch: plan })
  if (to.id !== from.id)
    toast(
      '已收纳到「' + to.title + '」' + (to.category !== 'all' || to.rule ? '，分区筛选可能隐藏该项目' : ''),
    )
}
function stopClick(e: MouseEvent) {
  if (e.detail > 0 && performance.now() < preventClickUntil) {
    e.preventDefault()
    e.stopPropagation()
  }
}
function start(p: Panel, e: PointerEvent, handle: Handle = 'move') {
  if (moving.value || linking.value || petHeld.value) return
  if (!surface && !props.zoom) control(p, 'select')
  if (e.button !== 0 || p.locked || (!editable.value && !surface)) return
  if ((e.target as Element).closest('button,input,label,textarea,select,a,.entry,.f-popup')) return
  if (handle === 'move' && !(e.target as Element).closest('[data-grip]')) return
  if (p.collapsed && handle !== 'move') return
  e.preventDefault()
  ;(e.target as Element).setPointerCapture(e.pointerId)
  reflow.interrupt(p.id)
  const { x, y, w, h } = bounds(p)
  moving.value = {
    riders: petSeats.value,
    startBox: panelRect(p),
    traveled: false,
    snap: false,
    id: p.id,
    point: e.pointerId,
    from: { x, y, w, h },
    at: { x, y, w, h },
    handle,
    dx: e.clientX,
    dy: e.clientY,
    px: e.clientX,
    py: e.clientY,
  }
}
function move(e: PointerEvent) {
  if (linking.value) {
    trackLink(e)
    return
  }
  const m = moving.value
  if (!m || m.point !== e.pointerId) return
  if (
    m.from.x === m.at.x &&
    m.from.y === m.at.y &&
    m.from.w === m.at.w &&
    m.from.h === m.at.h &&
    Math.hypot(e.clientX - m.dx, e.clientY - m.dy) < 2
  )
    return
  m.px = e.clientX
  m.py = e.clientY
  position(m, e.altKey)
}
function position(m: PanelDrag, unsnapped: boolean) {
  const snap = props.prefs.snap && !unsnapped ? props.prefs.grid : 0
  m.traveled = true
  m.snap = snap > 0
  const peers = panels.value
    .filter((p) => p.id !== m.id)
    .map((p) => {
      const b = bounds(p)
      return p.collapsed ? { ...b, h: Math.min(1, 44 / size.value.height) } : b
    })
  m.at = drag(
    m.from,
    (m.px - m.dx) / scale.value,
    (m.py - m.dy) / scale.value,
    m.handle,
    size.value,
    snap,
    peers,
  )
}
function abandon() {
  const m = moving.value,
    tile = dragTarget.value
  const here = tile ? panelRect(tile) : null
  moving.value = null
  if (m?.traveled && tile && here) void reflow.revert(m.id, here, panelRect(tile))
  if (linking.value?.active) linking.value.cancelled = true
}
function gestureKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && e.type === 'keydown' && (moving.value || linking.value?.active)) {
    e.preventDefault()
    e.stopPropagation()
    abandon()
  } else if (e.key === 'Alt' && moving.value?.traveled && !e.repeat) {
    e.preventDefault()
    position(moving.value, e.type === 'keydown')
  }
}
function finish(e: PointerEvent, commit = true) {
  // A busy WebView or VM can deliver the release before the last pointermove.
  // Use the release coordinates for both panel positions and shortcut drops.
  if (commit) move(e)
  const link = linking.value
  if (link && link.point === e.pointerId) {
    linking.value = undefined
    if (link.active) {
      preventClickUntil = performance.now() + 25
      if (commit && !link.cancelled) void attempt(() => commitLink(link))
    }
    return
  }
  const m = moving.value
  if (!m || m.point !== e.pointerId) return
  if (!commit) {
    abandon()
    return
  }
  moving.value = null
  const p = panels.value.find((p) => p.id === m.id)
  if (p && JSON.stringify(m.at) !== JSON.stringify(m.from)) {
    change(p, m.at)
    reflow.released(p.id)
    emit('moved')
  }
}
function lookup(x: number, y: number) {
  const elem = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-panel]')
  return panels.value.find((p) => p.id === elem?.dataset.panel)
}
function pointerDown(e: PointerEvent) {
  if (e.target === canvas.value && editable.value) select('')
}
let obs: ResizeObserver | undefined,
  dropOff: (() => void) | undefined,
  alive = true
onMounted(async () => {
  window.addEventListener('keydown', gestureKey, true)
  window.addEventListener('keyup', gestureKey, true)
  obs = new ResizeObserver((a) => {
    side.value = { w: Math.round(a[0].contentRect.width), h: Math.round(a[0].contentRect.height) }
  })
  if (root.value) obs.observe(root.value)
  if (!native) return
  const off = await api.drops(
    (items, x, y) => {
      const p = lookup(x, y)
      if (surface) {
        if (p?.kind === 'files' && p.source === 'pins')
          change(p, { pins: [...new Set([...p.pins, ...items.map((e) => e.id)])].slice(0, 1000) })
        else if (p?.kind === 'files' && p.source === 'none' && items.length === 1 && items[0].folder)
          change(p, { source: items[0].id, title: items[0].name })
        else toast('请将项目放到快捷收纳分区')
        return
      }
      dropInto(items, p)
    },
    (x, y) => {
      hover.value = lookup(x, y)?.id || ''
      hoverFile.value = true
    },
    () => {
      hover.value = ''
      hoverFile.value = false
    },
    problem,
  )
  if (alive) dropOff = off
  else off()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', gestureKey, true)
  window.removeEventListener('keyup', gestureKey, true)
  alive = false
  obs?.disconnect()
  dropOff?.()
})
const dragTarget = computed(() => panels.value.find((p) => p.id === moving.value?.id))
watch(
  () => petSeats.value.length,
  (count) => {
    if (!count) tripRegions.value = undefined
  },
)
const hitboxes = computed(() => {
  if (!surface) return []
  if (props.scene.hidden || available.value?.off) return []
  const boxes = panels.value.map((p) => {
    const b = panelRect(p)
    return { x: b.x - 5, y: b.y - 5, w: b.w + 10, h: b.h + 10 }
  })
  return [...boxes, ...(tripRegions.value ?? petRegions(petSeats.value))]
})
if (surface) {
  // Changing the native window region can interrupt pointer capture. While
  // dragging or showing wallpaper the entire work area is already interactive.
  const full = computed(
    () => props.scene.wallpaper || !!moving.value || !!linking.value?.active || petHeld.value,
  )
  let sending = false,
    pending = false
  // Serialize native hit-test updates and skip obsolete frames on slow VMs.
  // Always send the last position, especially after a drag or scene switch.
  async function updateHits() {
    pending = true
    if (sending) return
    sending = true
    try {
      while (pending) {
        pending = false
        const whole = full.value
        const rects = whole ? [] : hitboxes.value
        await attempt(() => api.hits(rects, whole))
      }
    } finally {
      sending = false
    }
  }
  watch(() => (full.value ? 'full' : JSON.stringify(hitboxes.value)), updateHits, {
    immediate: true,
    flush: 'post',
  })
}
watch(
  () => props.scene.id,
  () => {
    moving.value = null
    linking.value = undefined
    selectedMenu.value = ''
    petHeld.value = false
    tripRegions.value = undefined
  },
)
</script>
<template>
  <div ref="root" class="screen-space" :class="{ surface, editor: editable, zoom, 'with-drop': hoverFile }">
    <div
      ref="canvas"
      class="desktop-canvas"
      :style="extent"
      :class="[
        {
          noeffects: !theme.motion,
          aligning: snapping,
          'dark-material': darkPanel(theme),
          'bare-desktop': surface && !scene.wallpaper,
        },
        'art-' + theme.art,
        'finish-' + finishFor(theme),
      ]"
      @click.capture="stopClick"
      @dblclick.capture="stopClick"
      @pointerdown="pointerDown"
      @pointermove="move"
      @pointerup="finish"
      @pointercancel="finish($event, false)"
      @lostpointercapture="finish($event, false)"
      @dblclick.self="hide"
      @contextmenu.self.prevent="surface && api.patch({ type: 'edit' })"
    >
      <Transition name="horizon" :css="theme.motion">
        <Landscape
          v-if="!surface || scene.wallpaper"
          ref="landscape"
          :key="theme.id + theme.art"
          :theme="theme"
        />
      </Transition>
      <div
        v-if="snapping"
        class="snap-dots"
        :style="{ backgroundSize: prefs.grid + 'px ' + prefs.grid + 'px' }"
      ></div>
      <template v-if="!scene.hidden && available && !available.off">
        <section
          v-for="p in panels"
          :key="p.id"
          :data-panel="p.id"
          class="box-panel"
          :class="[
            {
              'glass-sampled': !!frost && !obscured.has(p.id),
              'glass-clear': bareGlass && !obscured.has(p.id),
              locked: p.locked,
              fold: p.collapsed,
              dragging: moving?.id === p.id,
              lifted: moving?.id === p.id && moving.traveled && moving.handle === 'move',
              pop: selectedMenu === p.id,
              chosen: editable && selectedId === p.id,
              over: hover === p.id || (!linking?.cancelled && linking?.to === p.id),
            },
            'type-' + p.kind,
          ]"
          :style="panelStyle(p)"
          @pointerdown.stop="start(p, $event)"
          @click="tap(p, $event)"
          @contextmenu.stop.prevent="control(p, 'menu', $event)"
        >
          <div class="glass-body material">
            <header
              data-grip
              class="headbar"
              :style="roosts[p.id] ? { paddingLeft: 17 + roosts[p.id] * 34 + 'px' } : undefined"
              :title="p.title"
              @dblclick.self="change(p, { collapsed: !p.collapsed })"
            >
              <span v-if="!roosts[p.id]" class="wicon">
                <component :is="widgetIcons[p.kind]" :size="16" />
              </span>
              <span class="wtitle" @dblclick="change(p, { collapsed: !p.collapsed })">{{ p.title }}</span>
              <GripHorizontal v-if="!p.locked" :size="16" class="gripper" />
              <LockKeyhole v-else :size="14" class="locked-icon" />
            </header>
            <div class="head-actions">
              <button title="编辑组件" @click="control(p, 'inspect')">
                <SlidersHorizontal :size="15" />
              </button>
              <button :title="p.collapsed ? '展开' : '收起'" @click="change(p, { collapsed: !p.collapsed })">
                <ChevronDown v-if="p.collapsed" :size="16" />
                <ChevronUp v-else :size="16" />
              </button>
            </div>
            <Transition name="widget-content" :css="theme.motion && (!surface || scene.wallpaper)">
              <FilePanel
                v-if="!p.collapsed && p.kind === 'files'"
                :ref="(el) => rememberView(p.id, el)"
                @grab="(e, item) => grabLink(p, e, item)"
                @cue="signal(p)"
                :p="p"
                :theme="theme"
                :prefs="prefs"
                :editing="editable"
                @patch="change(p, $event)"
                @inspect="control(p, 'inspect')"
                @collect="collect(p, $event)"
                @menu="selectedMenu = $event ? p.id : ''"
              />
              <Widget
                v-else-if="!p.collapsed"
                :energy-saver="prefs.energySaver"
                :p="p"
                @cue="signal(p, $event)"
                @patch="change(p, $event)"
              />
            </Transition>
          </div>
          <template v-if="!p.locked && !p.collapsed && (surface || editable)">
            <i
              v-for="h in handles"
              :key="h"
              class="handle"
              :class="h"
              @pointerdown.stop="start(p, $event, h)"
            ></i>
          </template>
        </section>
        <PetLayer
          v-if="pets?.enabled && pets.members.length"
          ref="petLayer"
          :key="scene.id + '-' + monitor.id"
          :settings="pets"
          :energy-saver="prefs.energySaver"
          :seats="petSeats"
          :tiles="petTiles"
          :reserved="reserved"
          :live="surface || !!zoom"
          @regions="tripRegions = $event"
          :field="size"
          :theme="theme"
          :panels="panels"
          :bare="surface && !scene.wallpaper"
          :pressed="!!moving"
          :busy="!!moving?.traveled || !!linking?.active || hoverFile"
          @move="movePet"
          @dragging="petHeld = $event"
        />
        <div v-if="!panels.length && editable" class="canvas-msg">
          <Layers3 />
          添加组件或拖入文件夹
        </div>
      </template>
      <button
        v-if="scene.hidden && (!surface || scene.wallpaper)"
        class="canvas-msg restore-btn"
        @click="surface ? api.patch({ type: 'toggle' }) : (scene.hidden = false)"
      >
        <Eye :size="17" />
        显示组件
      </button>
      <div v-else-if="(!available || available.off) && editable" class="canvas-msg">
        <PanelsTopLeft />
        本屏尚未启用
      </div>
      <div
        v-if="linking?.active && !linking.cancelled"
        class="reference-drag"
        :style="{ left: linking.x + 'px', top: linking.y + 'px' }"
      >
        <strong>
          {{
            linking.to === linking.from
              ? '排序'
              : linking.to
                ? linking.copy
                  ? '复制引用'
                  : '收纳'
                : '拖入快捷收纳'
          }}
        </strong>
        <span class="truncate">{{ linking.item.name }}</span>
      </div>
      <div
        v-for="g in guides"
        :key="g.axis"
        class="guide"
        :class="'along-' + g.axis"
        aria-hidden="true"
        :style="
          g.axis === 'x'
            ? { left: g.at + 'px', top: g.begin + 'px', height: g.end - g.begin + 'px' }
            : { top: g.at + 'px', left: g.begin + 'px', width: g.end - g.begin + 'px' }
        "
      >
        <i
          v-for="(part, i) in g.parts"
          :key="i"
          :style="
            g.axis === 'x'
              ? { top: part.begin - g.begin + 'px', height: part.end - part.begin + 'px' }
              : { left: part.begin - g.begin + 'px', width: part.end - part.begin + 'px' }
          "
        />
      </div>
      <div v-if="dragTarget && moving?.traveled && moving.handle !== 'move'" class="size-tip">
        {{ panelRect(dragTarget).w }} × {{ panelRect(dragTarget).h }}
      </div>
      <button
        v-if="surface && scene.wallpaper"
        class="back-btn"
        :style="dock.style"
        :class="{ quiet: moving?.traveled || linking?.active || petHeld || notice }"
        aria-label="返回 DeskScene 编辑"
        title="返回 DeskScene 编辑"
        @click="api.patch({ type: 'edit' })"
      >
        <PanelsTopLeft :size="15" />
        <span v-if="!dock.compact">编辑桌面</span>
      </button>
      <div v-if="surface && notice" class="surface-toast">{{ notice.msg }}</div>
    </div>
    <button
      v-if="zoom && !surface && petLayer?.ready && !petLayer.sleeping"
      class="outing-button btn"
      :disabled="!petLayer.canGo"
      :title="petLayer.routine ? '伙伴过一会儿会自己回家' : '看看伙伴在组件之间走动'"
      @click="stroll"
    >
      <PawPrint :size="16" />
      {{
        petLayer.routine
          ? petLayer.routine.trip.host
            ? '串门中'
            : '散步中'
          : pets?.social && petSeats.length > 1
            ? '去串门'
            : '去散步'
      }}
    </button>
  </div>
</template>
<style scoped>
.outing-button {
  position: absolute;
  top: 14px;
  left: 16px;
  z-index: 108;
  opacity: 0.74;
  box-shadow: var(--dshadow);
  backdrop-filter: blur(16px);
}
.outing-button:hover {
  opacity: 1;
}
.outing-button:disabled {
  opacity: 0.45;
}
.reference-drag {
  position: absolute;
  pointer-events: none;
  z-index: 501;
  display: flex;
  align-items: center;
  gap: 8px;
  color: #fafafa;
  background: #1c2c2aef;
  font-size: 14px;
  border: 1px solid #fff5;
  box-shadow: 0 5px 21px #2335;
  padding: 9px 12px;
  max-width: 240px;
  border-radius: 12px;
}
.reference-drag strong {
  white-space: nowrap;
  color: #9ee4c6;
}
.screen-space {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  isolation: isolate;
}
.desktop-canvas {
  position: absolute;
  transform-origin: 0 0;
  isolation: isolate;
  overflow: hidden;
  border-radius: 18px;
  background: none;
  color: var(--ink);
  font-family: var(--face);
  user-select: none;
  box-shadow: 0 12px 32px #142a3714;
  touch-action: none;
}
.surface .desktop-canvas {
  border-radius: 0;
  box-shadow: none;
}
.snap-dots {
  pointer-events: none;
  background-image: radial-gradient(#fff9 1px, transparent 1.5px);
  position: absolute;
  inset: 0;
}
.box-panel {
  position: absolute;
  outline: none;
  z-index: 1;
  border-radius: var(--radius);
  transition: border-radius var(--settle) var(--glide);
  --edge: color-mix(in srgb, var(--ink) 12%, transparent);
}
.box-panel.glass-sampled {
  background-image: var(--glass-map);
  background-position: var(--glass-origin);
  background-size: var(--glass-size);
  background-repeat: no-repeat;
}
.art-forest .box-panel.glass-sampled {
  border-radius: var(--radius) min(var(--radius), 16px);
}
.box-panel:is(.glass-sampled, .glass-clear) > .glass-body {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
.box-panel.dragging {
  z-index: 200 !important;
}
.box-panel.chosen,
.box-panel.pop {
  z-index: 100;
}
.glass-body {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  border-radius: inherit;
  overflow: hidden;
  color: var(--ink);
  container: tile / size;
}
@supports not (background: color-mix(in srgb, white 80%, transparent)) {
  .glass-body {
    background: var(--tile-color);
  }
}
.box-panel.chosen:after,
.box-panel.over:after {
  content: '';
  inset: -4px;
  position: absolute;
  border-radius: calc(var(--radius) + 4px);
  box-shadow:
    0 0 0 1.5px #ffffffd9,
    0 0 0 4px var(--tone);
  pointer-events: none;
}
.box-panel.over:after {
  background-color: #52eaca3b;
}
.headbar {
  display: flex;
  gap: 9px;
  align-items: center;
  cursor: grab;
  height: 44px;
  flex: none;
  padding: 1px 73px 0 17px;
  font-size: 14px;
  letter-spacing: 0.02em;
  font-weight: 610;
}
.type-files:not(.fold) .headbar {
  padding-right: 125px;
}
.headbar .wtitle {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  min-width: 0;
}
.headbar svg {
  flex: none;
}
.gripper {
  opacity: 0.3;
  margin-left: auto;
}
.locked-icon {
  margin-left: auto;
  opacity: 0.6;
}
.dragging .headbar {
  cursor: grabbing;
}
.locked .headbar {
  cursor: default;
}
.head-actions {
  display: flex;
  align-items: center;
  position: absolute;
  right: 13px;
  top: 9px;
  gap: 3px;
}
.head-actions button {
  height: 26px;
  width: 25px;
  border: 0;
  cursor: pointer;
  color: inherit;
  background: none;
  border-radius: 7px;
  padding: 0;
  display: grid;
  place-items: center;
  opacity: 0.75;
}
.head-actions button:hover {
  background: var(--edge);
  opacity: 1;
}
.handle {
  position: absolute;
  z-index: 5;
  touch-action: none;
}
.n,
.s {
  height: 10px;
  left: 12px;
  right: 12px;
  cursor: ns-resize;
}
.e,
.w {
  width: 10px;
  top: 12px;
  bottom: 12px;
  cursor: ew-resize;
}
.n,
.nw,
.ne {
  top: -4px;
}
.s,
.sw,
.se {
  bottom: -4px;
}
.w,
.nw,
.sw {
  left: -4px;
}
.e,
.ne,
.se {
  right: -4px;
}
.nw,
.ne,
.sw,
.se {
  width: 19px;
  height: 19px;
  cursor: nwse-resize;
}
.ne,
.sw {
  cursor: nesw-resize;
}
.chosen .handle:after {
  content: '';
  width: 10px;
  height: 10px;
  border: 1.5px solid var(--tone);
  background: white;
  border-radius: 4px;
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
.size-tip,
.surface-toast,
.canvas-msg,
.back-btn {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  background: #141e26db;
  color: white;
  font:
    500 14px/1.5 -apple-system,
    sans-serif;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 15px;
  border-radius: 12px;
  box-shadow: 0 4px 15px #172a3d21;
  z-index: 300;
  bottom: 26px;
  pointer-events: none;
  white-space: nowrap;
  border: none;
}
.surface-toast {
  white-space: normal;
}
.canvas-msg {
  top: 50%;
  bottom: auto;
  transform: translate(-50%, -50%);
  font-size: 18px;
}
.restore-btn,
.back-btn {
  cursor: pointer;
  pointer-events: auto;
}
.back-btn {
  left: auto;
  justify-content: center;
  padding: 0;
  right: auto;
  transform: none;
  bottom: auto;
  font-size: 12px;
  opacity: 0.46;
}
.back-btn:hover {
  opacity: 1;
}
.noeffects :deep(*) {
  transition: none !important;
  animation: none !important;
}
@container tile (max-width:265px) {
  .headbar .gripper,
  .headbar .locked-icon {
    display: none;
  }
  .headbar {
    padding-left: 11px;
    gap: 6px;
  }
}
@container tile (max-width:230px) {
  .head-actions {
    right: 7px;
  }
  .head-actions button {
    width: 21px;
  }
  .headbar {
    padding-right: 56px;
  }
  .type-files:not(.fold) .headbar {
    padding-right: 100px;
  }
  .headbar .wicon {
    display: none;
  }
}
@container tile (max-width:184px) {
  .type-files:not(.fold) .headbar {
    font-size: 12px;
    padding-right: 97px;
  }
}
</style>
