<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import {
  Plus,
  Minus,
  Monitor,
  RefreshCw,
  Info,
  Check,
  Camera,
  RotateCcw,
  Save,
  ArrowRight,
  Unlink,
  AppWindow,
  Grid3x3,
  Play,
  TriangleAlert,
} from '@lucide/vue'
import { api, mac, native } from '../bridge'
import {
  type WindowInfo,
  type IconPoint,
  type IconRule,
  type Placement,
  type Box,
  localTime,
  clone,
  restrict,
} from '../model'
import {
  screenId,
  monitors,
  screen,
  scene,
  workspace,
  monitor,
  checkpoint,
  flush,
  question,
  layoutToPercent,
  toast,
  applyWindows,
  restoreWindows,
  iconPlan,
  applyIcons,
  restoreIcons,
  originalDesktop,
  prepareBackup,
} from '../studio'
import { placements, boundBox, captureFrame, drag, changedIcons } from '../geometry'
import Landscape from './Landscape.vue'
const tab = ref<'windows' | 'icons'>('windows')
const wins = ref<WindowInfo[]>([])
const layout = ref('开发三窗')
const slots = ref<Box[]>(clone(placements[layout.value]))
const ids = ref<string[]>([])
const selected = ref(0)
const stage = ref<HTMLElement>()
const exact = ref(false)
const maxSlots = ref<boolean[]>([])
const dragState = ref<{ slot: number; x: number; y: number; start: Box; resize: boolean }>()
const points = ref<IconPoint[]>([])
const iconRule = ref<IconRule>(scene.value.icons === 'off' ? 'right' : scene.value.icons)
const gap = ref(scene.value.iconStep || 104)
const busy = ref(false),
  error = ref('')
const loadedWins = ref(false),
  loadedIcons = ref(false)
const dims = computed(() => screen.value)
const iconStage = ref<HTMLElement>()
const iconDrag = ref<{ id: string; x: number; y: number; active: boolean }>()
const highlightedIcon = ref('')
const manual = ref<IconPoint[]>(clone(scene.value.customIcons || []))
const preview = computed(() => {
  if (iconRule.value !== 'custom') return iconPlan(iconRule.value, points.value, screen.value, gap.value)
  const names = new Set(points.value.map((v) => v.id))
  return manual.value.filter((pt) => names.has(pt.id))
})
const changes = computed(() => changedIcons(preview.value, points.value))
function iconName(id: string) {
  return id.split(/[\\/]/).at(-1) || id
}
function pickIcon(e: PointerEvent, pt: IconPoint) {
  if (e.button !== 0 || !iconStage.value) return
  e.preventDefault()
  highlightedIcon.value = pt.id
  iconStage.value.setPointerCapture(e.pointerId)
  iconDrag.value = { id: pt.id, x: e.clientX, y: e.clientY, active: false }
}
function moveIcon(e: PointerEvent) {
  const current = iconDrag.value
  if (!current || !iconStage.value) return
  if (!current.active) {
    if (Math.hypot(current.x - e.clientX, current.y - e.clientY) < 3) return
    current.active = true
    if (iconRule.value !== 'custom') {
      manual.value = clone(preview.value)
      iconRule.value = 'custom'
    }
  }
  const pt = manual.value.find((p) => p.id === current.id)
  if (!pt) return
  const box = iconStage.value.getBoundingClientRect()
  const { scale, width, height, x, y } = screen.value
  const inset = Math.round(45 * scale)
  pt.x = x + Math.round(restrict(((e.clientX - box.left) / box.width) * width, inset, width - inset))
  pt.y = y + Math.round(restrict(((e.clientY - box.top) / box.height) * height, inset, height - inset))
}
function stageOriginal() {
  if (points.value.length) {
    manual.value = clone(points.value)
    iconRule.value = 'custom'
    highlightedIcon.value = ''
  }
}
const labels: Record<IconRule, string> = {
  off: '不更改',
  left: '靠左排列',
  right: '靠右排列',
  top: '从顶部分行',
  saved: '保存的位置',
  custom: '自由摆放',
}
const keys: (keyof Box)[] = ['x', 'y', 'w', 'h']
const associated = computed(() => scene.value.windows.filter((t) => t.monitor === screenId.value))
async function run(f: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await f()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    busy.value = false
  }
}
function useLayout(name: string) {
  if (!placements[name]) return
  exact.value = false
  maxSlots.value = []
  layout.value = name
  slots.value = clone(placements[name])
  selected.value = 0
  ids.value = slots.value.map((_, i) => ids.value[i] || '')
}
function useSaved() {
  const saved = associated.value
  if (!saved.length) return
  layout.value = '我的方案'
  slots.value = saved.map((s) => clone(s.slot))
  exact.value = !!saved[0]?.exact
  maxSlots.value = saved.map((s) => !!s.maximized)
  ids.value = saved.map(
    (s) =>
      (
        wins.value.find((w) => w.key === s.key && w.id === s.targetId) ||
        wins.value.filter((w) => w.key === s.key)[s.ordinal]
      )?.id || '',
  )
  selected.value = 0
}
watch([screenId, () => scene.value.id], () => {
  if (associated.value.length) useSaved()
  else useLayout('开发三窗')
  manual.value = clone(scene.value.customIcons || [])
  iconRule.value = scene.value.icons === 'off' ? 'right' : scene.value.icons
  gap.value = scene.value.iconStep || 104
  highlightedIcon.value = ''
})
watch(tab, () => (error.value = ''))
watch(
  () => originalDesktop.value?.last?.at,
  (at) => {
    if (!at) return
    wins.value = []
    points.value = []
    loadedWins.value = false
    loadedIcons.value = false
    ids.value = []
    error.value = ''
  },
)
async function scan() {
  wins.value = await api.windows(true)
  if (!originalDesktop.value || originalDesktop.value.windows === null) void prepareBackup()
  loadedWins.value = true
  if (associated.value.length) useSaved()
  else ids.value = slots.value.map((_, i) => wins.value[i]?.id || '')
  if (!wins.value.length) throw Error('未发现普通窗口。请打开应用窗口并退出全屏、最小化状态后重试。')
}
async function captureWindows() {
  wins.value = await api.windows(true)
  if (!originalDesktop.value || originalDesktop.value.windows === null) void prepareBackup()
  loadedWins.value = true
  const result = wins.value.flatMap((win) => {
    const slot = captureFrame(win, screen.value)
    return slot ? [{ win, slot }] : []
  })
  if (!result.length) throw Error('当前显示器上没有可用的普通窗口。')
  const plan = result.slice(0, 24)
  slots.value = plan.map((v) => v.slot)
  ids.value = plan.map((v) => v.win.id)
  exact.value = true
  maxSlots.value = plan.map((v) => !!v.win.maximized)
  layout.value = '当前窗口'
  selected.value = 0
  toast(
    '已读取 ' +
      plan.length +
      ' 个窗口的位置。选择「绑定场景」保存' +
      (result.length > 24 ? '，最多 24 个' : ''),
  )
}
function custom() {
  layout.value = '自定义'
  exact.value = false
  maxSlots.value = []
}
function addSlot() {
  if (slots.value.length >= 24) return
  custom()
  const n = slots.value.length
  slots.value.push({ x: 0.18 + (n % 5) * 0.055, y: 0.15 + (n % 5) * 0.055, w: 0.48, h: 0.47 })
  ids.value[n] = ''
  selected.value = n
}
function removeSlot() {
  if (slots.value.length < 2) return
  slots.value.splice(selected.value, 1)
  ids.value.splice(selected.value, 1)
  maxSlots.value.splice(selected.value, 1)
  selected.value = Math.max(0, selected.value - 1)
  layout.value = '自定义'
}
function grab(e: PointerEvent, index: number, resize = false) {
  if (e.button !== 0 || !stage.value) return
  e.preventDefault()
  selected.value = index
  stage.value.setPointerCapture(e.pointerId)
  dragState.value = { slot: index, start: clone(slots.value[index]), x: e.clientX, y: e.clientY, resize }
}
function reposition(e: PointerEvent) {
  const state = dragState.value
  if (!state || !stage.value) return
  const rect = stage.value.getBoundingClientRect()
  const x = e.clientX - state.x,
    y = e.clientY - state.y
  if (Math.abs(x) + Math.abs(y) < 3) return
  custom()
  const size = { width: 1000, height: 1000 }
  slots.value[state.slot] = drag(
    state.start,
    (1000 * x) / rect.width,
    (1000 * y) / rect.height,
    state.resize ? 'se' : 'move',
    size,
    e.altKey ? 0 : 10,
    slots.value.filter((_, i) => i !== state.slot),
    [120, 120],
  )
}
const recipe = computed<Placement[]>(() => {
  const results: Placement[] = []
  slots.value.forEach((slot, i) => {
    const w = wins.value.find((v) => v.id === ids.value[i])
    if (w && ids.value.indexOf(w.id) === i)
      results.push({
        app: w.app,
        key: w.key,
        ordinal: wins.value.filter((q) => q.key === w.key).findIndex((q) => q.id === w.id),
        slot: clone(slot),
        monitor: screenId.value,
        targetId: w.id,
        exact: exact.value,
        maximized: maxSlots.value[i] || false,
      })
  })
  return results
})
async function remember() {
  if (!recipe.value.length) return
  const others = scene.value.windows.filter((p) => p.monitor !== screenId.value)
  if (others.some((q) => recipe.value.some((v) => v.key === q.key && v.ordinal === q.ordinal)))
    throw Error('此窗口已在另一个显示器方案中，请先解除那边的绑定。')
  if (
    !(await question(
      '绑定窗口布局？',
      '用快捷键或按钮应用此场景时，将排列这些已运行的应用窗口。同一应用的多个窗口按扫描次序匹配。',
      '绑定',
    ))
  )
    return
  checkpoint()
  scene.value.windows = [...others, ...clone(recipe.value)]
  await flush()
  toast('已绑定到「' + scene.value.name + '」')
}
async function apply() {
  if (
    !(await question(
      '现在移动 ' + recipe.value.length + ' 个窗口？',
      '操作前会记录窗口原始位置，可在本页还原。',
      '排列窗口',
    ))
  )
    return
  await applyWindows(recipe.value, false)
}
function updateBox(k: keyof Box, e: Event) {
  custom()
  const copy = clone(slots.value[selected.value])
  copy[k] = (e.target as HTMLInputElement).valueAsNumber / 100
  const b = boundBox(copy, 0.16, 0.16)
  slots.value[selected.value] = b
  ;(e.target as HTMLInputElement).value = String(Math.round(b[k] * 100))
}
async function readIcons() {
  points.value = await api.icons()
  if (!originalDesktop.value || originalDesktop.value.icons === null) void prepareBackup()
  loadedIcons.value = true
  if (!points.value.length) throw Error('未读取到可排列的桌面图标。请检查桌面是否显示图标。')
}
async function capture() {
  await readIcons()
  checkpoint()
  scene.value.points = clone(points.value)
  scene.value.iconTime = Date.now()
  await flush()
  toast('已在当前场景保存 ' + points.value.length + ' 个图标的位置')
}
async function submitIcons() {
  const { next, before } = changes.value
  if (!next.length) return
  const scope = next.length === 1 ? '「' + iconName(next[0].id) + '」' : next.length + ' 个图标'
  if (
    !(await question(
      '应用原生桌面排列？',
      '只调整' + scope + '，操作前会记录原位置。系统网格可能微调坐标。',
      '开始排列',
    ))
  )
    return
  await readIcons()
  const current = new Map(points.value.map((p) => [p.id, p]))
  if (before.some((p) => current.get(p.id)?.x !== p.x || current.get(p.id)?.y !== p.y)) {
    throw Error('确认期间图标位置发生变化，请核对最新预览后再试。')
  }
  await applyIcons(next, points.value)
  await readIcons()
}
async function bindIcons() {
  if (
    !(await question(
      '将图标规则绑定到场景？',
      '今后用按钮或快捷键应用这个场景时，DeskScene 也会排列系统桌面图标。',
      '确认绑定',
    ))
  )
    return
  checkpoint()
  scene.value.icons = iconRule.value
  scene.value.iconScreen = screenId.value
  scene.value.iconStep = gap.value
  if (iconRule.value === 'custom') scene.value.customIcons = clone(preview.value)
  await flush()
  toast('已绑定原生图标规则')
}
async function undoIcons() {
  if (!(await question('恢复上次排列前的位置？', '仅恢复上次移动且仍然存在的图标。', '恢复位置'))) return
  await restoreIcons()
  await readIcons()
}
</script>
<template>
  <div class="pagebody systems">
    <div class="flex between wrap">
      <div class="switcher">
        <button :aria-pressed="tab === 'windows'" @click="tab = 'windows'">
          <AppWindow />
          应用窗口
        </button>
        <button :aria-pressed="tab === 'icons'" @click="tab = 'icons'">
          <Grid3x3 />
          系统图标
        </button>
      </div>
      <label class="flex">
        <Monitor :size="16" />
        <select
          class="input"
          aria-label="目标显示器"
          style="max-width: 220px"
          :value="screenId"
          @change="monitor(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="m in monitors" :key="m.id" :value="m.id">
            {{ m.name }} {{ m.primary ? '· 主屏' : '' }}
          </option>
        </select>
      </label>
    </div>
    <div class="msgbar" v-if="!native">
      <Info />
      浏览器演示使用示例窗口和图标。此处的操作只影响预览，不会访问或改变系统桌面。
    </div>
    <div v-if="error" class="msgbar fail">
      <TriangleAlert />
      {{ error }}
    </div>
    <template v-if="tab === 'windows'">
      <div class="msgbar" v-if="native">
        <Info />
        {{ mac ? '扫描和排列窗口需要 macOS 辅助功能授权。' : '仅支持同等权限的普通窗口。' }}
        选择布局后为区域分配已打开的窗口，最小化和全屏窗口可能无法安排。
      </div>
      <div class="layout-choices">
        <button
          v-for="(parts, name) in placements"
          :key="name"
          :aria-pressed="layout === name"
          @click="useLayout(String(name))"
        >
          <div><i v-for="(s, i) in parts" :key="i" :style="layoutToPercent(s)" /></div>
          <span>{{ name }}</span>
        </button>
      </div>
      <div class="sys-grid">
        <div class="vcol">
          <div
            ref="stage"
            class="mock-screen slots"
            :style="{ aspectRatio: dims.width + '/' + dims.height }"
            @pointermove="reposition"
            @pointercancel="dragState = undefined"
            @pointerup="dragState = undefined"
            @lostpointercapture="dragState = undefined"
          >
            <Landscape :theme="scene.theme" mini />
            <button
              class="slot"
              @pointerdown="grab($event, i)"
              v-for="(b, i) in slots"
              :key="i"
              :style="layoutToPercent(b)"
              :aria-pressed="selected === i"
              @click="selected = i"
            >
              <span>
                <b>{{ i + 1 }}</b>
                <small class="truncate">{{ wins.find((w) => w.id === ids[i])?.app || '未分配' }}</small>
              </span>
              <i class="stretch" title="拖动缩放" @pointerdown.stop="grab($event, i, true)"></i>
            </button>
          </div>
          <div class="flex between wrap">
            <strong class="h3">区域 {{ selected + 1 }} · {{ layout }}</strong>
            <div class="flex">
              <button class="btn compact" :disabled="slots.length >= 24" @click="addSlot">
                <Plus />
                添加区域
              </button>
              <button class="btn compact" :disabled="slots.length < 2" @click="removeSlot">
                <Minus />
                移除区域
              </button>
            </div>
          </div>
          <p class="hush">拖动区域或右下角调整大小，也可以输入占工作区的百分比。</p>
          <div class="coords">
            <label v-for="(k, i) in keys" :key="k" class="field">
              <span>{{ ['横向', '纵向', '宽度', '高度'][i] }} %</span>
              <input
                class="input"
                type="number"
                min="0"
                max="100"
                :value="Math.round(slots[selected][k] * 100)"
                @change="updateBox(k, $event)"
              />
            </label>
          </div>
        </div>
        <div class="pane-card vcol">
          <div class="flex between">
            <h3 class="h3">窗口分配</h3>
            <button class="btn compact" :disabled="busy" @click="run(scan)">
              <RefreshCw />
              扫描窗口
            </button>
          </div>
          <button class="btn" :disabled="busy" @click="run(captureWindows)">
            <Camera />
            读取当前窗口布局
          </button>
          <p v-if="!loadedWins" class="hush">
            扫描后选择窗口，或读取本屏已有的摆放方式。窗口标题只在本机展示。
          </p>
          <label class="field" v-for="(_, i) in slots" :key="i">
            <span>区域 {{ i + 1 }}</span>
            <select class="input" v-model="ids[i]" :disabled="!loadedWins" @focus="selected = i">
              <option value="">留空</option>
              <option
                v-for="w in wins"
                :key="w.id"
                :value="w.id"
                :disabled="ids.includes(w.id) && ids[i] !== w.id"
              >
                {{ w.app }} · {{ w.title || '无标题' }}
              </option>
            </select>
          </label>
          <div class="flex wrap">
            <button class="btn primary grow" :disabled="busy || !recipe.length" @click="run(apply)">
              <Play />
              立即排列
            </button>
            <button class="btn grow" :disabled="busy || !recipe.length" @click="run(remember)">
              <Save />
              绑定场景
            </button>
          </div>
          <button class="btn" :disabled="busy || !workspace.windowUndo?.length" @click="run(restoreWindows)">
            <RotateCcw />
            还原上次窗口位置
          </button>
        </div>
      </div>
      <div v-if="associated.length" class="pane-card flex wrap">
        <div class="grow">
          <h3 class="h3">当前屏幕已绑定</h3>
          <p class="hush">{{ associated.map((s) => s.app).join(' · ') }}</p>
        </div>
        <button class="btn" @click="useSaved">
          查看布局
          <ArrowRight />
        </button>
        <button
          class="btn danger"
          @click="
            () => {
              checkpoint()
              scene.windows = scene.windows.filter((t) => t.monitor !== screenId)
            }
          "
        >
          <Unlink />
          解除
        </button>
      </div>
    </template>
    <template v-else>
      <div class="msgbar" v-if="native">
        <Info />
        <div>
          {{
            mac
              ? '手动排列前，需在 Finder 中关闭桌面堆叠并将排序方式设为「无」。第一次读取会请求自动化授权。'
              : '请在资源管理器的桌面「查看」菜单里关闭自动排列图标。'
          }}
          收起桌面层不会撤销重排。左侧「恢复原始桌面」可还原首次备份的位置。
        </div>
      </div>
      <div class="sys-grid">
        <div class="vcol">
          <div
            class="mock-screen icons-stage"
            ref="iconStage"
            :style="{ aspectRatio: dims.width + '/' + dims.height }"
            @pointermove="moveIcon"
            @pointercancel="iconDrag = undefined"
            @pointerup="iconDrag = undefined"
            @lostpointercapture="iconDrag = undefined"
          >
            <Landscape :theme="scene.theme" mini />
            <template v-if="preview.length">
              <button
                type="button"
                class="sys-icon"
                @pointerdown="pickIcon($event, pt)"
                @focus="highlightedIcon = pt.id"
                @click="highlightedIcon = pt.id"
                :aria-pressed="highlightedIcon === pt.id"
                v-for="pt in preview.filter(
                  (v) =>
                    v.x >= dims.x &&
                    v.x <= dims.x + dims.width &&
                    v.y >= dims.y &&
                    v.y <= dims.y + dims.height,
                )"
                :key="pt.id"
                :title="iconName(pt.id)"
                :style="{
                  left: 'clamp(10px, ' + (100 * (pt.x - dims.x)) / dims.width + '%, calc(100% - 10px))',
                  top: 'clamp(10px, ' + (100 * (pt.y - dims.y)) / dims.height + '%, calc(100% - 10px))',
                }"
              ></button>
            </template>
            <div v-else class="read-icons">
              <button class="btn" :disabled="busy" @click="run(readIcons)">
                <RefreshCw />
                {{ loadedIcons ? '重新读取' : '读取桌面图标' }}
              </button>
            </div>
          </div>
          <div class="flex between wrap">
            <span class="hush">已读取 {{ points.length }} 个 · 将移动 {{ changes.next.length }} 个</span>
            <button class="btn compact" :disabled="busy" @click="run(readIcons)">
              <RefreshCw />
              刷新
            </button>
          </div>
          <div class="flex between">
            <span class="hush truncate">
              {{ highlightedIcon ? iconName(highlightedIcon) : '拖动预览图标可以自由摆放。' }}
            </span>
            <button class="btn compact" :disabled="!points.length || busy" @click="stageOriginal">
              从现状编辑
            </button>
          </div>
          <p class="hush">
            图标重排不会移动硬盘文件。还原位置依赖文件名和显示器，改名、删除或已断开的屏幕可能无法恢复。
          </p>
        </div>
        <div class="pane-card vcol">
          <h3 class="h3">原生图标排列</h3>
          <label class="field">
            <span>方式</span>
            <select class="input" v-model="iconRule">
              <option
                v-for="k in ['left', 'right', 'top', 'saved', 'custom'] as const"
                :key="k"
                :value="k"
                :disabled="(k === 'saved' && !scene.points.length) || (k === 'custom' && !manual.length)"
              >
                {{ labels[k] }}
              </option>
            </select>
          </label>
          <label class="field" v-if="iconRule !== 'saved' && iconRule !== 'custom'">
            <span class="field-value">
              图标间距
              <b>{{ gap }} px</b>
            </span>
            <input type="range" v-model.number="gap" min="80" max="180" step="4" />
          </label>
          <button class="btn" :disabled="busy" @click="run(capture)">
            <Camera />
            保存当前位置快照
          </button>
          <p v-if="scene.points.length" class="hush">
            此场景快照 · {{ scene.points.length }} 个图标
            {{ scene.iconTime ? localTime(scene.iconTime) : '' }}
          </p>
          <div class="flex wrap">
            <button
              class="btn primary grow"
              :disabled="!changes.next.length || busy"
              @click="run(submitIcons)"
            >
              <Check />
              应用排列
            </button>
            <button class="btn grow" :disabled="!preview.length || busy" @click="run(bindIcons)">
              <Save />
              绑定场景
            </button>
          </div>
          <div class="rule"></div>
          <button class="btn" :disabled="!workspace.iconUndo?.points.length || busy" @click="run(undoIcons)">
            <RotateCcw />
            还原上次排列
          </button>
          <span class="footnote" v-if="workspace.iconUndo">
            上一次自动备份 · {{ localTime(workspace.iconUndo.time) }}
          </span>
        </div>
      </div>
      <div v-if="scene.icons !== 'off'" class="pane-card flex between">
        <span>已绑定 · {{ labels[scene.icons] }}</span>
        <button
          class="btn danger"
          @click="
            () => {
              checkpoint()
              scene.icons = 'off'
            }
          "
        >
          <Unlink />
          解除绑定
        </button>
      </div>
    </template>
  </div>
</template>
<style scoped>
.systems {
  container: systems/inline-size;
}
.layout-choices {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 9px;
}
.layout-choices button {
  flex-direction: column;
  border-radius: 10px;
  color: var(--soft);
  font-size: 12px;
  border: 1px solid var(--line);
  background: var(--float);
  padding: 11px 4px 9px;
  overflow: hidden;
}
.layout-choices button:hover,
.layout-choices button[aria-pressed='true'] {
  color: var(--accent);
  background: var(--accent-pale);
  border-color: var(--accent);
}
.layout-choices button div {
  width: 43px;
  height: 26px;
  position: relative;
}
.layout-choices i {
  position: absolute;
  border: 1px solid transparent;
  background: color-mix(in srgb, currentColor 72%, transparent);
  background-clip: padding-box;
  border-radius: 4px;
}
.sys-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.32fr) minmax(270px, 1fr);
  gap: 22px;
  align-items: start;
}
.mock-screen {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  width: 100%;
  max-height: 405px;
  min-height: 170px;
}
.slots {
  touch-action: none;
  user-select: none;
}
.slot {
  position: absolute;
  z-index: 1;
  padding: 5px;
  cursor: grab;
}
.slot:active {
  cursor: grabbing;
}
.slot[aria-pressed='true'] {
  z-index: 2;
}
.stretch {
  position: absolute;
  bottom: 7px;
  right: 7px;
  width: 21px;
  height: 21px;
  cursor: nwse-resize;
}
.stretch:after {
  content: '';
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 9px;
  height: 9px;
  border-bottom: 2px solid #177d6a;
  border-right: 2px solid #177d6a;
  border-radius: 0 0 4px 0;
}
.slot span {
  background: #f6f9f9d9;
  box-shadow: inset 0 0 0 1px #fff9;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  height: 100%;
  color: #17292b;
  overflow: hidden;
}
.slot[aria-pressed='true'] span {
  box-shadow: inset 0 0 0 3px #0b8d72;
  background: #e0f8f2e8;
}
.slot b {
  font-size: 15px;
  color: #105845;
}
.slot small {
  font-size: 12px;
  max-width: 94%;
}
.coords {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 7px;
}
.read-icons {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}
.icons-stage {
  touch-action: none;
  user-select: none;
}
.sys-icon[aria-pressed='true'],
.sys-icon:hover {
  outline: 2px solid #13ae84;
  outline-offset: 3px;
  z-index: 3;
}
.sys-icon {
  cursor: grab;
  position: absolute;
  transform: translate(-50%, -50%);
  width: 3.2%;
  aspect-ratio: 1;
  background: #fff;
  border-radius: 15%;
  box-shadow: 0 2px 5px #02242e30;
}
.sys-icon:after {
  content: '';
  position: absolute;
  left: 12%;
  top: 27%;
  width: 76%;
  height: 57%;
  background: #61b8df;
  border-radius: 10%;
}
@container systems (max-width:730px) {
  .layout-choices {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .sys-grid {
    grid-template-columns: 1fr;
  }
  .mock-screen {
    max-height: 280px;
  }
}
</style>
