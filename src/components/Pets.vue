<script setup lang="ts">
import { computed, ref, onBeforeUnmount, watch } from 'vue'
import {
  PawPrint,
  MoonStar,
  Sun,
  Heart,
  Music2,
  PartyPopper,
  ArrowRight,
  RotateCcw,
  Plus,
  PenLine,
  Check,
  Palette,
  Monitor,
  MousePointer2,
  LockKeyhole,
  Link2,
  Footprints,
  HeartHandshake,
} from '@lucide/vue'
import {
  scene,
  screen,
  current,
  screenId,
  checkpoint,
  addScene,
  goto,
  monitor,
  monitors,
  previewTrip,
} from '../studio'
import { ensureLayout, type PetKind, type PetSettings } from '../model'
import { useClock } from '../runtime'
import { breeds, species, petDefaults, shortName, petName, charms, type PetMood } from '../pets/companions'
import { themeCSS } from '../themes'
import Landscape from './Landscape.vue'
import PetAvatar from '../pets/PetAvatar.vue'

const original = petDefaults([])
const config = computed(() => current.value?.pets || original)
const theme = computed(() => scene.value.theme)
const enabled = computed(() => Boolean(config.value.enabled && config.value.members.length))
const show = (id: PetKind) => enabled.value && config.value.members.includes(id)
const modes = [
  { key: 'calm', label: '安静', info: '静态表情，陪你安静工作' },
  { key: 'gentle', label: '轻柔', info: '偶尔出门散步，平时在卡片上歇脚' },
  { key: 'playful', label: '活泼', info: '经常走动，遇到伙伴会一起玩' },
] as const
const habits = computed(() => modes.find((m) => m.key === config.value.mode)!)
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduced = ref(reduceQuery.matches)
const changeMotion = () => {
  reduced.value = reduceQuery.matches
}
reduceQuery.addEventListener('change', changeMotion)
onBeforeUnmount(() => reduceQuery.removeEventListener('change', changeMotion))
const now = useClock(
  (at) => current.value?.panels.some((p) => p.kind === 'pomodoro' && p.end > at.getTime()) ?? false,
)
const stopReason = computed(() => {
  if (!enabled.value) return '先选一位伙伴上桌'
  if (current.value?.off || scene.value.hidden) return '请先显示此屏的布局'
  if (reduced.value) return '系统已启用减少动态效果'
  if (!theme.value.motion) return '当前主题已关闭动效'
  if (config.value.mode === 'calm') return '安静模式下留在原位'
  if (config.value.fixed) return '已锁定位置，暂停散步'
  if (
    config.value.linked &&
    current.value?.panels.some((p) => p.kind === 'pomodoro' && p.end > now.value.getTime())
  )
    return '专注期间一起小憩'
  return ''
})
const positions = computed(() => Object.keys(config.value.homes).length)
function modify(fn: (p: PetSettings) => void) {
  checkpoint()
  const l = ensureLayout(scene.value, screenId.value)
  if (!l.pets) l.pets = petDefaults([])
  fn(l.pets)
}
function group() {
  modify((p) => {
    if (!p.members.length) p.members = [...breeds]
    p.enabled = !p.enabled
  })
}
function toggle(id: PetKind) {
  const wasOn = show(id)
  modify((p) => {
    p.members = breeds.filter((k) => (k === id ? !wasOn : p.enabled && p.members.includes(k)))
    p.enabled = p.members.length > 0
  })
  if (!wasOn) test(id, 'wave')
}
const slider = ref<number>()
function resize(e: Event) {
  slider.value = undefined
  const size = Number((e.currentTarget as HTMLInputElement).value)
  if (size !== config.value.size) modify((p) => (p.size = size))
}
const proportion = computed(
  () =>
    1 +
    ((slider.value ?? config.value.size) - 112) *
      ((slider.value ?? config.value.size) > 112 ? 0.0017 : 0.005),
)
const trial = ref<Partial<Record<PetKind, PetMood>>>({})
const timers = new Map<PetKind, number>()
const showing = ref<PetMood>()
const actions = [
  { m: 'happy', icon: Heart, label: '摸摸' },
  { m: 'cheer', icon: PartyPopper, label: '庆祝' },
  { m: 'dance', icon: Music2, label: '律动' },
  { m: 'sleep', icon: MoonStar, label: '小憩' },
] as const
function test(id: PetKind, mood: PetMood, delay = 0) {
  clearTimeout(timers.get(id))
  delete trial.value[id]
  const animate = () => {
    trial.value[id] = mood
    timers.set(
      id,
      window.setTimeout(
        () => {
          delete trial.value[id]
          if (!Object.keys(trial.value).length) showing.value = undefined
        },
        mood === 'sleep' ? 4600 : mood === 'dance' ? 2900 : 1400,
      ),
    )
  }
  if (delay) timers.set(id, window.setTimeout(animate, delay))
  else animate()
}
function rehearse(m: PetMood) {
  const action = m === 'sleep' && showing.value === m ? 'wake' : m
  showing.value = action
  breeds.forEach((id, i) => test(id, action, 45 + i * 125))
}
function pet(id: PetKind) {
  const mood = trial.value[id]
  test(id, mood === 'happy' ? 'play' : mood === 'sleep' ? 'wake' : 'happy')
}
const vFocus = {
  mounted(el: HTMLInputElement) {
    el.focus()
    el.select()
  },
}
const rename = ref<PetKind>(),
  draft = ref('')
function begin(id: PetKind) {
  rename.value = id
  draft.value = petName(id, config.value)
}
function save(id: PetKind) {
  if (rename.value !== id) return
  const name = shortName(draft.value) || species[id].name
  if (name !== petName(id, config.value)) {
    modify((p) => {
      if (name === species[id].name) delete p.names[id]
      else p.names[id] = name
    })
  }
  rename.value = undefined
}
function reset() {
  for (const timer of timers.values()) clearTimeout(timer)
  timers.clear()
  rename.value = undefined
  trial.value = {}
  showing.value = undefined
}
watch([screenId, () => scene.value.id], reset)
onBeforeUnmount(reset)
</script>
<template>
  <div class="pagebody pet-room">
    <section class="room">
      <div class="flex between pet-tools">
        <div class="flex screen-info">
          <Monitor :size="17" />
          <select
            v-if="monitors.length > 1"
            class="input"
            aria-label="宠物所在屏幕"
            :value="screenId"
            @change="monitor(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="m in monitors" :key="m.id" :value="m.id">
              {{ m.primary ? '主屏 · ' : '' }}{{ m.name }}
            </option>
          </select>
          <b class="truncate" v-else>{{ screen.primary ? '主屏幕' : screen.name }}</b>
          <span class="hush">{{ enabled ? config.members.length + ' 只在桌面上' : '暂未上桌' }}</span>
        </div>
        <div class="flex">
          <button class="btn" title="保留当前场景，另建一个有三只宠物的桌面" @click="addScene('friends')">
            <Plus />
            新建伙伴时光
          </button>
          <button class="btn" :class="{ primary: !enabled }" @click="group">
            <MoonStar v-if="enabled" />
            <Sun v-else />
            {{
              enabled
                ? '全部休息'
                : config.members.length && config.members.length < 3
                  ? '唤回伙伴'
                  : '一起上桌'
            }}
          </button>
        </div>
      </div>
      <div class="room-card">
        <div class="pet-stage" :style="themeCSS(theme)">
          <Transition name="horizon" :css="theme.motion">
            <Landscape :key="theme.art" :theme="theme" mini />
          </Transition>
          <button class="pet-costume" @click="goto('themes')" title="去外观主题换装">
            <Palette :size="14" />
            {{ theme.name }}　·　{{ charms[theme.art].name }}
            <ArrowRight :size="13" />
          </button>
          <div v-for="id in breeds" :key="id" class="pet-portrait">
            <button
              :aria-label="'逗逗' + petName(id, config)"
              :style="{ '--pet-scale': proportion }"
              class="pet-model"
              @click="pet(id)"
            >
              <PetAvatar
                :theme="theme"
                :breed="id"
                :mood="trial[id] || 'idle'"
                :still="config.mode === 'calm'"
              />
            </button>
          </div>
        </div>
        <div class="squad">
          <article v-for="id in breeds" :key="id">
            <div class="flex between">
              <form v-if="rename === id" class="flex name-edit" @submit.prevent="save(id)">
                <input
                  class="input"
                  v-model="draft"
                  :placeholder="species[id].name"
                  maxlength="24"
                  aria-label="宠物昵称"
                  @keydown.esc.stop.prevent="rename = undefined"
                  v-focus
                  @blur="save(id)"
                />
                <button class="icon sm" title="保存昵称" type="submit" @mousedown.prevent><Check /></button>
              </form>
              <button
                v-else
                class="friend-title"
                :title="'修改' + species[id].name + '的昵称'"
                @click="begin(id)"
              >
                <b class="truncate">{{ petName(id, config) }}</b>
                <span class="hush">{{ species[id].label }}</span>
                <PenLine :size="12" />
              </button>
              <input
                type="checkbox"
                class="toggle"
                :aria-label="'显示' + species[id].name"
                :checked="show(id)"
                @change="toggle(id)"
              />
            </div>
            <p class="hush">{{ species[id].line }}</p>
          </article>
        </div>
        <div class="rehearsal flex between">
          <span class="flex">
            <PawPrint :size="16" />
            动作预览
          </span>
          <div class="flex">
            <button
              v-for="a in actions"
              :key="a.m"
              class="subtle"
              :class="{ active: showing === a.m }"
              @click="rehearse(a.m)"
            >
              <component :is="a.icon" :size="15" />
              {{ a.m === 'sleep' && showing === 'sleep' ? '唤醒' : a.label }}
            </button>
            <button
              class="subtle stroll-action"
              :disabled="!!stopReason"
              :title="stopReason || '在全屏预览中试走一次'"
              @click="previewTrip"
            >
              <Footprints :size="15" />
              预览散步
            </button>
          </div>
        </div>
      </div>
      <div v-if="enabled && (scene.hidden || current?.off)" class="msgbar">
        <span class="grow">当前{{ scene.hidden ? '场景已隐藏' : '屏幕已停用' }}，宠物会一起隐藏。</span>
        <button class="btn compact" @click="goto('design')">查看布局</button>
      </div>
      <div class="settings-row">
        <section class="pane-card">
          <div class="flex between">
            <b class="h3">活动节奏</b>
            <div class="steps">
              <button
                v-for="m in modes"
                :key="m.key"
                :aria-pressed="config.mode === m.key"
                @click="config.mode !== m.key && modify((p) => (p.mode = m.key))"
              >
                {{ m.label }}
              </button>
            </div>
          </div>
          <p class="hush">{{ theme.motion ? habits.info : '当前主题已关闭动效' }}</p>
          <div class="size-row">
            <label for="pet-size" class="h3">大小</label>
            <input
              id="pet-size"
              type="range"
              min="64"
              max="160"
              step="4"
              :value="slider ?? config.size"
              @input="slider = Number(($event.target as HTMLInputElement).value)"
              @change="resize"
            />
            <span class="hush">{{ slider ?? config.size }} px</span>
          </div>
          <label class="flex stroll-setting" title="在桌面或全屏预览里自动走动，结束后回到原位">
            <Footprints :size="16" />
            <b class="h3 grow">自由散步</b>
            <input
              type="checkbox"
              class="toggle"
              :checked="config.roam"
              @change="modify((p) => (p.roam = !p.roam))"
            />
          </label>
        </section>
        <section class="pane-card options">
          <label class="flex">
            <Link2 :size="16" />
            <b class="h3 grow">组件联动</b>
            <input
              class="toggle"
              type="checkbox"
              :checked="config.linked"
              @change="modify((p) => (p.linked = !p.linked))"
            />
          </label>
          <p class="hush">完成待办时庆祝，专注计时期间一起打盹。</p>
          <div class="flex placement">
            <button
              title="清除本屏宠物的手动位置"
              class="subtle"
              :disabled="!positions"
              @click="modify((p) => (p.homes = {}))"
            >
              <RotateCcw :size="13" />
              自动归位
            </button>
            <label class="flex">
              <LockKeyhole :size="15" />
              <b class="h3 grow">锁定位置</b>
              <input
                class="toggle"
                type="checkbox"
                :checked="config.fixed"
                @change="modify((p) => (p.fixed = !p.fixed))"
              />
            </label>
          </div>
          <label class="flex stroll-setting" title="散步时和同伴蹭蹭、击掌或传星星">
            <HeartHandshake :size="16" />
            <b class="h3 grow">伙伴互动</b>
            <input
              type="checkbox"
              class="toggle"
              :checked="config.social"
              @change="modify((p) => (p.social = !p.social))"
            />
          </label>
        </section>
      </div>
      <footer class="flex between">
        <p class="hush flex">
          <MousePointer2 :size="16" />
          {{
            stopReason ||
            (config.roam
              ? '在桌面和全屏预览中散步，结束后自己回家。拖到组件上可换位置。'
              : '自动散步已关闭，点「预览散步」可试走一次。')
          }}
        </p>
        <button class="subtle" @click="goto('design')">
          回到布局
          <ArrowRight :size="14" />
        </button>
      </footer>
    </section>
  </div>
</template>
<style scoped>
.stroll-setting {
  border-top: 1px solid var(--line);
  margin-top: 9px;
  gap: 8px;
  cursor: pointer;
  min-height: 32px;
  padding-top: 9px;
}
.stroll-action:not(:disabled) {
  color: var(--accent);
}
@container (max-width:680px) {
  .rehearsal > span {
    display: none;
  }
  .rehearsal > div {
    width: 100%;
    justify-content: space-between;
    gap: 2px;
  }
  .rehearsal .subtle {
    white-space: nowrap;
  }
}
.room {
  max-width: 1040px;
  margin: 0 auto;
  container-type: inline-size;
  display: grid;
  gap: 17px;
}
.screen-info {
  min-width: 0;
}
.screen-info b {
  font-weight: 560;
}
.screen-info .hush {
  white-space: nowrap;
}
.screen-info select {
  max-width: 165px;
}
.pet-tools {
  gap: 12px;
}
.room-card {
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--float);
  box-shadow: 0 4px 14px #22342806;
  overflow: hidden;
  min-width: 0;
}
.pet-stage,
.squad {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.pet-stage {
  position: relative;
  isolation: isolate;
  min-height: clamp(189px, 27cqw, 280px);
  overflow: hidden;
  align-items: end;
  background: var(--sky);
}
.pet-costume {
  color: white;
  text-shadow: 0 1px 4px #17273444;
  background: #15233252;
  border: 1px solid #fff4;
  border-radius: 24px;
  backdrop-filter: blur(19px);
  font-size: 12px;
  height: 28px;
  padding: 0 11px;
  position: absolute;
  top: 14px;
  left: 17px;
  z-index: 2;
}
.pet-costume:hover {
  background: #1523327d;
}
.pet-portrait {
  padding-top: 47px;
  position: relative;
  display: flex;
  justify-content: center;
  align-items: end;
  width: 100%;
  padding-bottom: clamp(29px, 4cqw, 43px);
}
.pet-portrait::before {
  content: '';
  border-radius: 50%;
  position: absolute;
  bottom: clamp(12px, 2.2cqw, 24px);
  width: 69%;
  height: clamp(31px, 4cqw, 44px);
  background: linear-gradient(145deg, #fff9, #fff3 63%, #fff8);
  backdrop-filter: blur(14px) saturate(1.1);
  border: 1px solid #ffffffdb;
  box-shadow:
    inset 0 -3px 1px #fff4,
    0 6px 0 #ffffff24,
    0 12px 28px #081e3936;
}
.pet-model {
  display: block;
  position: relative;
  width: min(72%, 251px);
  aspect-ratio: 5/4;
  cursor: pointer;
  border-radius: 50%;
}
.pet-model .friend-art {
  transform: scale(var(--pet-scale, 1));
  transform-origin: center bottom;
  transition: transform 0.24s cubic-bezier(0.2, 0.86, 0.32, 1);
}
.pet-model:hover {
  --pet-tilt: 4deg;
  --pet-y: 1px;
}
.pet-portrait:nth-child(odd) .pet-model .friend-art {
  transform: scale(var(--pet-scale, 1));
  transform-origin: center bottom;
  transition: transform 0.24s cubic-bezier(0.2, 0.86, 0.32, 1);
}
.pet-model:hover {
  --pet-tilt: -4deg;
}
.squad {
  padding: 15px 0 13px;
}
.squad article {
  min-width: 0;
  padding: 0 clamp(14px, 2.35cqw, 28px);
}
.squad article + article {
  border-left: 1px solid var(--line);
}
.friend-title {
  min-width: 0;
  height: 32px;
  gap: 8px;
}
.friend-title b {
  font-size: 17px;
  font-weight: 630;
}
.friend-title .hush {
  white-space: nowrap;
}
.friend-title svg {
  color: var(--dim);
  opacity: 0.72;
}
.friend-title:hover,
.friend-title:hover svg {
  color: var(--accent);
  opacity: 1;
}
.squad article p {
  margin-top: 4px;
}
.name-edit {
  min-width: 0;
  gap: 2px;
}
.name-edit .input {
  min-height: 30px;
  height: 32px;
}
.rehearsal {
  padding: 7px clamp(14px, 2.35cqw, 28px);
  border-top: 1px solid var(--line);
  font-size: 13px;
  color: var(--soft);
  background: color-mix(in srgb, var(--side) 38%, transparent);
}
.rehearsal .subtle {
  min-height: 30px;
  font-size: 13px;
  padding: 0 10px;
}
.rehearsal .active {
  color: var(--accent);
}
.settings-row {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.settings-row .pane-card {
  padding: 16px clamp(14px, 2.35cqw, 28px);
  display: flex;
  flex-direction: column;
}
.settings-row p {
  margin: 4px 0 11px;
}
.size-row,
.placement {
  margin-top: auto;
  display: flex;
  gap: 14px;
  align-items: center;
  padding-top: 11px;
  border-top: 1px solid var(--line);
  min-height: 42px;
}
.size-row label,
.size-row .hush {
  white-space: nowrap;
}
.size-row .hush {
  min-width: 44px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.size-row input {
  min-width: 40px;
}
.options > label {
  min-height: 36px;
}
.placement .subtle {
  min-height: 28px;
  order: 2;
  padding: 0;
}
.options label {
  cursor: pointer;
}
.placement label {
  display: contents;
}
.placement {
  display: grid;
  grid-template-columns: 16px auto min-content 32px;
  gap: 8px;
}
.placement .subtle {
  grid-column: 3;
  grid-row: 1;
}
.placement label .toggle {
  grid-column: 4;
  grid-row: 1;
}
footer {
  margin-top: -6px;
}
footer button {
  white-space: nowrap;
}
@container (max-width:740px) {
  .squad article {
    padding: 0 14px;
  }
  .friend-title {
    gap: 5px;
  }
  .friend-title b {
    font-size: 15px;
  }
  .steps button {
    padding: 7px 10px;
  }
  .settings-row {
    gap: 12px;
  }
  .screen-info select {
    max-width: 117px;
  }
}
@container (max-width:615px) {
  .screen-info .hush,
  .friend-title .hush {
    display: none;
  }
  .squad article {
    padding: 0 11px;
  }
  .steps button {
    padding: 7px 8px;
  }
  .rehearsal .subtle {
    padding: 0 6px;
  }
  .pet-portrait {
    padding-bottom: 26px;
  }
  .size-row {
    gap: 8px;
  }
  .pet-tools .btn {
    padding: 0 8px;
  }
  .pet-stage {
    min-height: 171px;
  }
}
@container (max-width:515px) {
  .settings-row {
    grid-template-columns: 1fr;
  }
  .rehearsal > span,
  .pet-tools .screen-info {
    display: none;
  }
  .pet-tools {
    justify-content: center;
  }
}
@media (max-height: 780px) {
  .stroll-setting {
    margin-top: 5px;
    padding-top: 4px;
    min-height: 29px;
  }
  .pet-room {
    padding: 11px 20px;
  }
  .room {
    gap: 12px;
  }
  .pet-stage {
    min-height: 181px;
  }
  .pet-model {
    max-width: 170px;
  }
  .squad {
    padding: 10px 0;
  }
  .settings-row .pane-card {
    padding: 11px 16px;
  }
  .settings-row p {
    margin: 2px 0 7px;
  }
  .size-row,
  .placement {
    padding-top: 6px;
    min-height: 36px;
  }
  .pet-costume {
    top: 9px;
    left: 14px;
  }
  footer {
    margin-top: -4px;
  }
  .pet-portrait {
    padding-bottom: 28px;
  }
  .pet-portrait::before {
    bottom: 11px;
    height: 34px;
  }
}
@media (max-height: 720px) {
  .pet-stage {
    min-height: 162px;
  }
  .pet-model {
    max-width: 144px;
  }
  .pet-portrait {
    padding: 42px 0 23px;
  }
  .pet-portrait::before {
    bottom: 8px;
    height: 29px;
  }
  .pet-costume {
    height: 25px;
  }
  .room {
    gap: 10px;
  }
}
</style>
