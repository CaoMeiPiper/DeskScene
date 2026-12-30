<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import {
  restrict,
  type Panel,
  type Perch,
  type PetSettings,
  type PetKind,
  type Theme,
  type Box,
} from '../model'
import { petName, type PetMood } from './companions'
import { center, flightStyle, homeAt, type Seat, type Ledge, type Field } from './perches'
import { usePetBehavior } from './behavior'
import PetAvatar from './PetAvatar.vue'
import { useOuting } from './outing'
import { atSpot } from './trails'
import MeetingMark from './MeetingMark.vue'

const props = defineProps<{
  settings: PetSettings
  energySaver: boolean
  seats: Seat[]
  panels: Panel[]
  tiles: Ledge[]
  theme: Theme
  field: Field
  bare: boolean
  pressed: boolean
  busy: boolean
  reserved: Box[]
  live: boolean
}>()
const emit = defineEmits<{
  move: [id: PetKind, home: Perch]
  dragging: [state: boolean]
  regions: [boxes?: Box[]]
}>()
const layer = ref<HTMLElement>()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduce = ref(reduced.matches)
const quiet = computed(() => reduce.value || !props.theme.motion || props.settings.mode === 'calm')
const paused = ref(document.hidden)
const flights = new Map<PetKind, Animation>()
const hover = ref<PetKind>()
type Gesture = {
  id: PetKind
  pointer: number
  button: HTMLElement
  first: Seat
  x: number
  y: number
  originX: number
  originY: number
  last: number
  lean: number
  held: boolean
}
const drag = ref<Gesture>()
const active = computed(() => (drag.value?.held ? drag.value.id : undefined))
const look = ref({ x: 0, y: 0, near: false })
const joy = ref<PetKind>()
let timer = 0
function visibleSeats(): Seat[] {
  return outing.seats()
}
function traveling(): boolean {
  return !!outing.routine.value
}
const { sleeping, idleCue, effects, pet, cue, act, clear } = usePetBehavior(
  props,
  quiet,
  visibleSeats,
  traveling,
)
const outing = useOuting(props, {
  sleeping,
  quiet,
  hidden: paused,
  held: computed(() => !!drag.value || props.pressed),
  occupied: () => !!flights.size || !!Object.keys(effects.value).length,
  report: (boxes) => emit('regions', boxes),
})
const { frame: motion, routine, ready, canGo } = outing
const silenced = computed(() => sleeping.value || props.seats.some((s) => effects.value[s.id] === 'wake'))
const marker = computed(() => (silenced.value ? undefined : motion.value?.ornament))
function puppet(id: PetKind) {
  if ((silenced.value && motion.value?.kind !== 'leap') || active.value === id || effects.value[id]) return
  return motion.value?.poses[id]
}
function movingSeat(s: Seat) {
  const p = motion.value?.poses[s.id]
  return p ? atSpot(s, p.point) : s
}
function enter(id: PetKind) {
  hover.value = id
  outing.postpone(4500)
}
function intent() {
  outing.postpone()
}
function input(e: Event) {
  const typing = e.target instanceof Element && !!e.target.closest('input,select,textarea,[contenteditable]')
  outing.postpone(typing ? 7500 : 3200)
}
function mood(s: Seat): PetMood {
  const k = s.id
  if (active.value === k) return 'carry'
  if (sleeping.value && motion.value?.poses[k]?.mood !== 'leap') return 'sleep'
  if (effects.value[k]) return effects.value[k]!
  const pose = puppet(k)
  if (pose) return pose.mood
  if (hover.value === k && !quiet.value) return 'watch'
  return 'idle'
}
function position(s: Seat) {
  const g = drag.value,
    held = g?.held && g.id === s.id
  const x = held ? g.x : s.x,
    y = held ? g.y : s.y
  const seat = held ? s : movingSeat(s)
  const dx = look.value.x - seat.x - s.w / 2,
    dy = look.value.y - seat.y - s.h * 0.46
  const see = look.value.near && !quiet.value && !sleeping.value && !g && !props.busy
  const dist = see ? Math.hypot(dx, dy) : Infinity
  const tilt = dist < 260 ? restrict(dx / 35, -5.5, 5.5) : 0
  return {
    transform: seat === s ? undefined : 'translate3d(' + (seat.x - s.x) + 'px,' + (seat.y - s.y) + 'px,0)',
    width: s.w + 'px',
    height: s.h + 'px',
    left: x + 'px',
    top: y + 'px',
    '--pet-lean': (held ? g.lean : 0) + 'deg',
    '--pet-x': (dist < 340 ? restrict(dx / 40, -3.5, 3.5) : 0) + 'px',
    '--pet-y': (dist < 340 ? restrict(dy / 62, -1.5, 1.8) : 0) + 'px',
    '--pet-tilt': (hover.value === s.id && see ? tilt + 5 : tilt) + 'deg',
  }
}
function find(id: PetKind) {
  return layer.value?.querySelector<HTMLElement>('[data-pet="' + id + '"]')
}
function cancel(id: PetKind) {
  flights.get(id)?.cancel()
  flights.delete(id)
}
function stopAnimations() {
  for (const id of flights.keys()) cancel(id)
}
function localFrame(el: HTMLElement): Box {
  const c = layer.value!.getBoundingClientRect(),
    b = el.getBoundingClientRect(),
    scale = c.width / props.field.width || 1
  return { x: (b.left - c.left) / scale, y: (b.top - c.top) / scale, w: b.width / scale, h: b.height / scale }
}
function fly(id: PetKind, old: Box, to: Seat) {
  cancel(id)
  if (quiet.value || props.bare || props.busy || to.mini || paused.value || active.value === id) return
  const el = find(id)
  if (!el) return
  const path = flightStyle(old, to, props.tiles)
  if (!path) return
  const anim = el.animate(path.frames, { duration: path.duration, easing: 'linear' })
  flights.set(id, anim)
  anim.onfinish = () => {
    if (flights.get(id) !== anim) return
    flights.delete(id)
    if (!effects.value[id] && !sleeping.value && !drag.value && !to.mini) act(id, 'land')
  }
}
let moveSerial = 0
watch(
  () => props.seats,
  async (next, old) => {
    const serial = ++moveSerial
    const from = new Map<PetKind, Box>()
    if (drag.value && !next.some((s) => s.id === drag.value?.id)) release(undefined, false)
    for (const previous of old) {
      const target = next.find((s) => s.id === previous.id)
      if (!target) {
        cancel(previous.id)
        clear(previous.id)
        continue
      }
      if (
        target.x === previous.x &&
        target.y === previous.y &&
        target.w === previous.w &&
        target.h === previous.h
      )
        continue
      if (quiet.value || props.busy || props.bare) {
        cancel(previous.id)
        continue
      }
      const el = find(previous.id)
      if (el && (flights.has(previous.id) || el.style.transform)) from.set(previous.id, localFrame(el))
      else if (!previous.mini) from.set(previous.id, previous)
      cancel(previous.id)
    }
    if (quiet.value || props.busy || props.bare) return
    await nextTick()
    if (serial !== moveSerial) return
    for (const s of next) {
      const initial = from.get(s.id)
      if (initial) fly(s.id, initial, s)
    }
  },
)
function pat(id: PetKind) {
  outing.postpone(4300)
  if (sleeping.value || motion.value?.poses[id]) {
    clearTimeout(timer)
    joy.value = id
    timer = window.setTimeout(() => (joy.value = undefined), 870)
    return
  }
  pet(id)
}
function press(s: Seat, e: PointerEvent) {
  if (e.button !== 0 || props.pressed || props.busy || drag.value || !layer.value) return
  const button = e.currentTarget as HTMLElement,
    el = find(s.id)
  if (!el) return
  const b = localFrame(el)
  button.setPointerCapture(e.pointerId)
  drag.value = {
    id: s.id,
    pointer: e.pointerId,
    button,
    first: { ...s, x: b.x, y: b.y },
    x: b.x,
    y: b.y,
    originX: e.clientX,
    originY: e.clientY,
    last: e.clientX,
    lean: 0,
    held: false,
  }
}
function finishVisit(held: PetKind) {
  const before = motion.value ? visibleSeats() : []
  outing.interrupt()
  // Other pets should settle back gently when a visitor is picked up.
  for (const s of before) {
    if (s.id === held) continue
    const home = props.seats.find((a) => a.id === s.id)
    if (home && (s.x !== home.x || s.y !== home.y)) fly(s.id, s, home)
  }
}
function follow(e: PointerEvent) {
  const g = drag.value
  if (!g || g.pointer !== e.pointerId || !layer.value || props.settings.fixed) return
  const scale = layer.value.getBoundingClientRect().width / props.field.width
  if (scale <= 0) return
  const dx = e.clientX - g.originX,
    dy = e.clientY - g.originY
  if (!g.held && Math.hypot(dx, dy) < 3) return
  if (!g.held) {
    finishVisit(g.id)
    cancel(g.id)
    clear(g.id)
    g.held = true
    emit('dragging', true)
  }
  g.lean = quiet.value ? 0 : restrict(((e.clientX - g.last) / scale) * -0.22, -9, 9)
  g.last = e.clientX
  g.x = restrict(g.first.x + dx / scale, 2, props.field.width - g.first.w - 2)
  g.y = restrict(g.first.y + dy / scale, 2, props.field.height - g.first.h - 2)
}
async function release(e?: PointerEvent, commit = true) {
  const g = drag.value
  if (!g || (e && g.pointer !== e.pointerId)) return
  if (commit && e) follow(e)
  const wasHeld = g.held,
    from = { ...g.first, x: g.x, y: g.y }
  drag.value = undefined
  if (g.button.hasPointerCapture(g.pointer)) g.button.releasePointerCapture(g.pointer)
  if (!wasHeld) {
    if (commit && e && Math.hypot(e.clientX - g.originX, e.clientY - g.originY) < 5) pat(g.id)
    return
  }
  emit('dragging', false)
  if (commit && !props.settings.fixed) {
    const pt = center(from)
    emit('move', g.id, homeAt(pt, g.first, props.tiles, props.field, e?.altKey))
  }
  await nextTick()
  await nextTick()
  const target = props.seats.find((s) => s.id === g.id)
  if (target && !drag.value) {
    fly(g.id, from, target)
    if (!flights.has(g.id) && !sleeping.value) act(g.id, 'land')
  }
}
function escape(e: KeyboardEvent) {
  if (drag.value && e.key === 'Escape') {
    e.preventDefault()
    e.stopImmediatePropagation()
    void release(undefined, false)
  }
}
function key(s: Seat, e: KeyboardEvent) {
  if (e.key === 'Escape') return
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Backspace'].includes(e.key)) {
    e.preventDefault()
    e.stopPropagation()
    if (props.settings.fixed || !e.key.startsWith('Arrow')) return
    const pt = center(movingSeat(s)),
      step = e.shiftKey ? 40 : 12
    finishVisit(s.id)
    if (e.key === 'ArrowLeft') pt.x -= step
    if (e.key === 'ArrowRight') pt.x += step
    if (e.key === 'ArrowUp') pt.y -= step
    if (e.key === 'ArrowDown') pt.y += step
    emit('move', s.id, homeAt(pt, s, props.tiles, props.field, true))
  }
}
let frame = 0,
  clientX = 0,
  clientY = 0
function gaze(e: PointerEvent) {
  if (
    quiet.value ||
    props.busy ||
    sleeping.value ||
    document.hidden ||
    drag.value ||
    e.pointerType === 'touch'
  )
    return
  clientX = e.clientX
  clientY = e.clientY
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!layer.value) return
      const b = layer.value.getBoundingClientRect()
      if (!b.width || !b.height) return
      const x = ((clientX - b.x) * props.field.width) / b.width,
        y = ((clientY - b.y) * props.field.height) / b.height
      if (
        !visibleSeats().some((s) => !s.mini && Math.hypot(s.x + s.w * 0.5 - x, s.y + s.h * 0.46 - y) < 345)
      ) {
        if (look.value.near) look.value.near = false
        return
      }
      look.value = { x, y, near: true }
    })
}
function resetGaze() {
  cancelAnimationFrame(frame)
  frame = 0
  look.value.near = false
  hover.value = undefined
}
function blur() {
  resetGaze()
  void release(undefined, false)
}
function change() {
  reduce.value = reduced.matches
}
function visibility() {
  paused.value = document.hidden
  if (paused.value) {
    blur()
    stopAnimations()
  }
}
watch([quiet, () => props.bare, () => props.busy], ([low, bare, busy]) => {
  if (low || bare || busy) stopAnimations()
  if (busy || low) resetGaze()
})
watch(
  () => props.settings.fixed,
  (v) => {
    if (v) void release(undefined, false)
  },
)
let canvas: HTMLElement | null | undefined
onMounted(() => {
  canvas = layer.value?.parentElement
  canvas?.addEventListener('pointermove', gaze, { passive: true })
  canvas?.addEventListener('pointerleave', resetGaze)
  canvas?.addEventListener('pointerdown', intent, true)
  canvas?.addEventListener('keydown', input, true)
  canvas?.addEventListener('input', input, true)
  reduced.addEventListener('change', change)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('keydown', escape, true)
  window.addEventListener('blur', blur)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  stopAnimations()
  resetGaze()
  if (active.value) emit('dragging', false)
  canvas?.removeEventListener('pointermove', gaze)
  canvas?.removeEventListener('pointerleave', resetGaze)
  canvas?.removeEventListener('pointerdown', intent, true)
  canvas?.removeEventListener('keydown', input, true)
  canvas?.removeEventListener('input', input, true)
  reduced.removeEventListener('change', change)
  document.removeEventListener('visibilitychange', visibility)
  window.removeEventListener('keydown', escape, true)
  window.removeEventListener('blur', blur)
})
defineExpose({ cue, launch: outing.launch, ready, canGo, routine, sleeping })
</script>
<template>
  <div
    class="companions"
    ref="layer"
    :data-trip="motion?.kind"
    :data-guest="routine?.trip.actor.id"
    :data-game="routine?.trip.greeting"
    :data-host="routine?.trip.host?.id"
    :data-returning="motion?.returning"
    :class="{
      'pets-paused': paused,
      'pets-busy': busy,
      'pets-fixed': settings.fixed,
      'pets-bare': bare,
      'pets-quiet': quiet,
    }"
  >
    <div
      v-for="s in seats"
      :key="s.id"
      class="companion"
      :data-pet="s.id"
      :data-perch="movingSeat(s).tile"
      :data-motion="puppet(s.id)?.mood"
      :style="position(s)"
      :class="{
        tiny: s.mini,
        lifting: active === s.id,
        roost: s.edge === 'top',
        glancing: idleCue === s.id && !motion && !busy && !paused,
      }"
    >
      <PetAvatar :theme="theme" :breed="s.id" :mood="mood(s)" :pose="puppet(s.id)" :still="quiet || s.mini" />
      <span class="sleep-pat" v-if="joy === s.id" aria-hidden="true">♥</span>
      <button
        :aria-label="'摸摸' + petName(s.id, settings)"
        :aria-description="settings.fixed ? '位置已锁定' : '拖到卡片上停靠，按方向键微调，Esc 取消拖动'"
        class="pet-touch"
        type="button"
        @pointerenter="enter(s.id)"
        @pointerleave="hover = undefined"
        @pointerdown.stop="press(s, $event)"
        @pointermove.stop="follow"
        @pointerup.stop="release"
        @pointercancel.stop="release($event, false)"
        @lostpointercapture.stop="release($event, false)"
        @click.stop="!$event.detail && pat(s.id)"
        @dblclick.stop.prevent
        @contextmenu.stop.prevent
        @keydown="key(s, $event)"
      ></button>
    </div>
    <MeetingMark v-if="marker && marker.opacity > 0" :mark="marker" :pixel="theme.art === 'pixel'" />
  </div>
</template>
<style scoped>
.companions {
  position: absolute;
  inset: 0;
  z-index: 110;
  pointer-events: none;
  isolation: isolate;
}
.companion {
  position: absolute;
  transform-origin: center bottom;
  pointer-events: none;
  user-select: none;
}
.companion.roost:not(.tiny) .friend-art {
  transform: translateY(2.5%);
}
.companion.tiny .friend-art {
  filter: none;
}
.pet-touch {
  position: absolute;
  inset: 9% 9% 3% 10%;
  touch-action: none;
  pointer-events: auto;
  cursor: grab;
  border-radius: 52%;
  background: none;
  transition: none;
  box-shadow: none;
  border: 0;
  padding: 0;
}
.pet-touch:focus-visible {
  outline: 2px solid var(--tone);
  outline-offset: 3px;
  box-shadow: 0 0 0 3px #fffb;
}
.companion.lifting {
  z-index: 2;
}
.companion.lifting .pet-touch {
  cursor: grabbing;
}
.pets-busy .pet-touch {
  pointer-events: none;
}
.companion {
  transition: opacity 0.17s ease;
}
.pets-busy .companion:not(.tiny) {
  opacity: 0.64;
}
.pets-quiet .companion {
  transition: none;
}
.pets-fixed .pet-touch {
  cursor: pointer;
}
.pets-paused :deep(*) {
  animation-play-state: paused !important;
}
.sleep-pat {
  position: absolute;
  top: 15%;
  right: 18%;
  color: #f65179;
  font-size: 16px;
  text-shadow: 0 0 3px white;
  animation: buddy-heart 0.8s ease both;
}
.pets-bare .friend-art {
  filter: none;
}
.pets-quiet .sleep-pat {
  animation: none;
}
.pets-bare .companion {
  overflow: hidden;
}
.pets-bare .companion:not(.tiny) .friend-art {
  transform: scale(0.96);
  transform-origin: 50% 100%;
}
</style>
