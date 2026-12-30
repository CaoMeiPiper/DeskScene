<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount, onMounted } from 'vue'
import {
  WandSparkles,
  Plus,
  StretchHorizontal,
  Undo2,
  Redo2,
  Maximize,
  Monitor,
  Check,
  ChevronDown,
  SlidersHorizontal,
  Copy,
  LockKeyhole,
  UnlockKeyhole,
  Trash2,
  ArrowUpToLine,
  Grid2X2,
  ArrowRight,
  X,
  FolderPlus,
  EyeOff,
  Eye,
  MoveDiagonal,
} from '@lucide/vue'
import Board from './Board.vue'
import Tidy from './Tidy.vue'
import Inspector from './Inspector.vue'
import Landscape from './Landscape.vue'
import {
  scene,
  screen,
  screenId,
  monitors,
  panels,
  selected,
  sheet,
  select,
  dismiss,
  prefs,
  gotoPreview,
  undo,
  canUndo,
  canRedo,
  monitor,
  current,
  copyScreen,
  add,
  patch,
  tempMenu,
  checkpoint,
  remove,
  replicate,
  toFront,
  pack,
  goto,
  focus,
  workspace,
  attempt,
  toast,
} from '../studio'
import { type Kind, kindNames, clone, ensureLayout } from '../model'
import { layouts, widgetIcons } from '../icons'
import { themes, builtins } from '../themes'
import { api } from '../bridge'
const insp = computed(() => !!selected.value && sheet.value === 'inspect')
const screenBox = computed({
  get: () => sheet.value === 'screens',
  set: (open: boolean) => {
    sheet.value = open ? 'screens' : ''
  },
})
const extras = computed(() =>
  Object.keys(scene.value.layouts).filter(
    (k) => k !== screenId.value && scene.value.layouts[k].panels.length,
  ),
)
const desc: Record<Kind, string> = {
  files: '文件夹映射或快捷入口',
  clock: '本地时间或世界时钟',
  calendar: '浏览月份和日期',
  tasks: '逐项勾选，跟踪进度',
  note: '保存随手记录',
  stats: 'CPU、内存与实时网速',
  countdown: '还剩多少天',
  pomodoro: '自定义专注时长',
  player: '控制本机音乐播放',
  activity: '导入 GitHub 贡献记录',
  extension: '添加自定义组件',
}
const kinds = (Object.keys(kindNames) as Kind[]).filter((k) => k !== 'extension')
const floatingStyle = computed(() => ({
  left: Math.min(tempMenu.value?.x || 0, window.innerWidth - 200) + 'px',
  top: Math.max(8, Math.min(tempMenu.value?.y || 0, window.innerHeight - 258)) + 'px',
}))
function runMenu(command: 'lock' | 'collapse' | 'duplicate' | 'raise' | 'remove') {
  const p = selected.value
  dismiss()
  if (!p) return
  if (command === 'lock') patch(p, { locked: !p.locked })
  if (command === 'collapse') patch(p, { collapsed: !p.collapsed })
  if (command === 'duplicate') replicate(p)
  if (command === 'raise') toFront(p)
  if (command === 'remove') void remove(p)
}
function configure() {
  if (!selected.value) return
  tempMenu.value = null
  sheet.value = 'inspect'
}
function addKind(k: Kind) {
  const p = add(k)
  if (p && (k === 'files' || k === 'activity' || k === 'countdown')) {
    select(p.id, true)
  }
}
function toggleMonitor() {
  checkpoint()
  const l = ensureLayout(scene.value, screenId.value)
  l.off = !l.off
}
async function folder() {
  const pick = await api.pick<{ name: string; id: string }>('folder')
  if (pick) add('files', { title: pick.name || '文件夹', source: pick.id })
}
const trying = ref<number>()
const preview = computed(() => {
  const t = trying.value === undefined ? undefined : themes[trying.value]
  if (!t || t.id === scene.value.theme.id) return
  return { ...t, motion: scene.value.theme.motion && t.motion }
})
let trial = 0
function cancelOnEscape(e: KeyboardEvent) {
  if (e.key === 'Escape') clearPreview()
}
onMounted(() => {
  window.addEventListener('keydown', cancelOnEscape)
  window.addEventListener('blur', clearPreview)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', cancelOnEscape)
  window.removeEventListener('blur', clearPreview)
})
function clearPreview() {
  clearTimeout(trial)
  trying.value = undefined
}
function tryTheme(i: number, event: PointerEvent | FocusEvent) {
  if ('pointerType' in event && event.pointerType === 'touch') return
  if (event.type === 'focus' && !(event.currentTarget as HTMLElement).matches(':focus-visible')) return
  clearTimeout(trial)
  trial = window.setTimeout(() => {
    trying.value = i
  }, 190)
}
watch([() => scene.value.id, () => scene.value.theme, selected, focus, sheet, screenId], clearPreview)
onBeforeUnmount(clearPreview)
function changeTheme(i: number) {
  clearPreview()
  const next = { ...themes[i], motion: scene.value.theme.motion && themes[i].motion }
  if (JSON.stringify(scene.value.theme) === JSON.stringify(next)) return
  checkpoint()
  scene.value.theme = clone(next)
}
function moveToScreen(id: string) {
  if (!selected.value) return
  const l = ensureLayout(scene.value, id)
  if (l.panels.length >= 48) {
    toast('目标屏幕已满')
    return
  }
  checkpoint()
  l.panels.push(selected.value)
  l.off = false
  panels.value.splice(panels.value.indexOf(selected.value), 1)
  monitor(id)
}
function chooseMonitor(id: string) {
  monitor(id)
  screenBox.value = false
}
</script>
<template>
  <div class="studio" :class="{ focus }">
    <div class="studio-left">
      <div v-if="!focus" class="design-tools">
        <div class="flex">
          <button class="btn" @click="sheet = 'add'">
            <Plus />
            添加组件
          </button>
          <button class="btn" @click="sheet = 'arrange'">
            <StretchHorizontal />
            自动布局
            <ChevronDown :size="13" />
          </button>
          <button class="btn tidy-trigger" title="一键整理" @click="sheet = 'tidy'">
            <WandSparkles />
            <span>一键整理</span>
          </button>
          <div class="divider"></div>
          <button title="撤销　⌘ / Ctrl + Z" class="icon" :disabled="!canUndo" @click="undo()">
            <Undo2 />
          </button>
          <button title="重做　⌘ / Ctrl + Shift + Z" class="icon" :disabled="!canRedo" @click="undo(true)">
            <Redo2 />
          </button>
        </div>
        <div class="flex">
          <button class="monitor-picker subtle" title="显示器布局" @click="screenBox = true">
            <Monitor :size="16" />
            <span>{{ screen.primary ? '主显示器' : screen.name }}</span>
            <ChevronDown :size="14" />
          </button>
          <button title="全屏预览" class="icon" @click="gotoPreview"><Maximize /></button>
        </div>
      </div>
      <div class="stage-zone">
        <Board :scene="scene" :monitor="screen" :prefs="prefs" :zoom="focus" :preview="preview" />
      </div>
      <template v-if="!focus">
        <div class="tool-foot">
          <div class="flex">
            <span>
              {{ Math.round(screen.width / screen.scale) }} × {{ Math.round(screen.height / screen.scale) }}
            </span>
            <i class="dot" />
            <span>{{ panels.length }} 个组件</span>
          </div>
          <div class="flex">
            <button
              class="subtle"
              :class="{ active: prefs.snap }"
              @click="prefs.snap = !prefs.snap"
              title="拖动时按住 Alt 临时关闭"
            >
              <Grid2X2 :size="14" />
              吸附{{ prefs.snap ? '开' : '关' }}
            </button>
            <button
              class="icon"
              :title="scene.hidden ? '显示组件' : '隐藏组件'"
              @click="
                () => {
                  checkpoint()
                  scene.hidden = !scene.hidden
                }
              "
            >
              <Eye v-if="!scene.hidden" />
              <EyeOff v-else />
            </button>
          </div>
        </div>
        <div v-if="!current || current.off" class="bottom-strip">
          <div class="grow"><h3 class="h3">为当前屏幕设置布局</h3></div>
          <button v-if="current" class="btn" @click="toggleMonitor">启用</button>
          <button class="btn primary" @click="screenBox = true">选择布局</button>
        </div>
        <div v-else-if="selected && !scene.hidden" class="bottom-strip">
          <span class="square-symbol"><component :is="widgetIcons[selected.kind]" :size="19" /></span>
          <div class="grow">
            <div class="h3 truncate">{{ selected.title }}</div>
            <div class="footnote truncate">
              {{ kindNames[selected.kind] }}　{{ Math.round((selected.w * screen.width) / screen.scale) }} ×
              {{ Math.round((selected.h * screen.height) / screen.scale) }}
            </div>
          </div>
          <div class="flex">
            <button
              class="icon"
              :title="selected.locked ? '解锁' : '锁定'"
              @click="patch(selected, { locked: !selected.locked })"
            >
              <LockKeyhole v-if="selected.locked" />
              <UnlockKeyhole v-else />
            </button>
            <button class="icon" title="置于顶层" @click="toFront(selected)"><ArrowUpToLine /></button>
            <button class="icon" title="复制组件" @click="replicate(selected)"><Copy /></button>
            <button class="icon danger" title="移除组件" @click="remove(selected)"><Trash2 /></button>
            <button v-if="!insp" class="btn" @click="configure">
              <SlidersHorizontal />
              编辑
            </button>
            <button
              class="icon"
              title="取消选择"
              @click="
                () => {
                  select('')
                  dismiss()
                }
              "
            >
              <X />
            </button>
          </div>
        </div>
        <div v-else class="bottom-strip">
          <div class="flex grow">
            <div class="theme-dot"><Landscape :theme="preview || scene.theme" mini /></div>
            <div class="grow">
              <div class="h3 truncate">{{ (preview || scene.theme).name }}</div>
              <p class="footnote truncate">
                {{ preview ? '预览中 · 点击应用' : scene.wallpaper ? '使用主题壁纸' : '叠加在系统壁纸上' }}
              </p>
            </div>
          </div>
          <div class="quick-themes" @pointerleave="clearPreview">
            <button
              v-for="(t, i) in themes"
              :key="t.id"
              :title="t.name"
              :aria-label="t.name"
              :aria-pressed="scene.theme.id === t.id"
              :class="{ trial: preview?.id === t.id }"
              @pointerenter="tryTheme(i, $event)"
              @focus="tryTheme(i, $event)"
              @blur="clearPreview"
              @click="changeTheme(i)"
            >
              <Landscape :theme="t" mini />
              <Check v-if="scene.theme.id === t.id" :size="15" />
            </button>
          </div>
          <button class="subtle" @click="goto('themes')">
            全部主题
            <ArrowRight :size="15" />
          </button>
        </div>
        <div class="desk-options">
          <label class="rowcheck">
            <input
              type="checkbox"
              class="toggle"
              :checked="scene.wallpaper"
              @change="
                () => {
                  checkpoint()
                  scene.wallpaper = !scene.wallpaper
                }
              "
            />
            应用主题壁纸
          </label>
          <span class="footnote truncate">
            {{ scene.wallpaper ? '应用后覆盖系统图标，收起桌面即可恢复' : '实际桌面保留系统壁纸和原始图标' }}
          </span>
        </div>
      </template>
    </div>
    <Inspector v-if="insp && !focus && selected" :key="selected.id" :p="selected" @move="moveToScreen" />
  </div>
  <Tidy v-if="sheet === 'tidy'" />
  <div
    v-if="tempMenu && selected"
    class="veil"
    @pointerdown.self="dismiss"
    @contextmenu.prevent.self="dismiss"
  >
    <div class="floating" :style="{ ...floatingStyle, width: '180px' }">
      <button class="popup-action" @click="configure">
        <SlidersHorizontal />
        编辑组件
      </button>
      <button class="popup-action" @click="runMenu('lock')">
        <LockKeyhole />
        {{ selected.locked ? '解锁组件' : '锁定位置' }}
      </button>
      <button class="popup-action" @click="runMenu('collapse')">
        <MoveDiagonal />
        {{ selected.collapsed ? '展开' : '折叠' }}
      </button>
      <button class="popup-action" @click="runMenu('duplicate')">
        <Copy />
        创建副本
      </button>
      <button class="popup-action" @click="runMenu('raise')">
        <ArrowUpToLine />
        置于顶层
      </button>
      <div class="rule"></div>
      <button class="popup-action danger" @click="runMenu('remove')">
        <Trash2 />
        移除组件
      </button>
    </div>
  </div>
  <div v-if="sheet === 'add' || sheet === 'arrange'" class="overlay" @pointerdown.self="dismiss">
    <div class="modal tool-picker" role="dialog">
      <div class="modal-title">
        <h2>{{ sheet === 'add' ? '添加到桌面' : '自动布局' }}</h2>
        <button title="关闭" class="icon" @click="dismiss"><X /></button>
      </div>
      <template v-if="sheet === 'add'">
        <div class="picker-grid">
          <button @click="attempt(folder)">
            <span><FolderPlus /></span>
            <strong>映射文件夹</strong>
            <small>保留原始位置</small>
          </button>
          <button v-for="k in kinds" :key="k" @click="addKind(k)">
            <span><component :is="widgetIcons[k]" /></span>
            <strong>{{ kindNames[k] }}</strong>
            <small>{{ desc[k] }}</small>
          </button>
        </div>
        <div class="between flex">
          <div class="h3">扩展组件</div>
          <button class="subtle" @click="goto('library')">
            管理扩展
            <ArrowRight :size="14" />
          </button>
        </div>
        <div class="flex wrap">
          <button
            v-for="x in [...builtins, ...workspace.plugins]"
            :key="x.id"
            class="btn compact"
            @click="add('extension', {}, x)"
          >
            {{ x.title }}
          </button>
        </div>
      </template>
      <template v-else>
        <p class="hush">在当前显示器上重排未锁定的组件。需要时可以撤销。</p>
        <div class="picker-grid">
          <button v-for="l in layouts" :key="l[0]" @click="pack(l[0])">
            <span><component :is="l[1]" /></span>
            <strong>{{ l[2] }}</strong>
          </button>
        </div>
        <div class="flex between">
          <label class="rowcheck">
            <input type="checkbox" v-model="prefs.snap" class="toggle" />
            对齐到网格和邻近边缘
          </label>
          <label class="flex">
            格距
            <select v-model="prefs.grid" class="input" style="width: 90px">
              <option v-for="n in [8, 12, 16, 24, 32, 48]" :key="n" :value="n">{{ n }} px</option>
            </select>
          </label>
        </div>
      </template>
    </div>
  </div>
  <div
    v-if="screenBox"
    class="overlay"
    @pointerdown.self="screenBox = false"
    @keydown.esc="screenBox = false"
  >
    <div class="modal vcol" role="dialog">
      <div class="modal-title">
        <h2>显示器与布局</h2>
        <button class="icon" autofocus aria-label="关闭" @click="screenBox = false"><X /></button>
      </div>
      <button
        class="display-row"
        v-for="m in monitors"
        :key="m.id"
        :aria-pressed="screenId === m.id"
        @click="chooseMonitor(m.id)"
      >
        <Monitor :size="21" />
        <div class="grow truncate">
          {{ m.name || '显示器' }}{{ m.primary ? ' · 主屏' : '' }}
          <div class="hush">
            {{ Math.round(m.width / m.scale) }} × {{ Math.round(m.height / m.scale) }} ·
            {{ scene.layouts[m.id]?.off || !scene.layouts[m.id] ? '未启用' : '已启用' }}
          </div>
        </div>
        <Check v-if="screenId === m.id" />
      </button>
      <label v-if="current" class="line-field">
        在选中屏幕展示此场景
        <input class="toggle" type="checkbox" :checked="!current.off" @change="toggleMonitor" />
      </label>
      <button
        v-else
        class="btn soft"
        @click="
          () => {
            checkpoint()
            ensureLayout(scene, screenId)
            screenBox = false
          }
        "
      >
        启用空白布局
      </button>
      <div v-if="extras.length" class="vcol">
        <div class="h3">用其他显示器的布局替换当前布局</div>
        <button
          v-for="m in extras"
          :key="m"
          class="btn"
          @click="
            () => {
              copyScreen(m)
              screenBox = false
            }
          "
        >
          <Copy />
          {{ monitors.find((x) => x.id === m)?.name || '未连接的显示器' }} ·
          {{ scene.layouts[m].panels.length }} 个组件
        </button>
      </div>
      <p class="hush">各屏幕独立布置，使用相对位置适应分辨率变化。拔下显示器会保留它的布局。</p>
    </div>
  </div>
</template>
<style scoped>
.studio {
  display: flex;
  min-height: 0;
  flex: 1;
}
.studio-left {
  container: studio/inline-size;
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 0 26px;
}
.studio.focus .studio-left {
  padding: 0;
  background: #151a1a;
}
.design-tools,
.tool-foot,
.desk-options,
.bottom-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: none;
}
.design-tools {
  padding: 18px 0 15px;
}
.monitor-picker {
  padding: 0 7px;
}
.monitor-picker span {
  max-width: 124px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stage-zone {
  flex: 1;
  min-height: 0;
  min-width: 0;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.studio:not(.focus) .stage-zone {
  background: radial-gradient(circle, #73927d32 1px, transparent 1.2px) center/15px 15px;
  border-radius: 14px;
}
.tool-foot {
  height: 43px;
  color: var(--soft);
  font-size: 12px;
}
.tool-foot .dot {
  width: 3px;
  height: 3px;
  opacity: 0.6;
}
.tool-foot .subtle {
  font-size: 12px;
  min-height: 25px;
  padding: 0 8px;
}
.bottom-strip {
  background: var(--float);
  border: 1px solid var(--line);
  border-radius: 13px;
  min-height: 70px;
  gap: 13px;
  padding: 11px 15px;
  container: strip/inline-size;
}
.desk-options {
  padding: 15px 3px 20px;
  color: var(--soft);
  font-size: 12px;
  justify-content: flex-start;
  gap: 18px;
}
.desk-options .rowcheck {
  color: var(--text);
  white-space: nowrap;
}
.theme-dot {
  position: relative;
  width: 47px;
  height: 40px;
  border-radius: 8px;
  overflow: hidden;
  flex: none;
}
.quick-themes {
  display: flex;
  align-items: center;
  gap: 9px;
}
.quick-themes button {
  width: 36px;
  height: 36px;
  position: relative;
  overflow: hidden;
  border-radius: 50%;
}
.quick-themes button {
  transition:
    transform 0.23s var(--glide),
    box-shadow 0.2s ease;
}
.quick-themes button:is(:hover, :focus-visible, .trial) {
  transform: translateY(-3px);
  box-shadow: 0 4px 8px #0c2b332e;
}
.quick-themes button[aria-pressed='true'] {
  box-shadow:
    0 0 0 2px var(--float),
    0 0 0 4px var(--accent);
}
.quick-themes svg {
  position: relative;
  color: white;
  stroke-width: 3px;
  filter: drop-shadow(0 1px 2px #2337);
}
.square-symbol {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
  color: var(--accent);
  background: var(--accent-pale);
}
.tool-picker {
  width: min(660px, 100%);
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.picker-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.picker-grid button {
  display: flex;
  align-items: start;
  flex-direction: column;
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid var(--line);
  gap: 5px;
  color: var(--text);
  text-align: left;
  min-height: 92px;
}
.picker-grid button:hover,
.display-row:hover,
.display-row[aria-pressed='true'] {
  background: var(--accent-pale);
  border-color: var(--accent);
}
.picker-grid button span {
  color: var(--accent);
  margin-bottom: 4px;
}
.picker-grid button span svg {
  width: 21px;
  height: 21px;
}
.picker-grid button small {
  font-size: 11.5px;
  color: var(--soft);
}
.picker-grid button strong {
  font-weight: 570;
  font-size: 14px;
}
.display-row {
  justify-content: flex-start;
  text-align: left;
  gap: 15px;
  border-radius: 12px;
  border: 1px solid var(--line);
  padding: 14px;
}
@container strip (max-width:930px) {
  .quick-themes button {
    width: 31px;
    height: 31px;
  }
}
@container strip (max-width:825px) {
  .quick-themes button:nth-child(n + 9) {
    display: none;
  }
}
@container strip (max-width:670px) {
  .quick-themes button:nth-child(n + 7) {
    display: none;
  }
}
@container strip (max-width:600px) {
  .quick-themes button {
    width: 27px;
    height: 27px;
  }
  .quick-themes button:nth-child(n + 5),
  .square-symbol {
    display: none;
  }
  .bottom-strip .flex {
    gap: 4px;
  }
}
@container strip (max-width:420px) {
  .quick-themes {
    display: none;
  }
  .bottom-strip .h3 {
    font-size: 12px;
  }
  .bottom-strip .footnote {
    font-size: 11px;
  }
}
@media (max-height: 680px) {
  .design-tools {
    padding: 10px 0;
  }
  .bottom-strip {
    min-height: 54px;
    padding: 6px 14px;
  }
  .desk-options {
    padding: 10px 3px 12px;
  }
  .tool-foot {
    height: 36px;
  }
}
@media (max-width: 1120px) {
  .studio-left {
    padding: 0 17px;
  }
  .design-tools .flex {
    gap: 5px;
  }
  .monitor-picker span {
    max-width: 70px;
  }
}
@media (max-width: 900px) {
  .studio-left {
    padding: 0 12px;
  }
  .monitor-picker span {
    display: none;
  }
  .picker-grid button {
    padding: 10px;
  }
}
@media (max-width: 700px) {
  .design-tools .divider,
  .monitor-picker,
  .tool-foot .subtle {
    display: none;
  }
  .picker-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .bottom-strip {
    gap: 5px;
    padding: 9px;
  }
}
@container studio (max-width:710px) {
  .tidy-trigger span,
  .monitor-picker span {
    display: none;
  }
  .design-tools .flex {
    gap: 4px;
  }
}
@container studio (max-width:535px) {
  .design-tools .divider,
  .design-tools .icon[title^='重做'],
  .monitor-picker {
    display: none;
  }
  .design-tools .btn {
    padding-inline: 8px;
  }
}
@container studio (max-width:400px) {
  .design-tools .icon[title^='撤销'],
  .bottom-strip .icon[title='置于顶层'],
  .bottom-strip .icon[title='复制组件'] {
    display: none;
  }
  .bottom-strip {
    padding-inline: 6px;
    gap: 5px;
  }
}
</style>
