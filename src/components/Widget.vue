<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Plus,
  X,
  Activity,
  Import,
  Check,
  ListChecks,
  MoonStar,
  SunMedium,
  Music2,
} from '@lucide/vue'
import { formatBytes, leftDays, uid, type Panel } from '../model'
import { countdown, displayDate, timerString, tokens, useCalendar, useClock, useStats } from '../runtime'
import { api, native } from '../bridge'
import type { PetMood } from '../pets/companions'
import { activityData } from '../transfer'
import { slotIcons } from '../icons'
import { attempt, toast } from '../studio'
const props = defineProps<{ p: Panel; energySaver: boolean }>()
const emit = defineEmits<{ patch: [changes: Partial<Panel>]; cue: [mood: PetMood] }>()
const p = computed(() => props.p)
const hovering = ref(false)
const showSeconds = computed(() => !props.energySaver || hovering.value)
const date = useClock(
  (at) =>
    (p.value.kind === 'clock' && showSeconds.value) ||
    (p.value.kind === 'pomodoro' && p.value.end > at.getTime()),
)
const stats =
  p.value.kind === 'stats' ||
  (p.value.plugin && /\{\{(up|down|cpu|memory)\}\}/.test(JSON.stringify(p.value.plugin)))
    ? useStats()
    : ref(null)
const { offset, days } = useCalendar()
const lines = computed(() => tokens(p.value, date.value, stats.value))
const localclock = computed(() =>
  displayDate(date.value, p.value.timezone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
)
const hands = computed(() => {
  const [h, m] = localclock.value.split(':').map(Number)
  const seconds = showSeconds.value ? date.value.getSeconds() : 0
  return {
    hour: (h % 12) * 30 + m / 2,
    minute: m * 6 + seconds * 0.1,
    second: seconds * 6,
    night: h < 6 || h >= 18,
  }
})
const localDay = computed(() =>
  displayDate(date.value, p.value.timezone, { month: 'long', day: 'numeric', weekday: 'long' }),
)
const left = computed(() => leftDays(p.value.target, date.value))
const seconds = computed(() => countdown(p.value, date.value))
const done = computed(() => p.value.tasks.filter((t) => t.done).length)
const remainingFraction = computed(() => Math.min(1, seconds.value / Math.max(1, p.value.minutes * 60)))
const history = ref<number[]>([])
if (p.value.kind === 'stats')
  watch(
    stats,
    (value) => {
      if (value) history.value = [...history.value.slice(-31), value.cpu]
    },
    { immediate: true },
  )
const trace = computed(() =>
  history.value.map((v, i, a) => (i + 32 - a.length) * 4 + ',' + (31 - 0.29 * v)).join(' '),
)
const localText = ref(''),
  draft = ref(''),
  editing = ref(false)
watch(
  () => p.value.text,
  (t) => {
    if (!editing.value) localText.value = t
  },
  { immediate: true },
)
function addTodo() {
  const label = draft.value.trim()
  if (!label) return
  if (p.value.tasks.length >= 100) {
    toast('每个清单最多保存 100 项')
    return
  }
  emit('patch', { tasks: [...p.value.tasks, { id: uid(), label, done: false }] })
  draft.value = ''
}
function editTodo(id: string, remove = false) {
  const tasks = remove
    ? p.value.tasks.filter((t) => t.id !== id)
    : p.value.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
  emit('patch', { tasks })
}
function textInput(e: Event) {
  localText.value = (e.target as HTMLTextAreaElement).value
  emit('patch', { text: localText.value })
}
function timer() {
  if (p.value.end && seconds.value > 0) emit('patch', { end: 0, seconds: seconds.value })
  else {
    const n = seconds.value || p.value.minutes * 60
    emit('patch', { end: Date.now() + n * 1000, seconds: n })
  }
}
const activityGrid = ref<HTMLElement>()
watch(
  () => p.value.activityEnd,
  async () => {
    await nextTick()
    if (activityGrid.value) activityGrid.value.scrollLeft = activityGrid.value.scrollWidth
  },
  { immediate: true },
)
const calendarData = computed(() => {
  const end = new Date(p.value.activityEnd + 'T00:00:00Z')
  return p.value.activity.map((v, i) => {
    const d = new Date(end)
    d.setUTCDate(d.getUTCDate() + i - p.value.activity.length + 1)
    return { v, date: Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10) }
  })
})
const importActivity = () =>
  attempt(async () => {
    const value = await api.pick('json')
    if (value) emit('patch', activityData(value))
  })
if (p.value.kind === 'calendar') watch(offset, () => emit('cue', 'read'))
if (p.value.kind === 'clock')
  watch(localclock, (v) => {
    if (v.endsWith(':00')) emit('cue', 'wave')
  })
if (p.value.kind === 'countdown') watch(left, (v) => emit('cue', v === 0 ? 'cheer' : 'greet'))
if (p.value.kind === 'stats') {
  let lastScan = 0
  watch(stats, (v, old) => {
    if (!v || !old || v.cpu < 80 || old.cpu >= 80 || Date.now() - lastScan < 60000) return
    lastScan = Date.now()
    emit('cue', 'scan')
  })
}
function control(v: number) {
  emit('cue', 'dance')
  if (native) void attempt(() => api.music(v))
  else toast('预览模式下不会控制系统音乐')
}
</script>
<template>
  <div class="widget" :class="'w-' + p.kind">
    <template v-if="p.kind === 'clock'">
      <div
        class="clock-row"
        @pointerenter="hovering = true"
        @pointerleave="hovering = false"
        @pointercancel="hovering = false"
      >
        <div class="clock-readout">
          <time class="bigtime">{{ localclock }}</time>
          <div class="clocklabel">{{ localDay }}</div>
          <div class="clockzone" v-if="p.timezone">{{ p.timezone.replaceAll('_', ' ') }}</div>
        </div>
        <svg viewBox="0 0 120 120" class="dial" aria-hidden="true">
          <circle class="dial-fill" cx="60" cy="60" r="56" />
          <g fill="none" stroke="currentColor" stroke-linecap="round">
            <circle cx="60" cy="60" r="47.75" opacity=".48" stroke-width="2.8" stroke-dasharray=".1 4.9" />
            <path
              v-for="i in 12"
              :key="i"
              d="M60 11V17"
              stroke-width="2.5"
              :transform="'rotate(' + i * 30 + ' 60 60)'"
            />
            <path d="M60 65V34" stroke-width="5" :transform="'rotate(' + hands.hour + ' 60 60)'" />
            <path d="M60 66V22" stroke-width="3.4" :transform="'rotate(' + hands.minute + ' 60 60)'" />
            <g stroke="var(--tone)" :transform="'rotate(' + hands.second + ' 60 60)'">
              <path v-if="showSeconds" d="M60 68V20" stroke-width="1.75" />
              <circle cx="60" cy="60" r="2.6" stroke-width="2" fill="var(--board)" />
            </g>
          </g>
        </svg>
        <div class="seconds-display" aria-hidden="true">
          <component :is="hands.night ? MoonStar : SunMedium" />
          <span v-if="showSeconds">{{ String(date.getSeconds()).padStart(2, '0') }}</span>
        </div>
      </div>
    </template>
    <template v-else-if="p.kind === 'calendar'">
      <div class="month">
        <button title="上一个月" @click="offset--"><ChevronLeft /></button>
        <button title="回到本月" @click="offset = 0">{{ days.label }}</button>
        <button title="下一个月" @click="offset++"><ChevronRight /></button>
      </div>
      <div class="calendar" :key="offset">
        <span v-for="day in '一二三四五六日'" :key="day">{{ day }}</span>
        <b v-for="(d, i) in days.cells" :key="i" :class="{ current: d.active }">{{ d.label }}</b>
      </div>
    </template>
    <template v-else-if="p.kind === 'note'">
      <textarea
        :value="localText"
        maxlength="6000"
        placeholder="随手记下想法…"
        @focus="editing = true"
        @blur="editing = false"
        @input="textInput"
      />
    </template>
    <template v-else-if="p.kind === 'tasks'">
      <div
        v-if="p.tasks.length"
        class="donebar"
        role="progressbar"
        aria-label="待办进度"
        :aria-valuenow="done"
        :aria-valuemax="p.tasks.length"
      >
        <span :style="{ width: (done / Math.max(1, p.tasks.length)) * 100 + '%' }"></span>
      </div>
      <div class="todos">
        <div v-for="t in p.tasks" :key="t.id" class="todo" :class="{ complete: t.done }">
          <label>
            <input type="checkbox" :checked="t.done" @change="editTodo(t.id)" />
            <span>{{ t.label }}</span>
          </label>
          <button aria-label="移除待办" @click="editTodo(t.id, true)"><X /></button>
        </div>
        <div v-if="!p.tasks.length" class="empty-tasks">
          <span class="empty-picture" aria-hidden="true"><ListChecks /></span>
          今天想完成什么？
        </div>
      </div>
      <form class="add-todo" @submit.prevent="addTodo">
        <button title="添加任务" type="submit"><Plus /></button>
        <input v-model="draft" maxlength="128" aria-label="新增待办" placeholder="添加待办" />
        <small v-if="p.tasks.length">
          <Check v-if="done === p.tasks.length" :size="12" />
          {{ done }} / {{ p.tasks.length }}
        </small>
      </form>
    </template>
    <template v-else-if="p.kind === 'countdown'">
      <div class="daysleft">
        <div class="date-ticket">
          <b>{{ Math.abs(left) }}</b>
        </div>
        <div class="countdown-label">{{ left === 0 ? '就是今天' : left > 0 ? '天后' : '天前' }}</div>
      </div>
      <input
        type="date"
        :value="p.target"
        title="修改目标日期"
        @change="
          (e) => {
            const t = (e.target as HTMLInputElement).value
            if (t) emit('patch', { target: t })
          }
        "
      />
    </template>
    <template v-else-if="p.kind === 'pomodoro'">
      <div class="timer-cluster" :class="{ running: p.end && seconds }">
        <div class="timer-gauge">
          <svg viewBox="0 0 124 124" class="progress-dial" aria-hidden="true">
            <circle r="55" cx="62" cy="62" fill="none" stroke="var(--surface-line)" stroke-width="5" />
            <circle
              r="55"
              cx="62"
              cy="62"
              fill="none"
              stroke="var(--tone)"
              stroke-width="5"
              stroke-linecap="round"
              pathLength="100"
              stroke-dasharray="100"
              :stroke-dashoffset="100 * (1 - remainingFraction)"
              transform="rotate(-90 62 62)"
            />
            <circle
              r="47.75"
              cx="62"
              cy="62"
              fill="none"
              stroke="var(--chrome)"
              opacity=".5"
              stroke-dasharray="1.1 3.9"
              stroke-width="2"
            />
          </svg>
          <div class="timer">{{ seconds === 0 ? '休息一下' : timerString(seconds) }}</div>
        </div>
      </div>
      <div class="controls">
        <button class="play" @click="timer">
          <Pause v-if="p.end && seconds" />
          <Play v-else />
          {{
            p.end && seconds ? '暂停' : seconds === p.minutes * 60 ? '开始' : seconds ? '继续' : '再来一轮'
          }}
        </button>
        <button title="重置" @click="emit('patch', { seconds: p.minutes * 60, end: 0 })">
          <RotateCcw />
        </button>
      </div>
    </template>
    <template v-else-if="p.kind === 'stats'">
      <template v-if="stats">
        <svg
          v-if="history.length >= 2"
          class="load-chart"
          viewBox="0 0 124 34"
          preserveAspectRatio="none"
          aria-label="CPU 最近负载"
          role="img"
        >
          <path d="M0 32H124M0 16H124" stroke="currentColor" stroke-dasharray="2 5" opacity=".2" />
          <polyline
            :points="trace"
            fill="none"
            stroke="var(--tone)"
            stroke-width="1.6"
            vector-effect="non-scaling-stroke"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <div class="meter">
          <span>CPU</span>
          <div><b :style="{ width: stats.cpu + '%' }" /></div>
          <strong>{{ stats.cpu }}%</strong>
        </div>
        <div class="meter" :title="formatBytes(stats.used) + ' / ' + formatBytes(stats.total)">
          <span>内存</span>
          <div><b :style="{ width: stats.memory + '%' }" /></div>
          <strong>{{ stats.memory }}%</strong>
        </div>
        <div class="speed">
          <span>
            <ArrowDown />
            {{ formatBytes(stats.down, true) }}
          </span>
          <span>
            <ArrowUp />
            {{ formatBytes(stats.up, true) }}
          </span>
        </div>
      </template>
      <div v-else class="w-muted">
        <Activity />
        桌面端读取本机数据
      </div>
    </template>
    <template v-else-if="p.kind === 'player'">
      <div class="record" aria-hidden="true">
        <span><Music2 /></span>
      </div>
      <div class="music">
        <button title="上一首" @click="control(-1)"><SkipBack /></button>
        <button class="play" title="播放或暂停" @click="control(0)">
          <Play />
          <Pause />
        </button>
        <button title="下一首" @click="control(1)"><SkipForward /></button>
      </div>
    </template>
    <template v-else-if="p.kind === 'activity'">
      <template v-if="calendarData.length">
        <div ref="activityGrid" class="squares">
          <span
            v-for="sq in calendarData"
            :key="sq.date"
            :style="{
              background: sq.v
                ? 'color-mix(in srgb, var(--tone) ' + Math.min(100, 28 + sq.v * 8) + '%, transparent)'
                : undefined,
            }"
            :title="sq.date + ' · ' + sq.v"
          />
        </div>
        <footer>{{ p.activity.reduce((n, c) => n + c, 0) }} 次贡献 · 截至 {{ p.activityEnd }}</footer>
      </template>
      <button v-else class="w-muted" @click="importActivity">
        <Import />
        导入贡献数据 JSON
      </button>
    </template>
    <template v-else-if="p.kind === 'extension' && p.plugin">
      <div class="plugin" :class="p.plugin.alignment" :style="{ color: p.plugin.color || 'inherit' }">
        <component :is="slotIcons[p.plugin.glyph]" />
        <strong>{{ lines(p.plugin.headline) }}</strong>
        <span v-if="p.plugin.caption">{{ lines(p.plugin.caption) }}</span>
        <small v-if="p.plugin.footer">{{ lines(p.plugin.footer) }}</small>
      </div>
    </template>
  </div>
</template>
<style scoped>
.widget {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: auto;
  flex-direction: column;
  --gutter: clamp(12px, 6cqw, 24px);
  padding: 4px var(--gutter) 16px;
  font-size: 14px;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}
.widget input,
.widget textarea {
  color: inherit;
  border: 0;
  background: none;
  outline: none;
  font: inherit;
  min-width: 0;
}
.widget input::placeholder,
.widget textarea::placeholder {
  color: inherit;
  opacity: 0.65;
}
.widget button,
.w-muted,
.speed,
.meter,
.speed span,
.todo,
.todo label,
.add-todo,
.month,
.music,
.controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.widget button,
.w-muted {
  font: inherit;
  border: 0;
  background: none;
  color: inherit;
  padding: 5px;
  border-radius: var(--control-radius);
  justify-content: center;
  transition:
    background-color var(--duration),
    color var(--duration),
    box-shadow var(--duration),
    transform var(--duration) var(--glide);
}
.widget button:hover {
  background: var(--edge);
}
.widget svg {
  width: 17px;
  height: 17px;
  flex: none;
}
.widget .w-muted {
  font-size: 13px;
  opacity: 0.78;
  flex-direction: column;
  gap: 9px;
  text-align: center;
}
.w-muted svg {
  color: var(--chrome);
  width: 24px;
  height: 24px;
  stroke-width: 1.6;
}
.w-clock,
.w-countdown,
.w-pomodoro,
.w-player,
.w-extension,
.w-activity,
.w-stats {
  align-items: center;
  justify-content: center;
  justify-content: safe center;
}
.w-clock {
  padding-top: 0;
  padding-bottom: clamp(9px, 10cqh, 36px);
}
.clock-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2.3cqw;
}
.clock-readout {
  min-width: 0;
  max-width: 100%;
}
.bigtime {
  display: block;
  font-weight: 530;
  font-size: clamp(31px, min(19cqw, 34cqh), 119px);
  letter-spacing: -0.057em;
  line-height: 1.03;
  white-space: nowrap;
}
.clocklabel {
  margin-top: clamp(5px, 4.5cqh, 14px);
  font-size: clamp(12px, min(4.65cqw, 9cqh), 21px);
  font-weight: 530;
  white-space: nowrap;
  letter-spacing: 0.01em;
  opacity: 0.84;
}
.clockzone {
  font-size: 12px;
  opacity: 0.72;
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.widget .dial {
  width: min(31cqw, 53cqh);
  height: min(31cqw, 53cqh);
  border-radius: 50%;
  overflow: visible;
  filter: drop-shadow(0 5px 9px color-mix(in srgb, var(--foot) 12%, transparent));
}
.dial-fill {
  fill: color-mix(in srgb, var(--board) 55%, transparent);
  stroke: color-mix(in srgb, white 49%, transparent);
  stroke-width: 1.3;
}
.seconds-display {
  display: none;
}
.w-calendar {
  padding-top: 0;
  overflow: auto;
  gap: 5px;
}
.month {
  justify-content: space-between;
  flex: none;
  margin: 0 -4px;
}
.month button {
  font-weight: 650;
  line-height: 1.22;
  font-size: clamp(12px, 4.5cqw, 17px);
}
.month button:first-child,
.month button:last-child {
  opacity: 0.7;
}
.month button svg {
  width: 15px;
  height: 15px;
}
.calendar {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  flex: 1;
  text-align: center;
  justify-items: center;
  align-items: center;
  font-size: clamp(11px, 4.55cqw, 16px);
  min-height: 153px;
  animation: month-in var(--settle) var(--glide) both;
}
@keyframes month-in {
  from {
    opacity: 0.15;
    transform: translateY(3px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.calendar b {
  display: grid;
  place-items: center;
  font-weight: 520;
  position: relative;
  z-index: 0;
  width: 100%;
  line-height: 1.22;
}
.calendar span {
  font-size: 0.88em;
  opacity: 0.68;
}
.calendar :is(b, span):nth-child(7n),
.calendar :is(b, span):nth-child(7n - 1) {
  color: var(--chrome);
}
.calendar b.current {
  color: var(--tone-ink);
  font-weight: 670;
}
.current::before {
  content: '';
  position: absolute;
  z-index: -1;
  width: clamp(17px, min(10cqw, 8.8cqh), 32px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--tone);
  box-shadow: 0 2px 6px var(--day-glow);
}
.widget button.play {
  background: var(--tone);
  color: var(--tone-ink);
  font-weight: 580;
  box-shadow:
    0 4px 11px color-mix(in srgb, var(--tone) 19%, transparent),
    inset 0 1px 0 #ffffff36;
}
.widget button.play:hover {
  filter: brightness(1.065);
  box-shadow: 0 6px 18px var(--day-glow);
}
.w-note textarea {
  width: 100%;
  flex: 1;
  min-height: 30px;
  resize: none;
  padding: 1px 0;
  line-height: 1.95;
  font-size: clamp(14px, 4.7cqw, 19px);
  user-select: text;
  background-attachment: local;
  background-image: repeating-linear-gradient(
    transparent 0 calc(1.95em - 1px),
    color-mix(in srgb, var(--ink) 9%, transparent) calc(1.95em - 1px) 1.95em
  );
}
.widget.w-note textarea:focus-visible,
.widget .add-todo input:focus-visible {
  outline: none;
}
.w-note:focus-within {
  box-shadow: inset 0 -2px var(--ring);
}
.w-tasks {
  padding-top: 5px;
  padding-bottom: clamp(8px, 5cqh, 16px);
  overflow: hidden;
}
.donebar,
.meter div {
  border-radius: 5px;
  height: 4px;
  background: var(--surface-line);
  overflow: hidden;
  flex: none;
}
.donebar span,
.meter b {
  height: 100%;
  background: var(--tone);
  border-radius: inherit;
  display: block;
  transition: width var(--settle) var(--glide);
}
.todos {
  flex: 1;
  overflow: auto;
  min-height: 0;
  margin: 6px 0;
}
.todo {
  padding: 7px 1px;
  justify-content: space-between;
  min-height: 37px;
  animation: month-in var(--settle) var(--glide);
}
.todo + .todo {
  border-top: 1px solid color-mix(in srgb, var(--ink) 7%, transparent);
}
.todo label {
  flex: 1;
  cursor: pointer;
  gap: 10px;
}
.widget .todo input {
  appearance: none;
  display: grid;
  place-items: center;
  flex: none;
  border: 1.5px solid color-mix(in srgb, var(--ink) 53%, transparent);
  width: 19px;
  height: 19px;
  margin: 0;
  border-radius: 50%;
  cursor: pointer;
  transition:
    background-color var(--duration),
    border-color var(--duration),
    transform var(--duration);
}
.todo input:checked {
  background: var(--tone);
  border-color: var(--tone);
}
.todo input:checked:after {
  content: '';
  height: 9px;
  width: 5px;
  border: solid var(--tone-ink);
  border-width: 0 1.9px 1.9px 0;
  transform: translateY(-1px) rotate(45deg);
  animation: mark var(--settle) var(--glide);
}
@keyframes mark {
  0% {
    transform: translateY(-1px) rotate(45deg) scale(0.45);
  }
  60% {
    transform: translateY(-1px) rotate(45deg) scale(1.14);
  }
}
.todo input:checked + span {
  text-decoration: line-through;
  opacity: 0.62;
}
.todo span {
  overflow-wrap: anywhere;
  transition: opacity var(--duration);
}
.todo button {
  opacity: 0;
  transition: opacity var(--duration);
}
.todo:hover button,
.todo button:focus-visible {
  opacity: 1;
}
.empty-tasks {
  height: 100%;
  min-height: 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: safe center;
  gap: 12px;
  font-size: 13px;
  color: color-mix(in srgb, var(--ink) 75%, transparent);
}
.empty-picture {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: calc(var(--control-radius) * 1.3);
  background: color-mix(in srgb, var(--board) 36%, transparent);
  box-shadow:
    inset 0 1px 0 #ffffff60,
    0 5px 12px color-mix(in srgb, var(--foot) 8%, transparent);
  color: var(--chrome);
  transform: rotate(-7deg);
}
.empty-picture svg {
  width: 26px;
  height: 26px;
  stroke-width: 1.6;
}
.add-todo {
  flex: none;
  gap: 4px;
  border: 1px solid var(--surface-line);
  background: color-mix(in srgb, var(--board) 28%, transparent);
  padding: 3px 10px 3px 4px;
  border-radius: var(--control-radius);
  transition:
    background-color var(--duration),
    box-shadow var(--duration);
}
.add-todo:focus-within {
  background: color-mix(in srgb, var(--board) 65%, transparent);
  box-shadow: 0 0 0 2px var(--ring);
}
.add-todo input {
  flex: 1;
  font-size: 13px;
}
.add-todo button {
  color: var(--chrome);
}
.add-todo small {
  opacity: 0.78;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.add-todo small svg {
  width: 12px;
  height: 12px;
  color: var(--tone);
}
.daysleft,
.date-ticket {
  display: flex;
  align-items: center;
  gap: 10px;
}
.date-ticket {
  border-radius: var(--control-radius);
  position: relative;
  overflow: hidden;
  padding: 0.1em 0.34em 0.06em;
  background: color-mix(in srgb, var(--board) 58%, transparent);
  box-shadow:
    inset 0 1px 0 #ffffff78,
    0 4px 9px color-mix(in srgb, var(--foot) 8%, transparent);
  font-size: clamp(21px, min(17cqw, 27cqh), 82px);
  letter-spacing: -0.04em;
  line-height: 1.32;
}
.date-ticket:after {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 9%;
  background: var(--tone);
}
.date-ticket b {
  font-weight: 550;
}
.countdown-label {
  font-size: clamp(13px, 5.8cqw, 21px);
}
.w-countdown input {
  text-align: center;
  opacity: 0.86;
  font-size: 13px;
  max-width: 100%;
  cursor: pointer;
  margin-top: 10px;
}
.w-pomodoro {
  gap: clamp(5px, 3cqh, 14px);
}
.timer-cluster,
.timer-gauge {
  display: grid;
  place-items: center;
  position: relative;
}
.timer-gauge {
  --gauge: min(69cqw, calc(100cqh - 110px), 235px);
  width: var(--gauge);
  height: var(--gauge);
}
.widget .progress-dial {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.progress-dial circle {
  transition: stroke-dashoffset 0.48s ease;
}
.timer {
  font-size: clamp(17px, calc(var(--gauge) * 0.222), 61px);
  font-weight: 560;
  line-height: 1.15;
  letter-spacing: -0.042em;
  white-space: nowrap;
}
.controls button {
  padding: 7px;
}
.controls button svg {
  width: 16px;
  height: 16px;
}
.controls button.play {
  padding: 7px 16px;
  border-radius: min(20px, calc(var(--control-radius) * 2));
  font-size: 13px;
}
.w-stats {
  gap: clamp(6px, 5.4cqh, 16px);
  padding-top: 0;
}
.widget .load-chart {
  width: 100%;
  height: min(19cqh, 62px);
}
.meter,
.speed {
  width: 100%;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
.meter span {
  font-size: 12px;
  font-weight: 600;
  min-width: 30px;
}
.meter div {
  flex: 1;
  height: 6px;
}
.meter strong {
  min-width: 39px;
  text-align: right;
  font-weight: 610;
}
.speed {
  flex-wrap: wrap;
  font-size: 12px;
}
.speed span {
  gap: 3px;
}
.speed svg {
  width: 14px;
  color: var(--chrome);
}
.w-player {
  gap: 10px;
}
.music {
  gap: clamp(4px, 5cqw, 20px);
}
.music .play {
  width: 43px;
  height: 43px;
  border-radius: 50%;
  padding: 0;
  gap: 1px;
}
.music .play svg {
  width: 13px;
}
.record {
  width: min(34cqw, calc(100cqh - 122px), 128px);
  aspect-ratio: 1;
  flex: none;
  border-radius: 50%;
  background:
    repeating-radial-gradient(circle at center, #132033 0 1px, transparent 1px 3px),
    conic-gradient(#141d2a, #505868, #181a25 40%, #485461 80%, #141d2a);
  box-shadow:
    0 6px 11px color-mix(in srgb, var(--shadow-hue) 22%, transparent),
    0 1px 1px #fff8;
  display: grid;
  place-items: center;
}
.record span {
  width: 46%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  color: var(--tone-ink);
  background: var(--tone);
  border-radius: 50%;
}
.record svg {
  width: 60%;
  height: 60%;
}
.w-activity {
  overflow: auto;
}
.squares {
  display: grid;
  grid-template-rows: repeat(7, 1fr);
  grid-auto-flow: column;
  gap: 3px;
  width: 100%;
  overflow-x: auto;
  padding: 8px 0;
  direction: ltr;
}
.squares span {
  min-width: 8px;
  aspect-ratio: 1;
  background: var(--surface-line);
  border-radius: 2px;
}
footer {
  font-size: 11px;
  opacity: 0.77;
}
.plugin {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: start;
  overflow-wrap: anywhere;
  gap: 5px;
}
.plugin strong {
  font-size: clamp(18px, min(11.5cqw, 21cqh), 52px);
  font-weight: 550;
  line-height: 1.16;
  letter-spacing: -0.02em;
}
.plugin.center {
  text-align: center;
  align-items: center;
}
.plugin svg {
  width: 24px;
  height: 24px;
  color: var(--chrome);
  margin-bottom: 3px;
}
.plugin small {
  opacity: 0.81;
  white-space: pre-line;
}
@container tile (max-width:235px) or (max-height:159px) {
  .widget .dial,
  .widget .seconds-display {
    display: none !important;
  }
  .clock-row {
    justify-content: center;
    text-align: center;
  }
  .clocklabel {
    margin-top: 3px;
  }
  .bigtime {
    font-size: clamp(25px, min(24cqw, 31cqh), 67px);
  }
}
@container tile (max-width:210px) {
  .widget {
    padding-left: 10px;
    padding-right: 10px;
  }
  .music {
    gap: 2px;
  }
  .add-todo small {
    display: none;
  }
  .add-todo {
    padding-right: 4px;
  }
  .month button {
    padding: 4px 2px;
  }
}
@container tile (max-height:209px) {
  .widget .load-chart,
  .empty-picture {
    display: none;
  }
  .w-tasks {
    padding-top: 0;
    padding-bottom: 7px;
  }
  .todo {
    padding: 2px;
    min-height: 28px;
  }
  .todos {
    margin: 4px 0;
  }
}
@container tile (max-height:180px) {
  .w-pomodoro,
  .w-player {
    flex-direction: row;
    gap: 8px;
    padding-block: 0 9px;
    flex-wrap: wrap;
  }
  .timer-gauge {
    --gauge: min(42cqw, 100cqh - 62px, 124px);
  }
  .record {
    width: min(23cqw, 48cqh);
  }
  .w-countdown input {
    margin-top: 3px;
  }
  .controls button.play {
    padding: 6px 10px;
  }
  .w-stats {
    gap: 5px;
  }
  .widget.w-player .music {
    gap: 1.8cqw;
  }
}
@container tile (max-height:180px) and (max-width:265px) {
  .w-player .record {
    display: none;
  }
  .timer-gauge {
    --gauge: 0px;
    width: auto;
    height: auto;
  }
  .timer {
    font-size: clamp(22px, 12cqw, 30px);
  }
  .widget .progress-dial {
    display: none;
  }
}
@container tile (max-height:145px) {
  .widget {
    padding-top: 0;
    padding-bottom: 6px;
  }
  .bigtime {
    font-size: clamp(22px, 24cqh, 33px);
  }
  .clocklabel {
    margin-top: 0;
  }
  .clockzone {
    font-size: 10px;
    margin: 0;
  }
  .w-stats {
    gap: 3px;
  }
  .speed {
    font-size: 10px;
    gap: 2px;
  }
  .daysleft {
    gap: 5px;
  }
  .w-countdown {
    flex-direction: row;
    gap: 5px;
    flex-wrap: wrap;
  }
  .date-ticket {
    font-size: 21px;
  }
  .w-countdown input {
    max-width: 122px;
  }
  .plugin {
    gap: 3px;
  }
  .plugin svg {
    display: none;
  }
  .add-todo {
    padding-block: 0;
  }
  .w-tasks .donebar {
    display: none;
  }
}
@container tile (max-height:125px) {
  .widget .progress-dial,
  .record {
    display: none;
  }
  .timer-gauge {
    --gauge: 0px;
    width: auto;
    height: auto;
  }
  .timer {
    font-size: 24px;
  }
  .controls {
    gap: 2px;
  }
  .w-activity .w-muted {
    flex-direction: row;
  }
  .w-activity .w-muted svg {
    width: 16px;
    height: 16px;
  }
}
@container tile (min-width:256px) and (min-height:107px) and (max-height:125px) {
  .w-player .record {
    display: grid;
    width: min(19cqw, 100cqh - 65px);
  }
}
</style>
