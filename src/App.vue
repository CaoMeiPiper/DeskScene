<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import {
  LayoutDashboard,
  Palette,
  PawPrint,
  PanelsTopLeft,
  Settings2,
  Plus,
  Ellipsis,
  Share2,
  Check,
  Monitor,
  Minimize2,
  Power,
  EyeOff,
  History,
  GalleryHorizontalEnd,
  Copy,
  Trash2,
  PenLine,
  CheckCircle2,
  TriangleAlert,
  X,
  Download,
  CloudOff,
  FilePlus2,
  ArrowUp,
  ArrowDown,
} from '@lucide/vue'
import {
  boot,
  workspace,
  loaded,
  loadError,
  scene,
  page,
  sheet,
  selected,
  activeLive,
  goto,
  enabled,
  saveStatus,
  focus,
  dismiss,
  select,
  chooseScene,
  addScene,
  cloneScene,
  renameScene,
  deleteScene,
  updating,
  applyDesktop,
  stop,
  attempt,
  question,
  promptState,
  notice,
  tempMenu,
  undo,
  flush,
  restoreOriginal,
  restoring,
  quitting,
  quit,
  outstanding,
  patch,
  add,
  remove,
  monitors,
  screen,
  installScene,
  prefs,
  hotkeyIssues,
} from './studio'
import { api, native, mac } from './bridge'
import { hotkeyText } from './shortcuts'
import { version } from '../package.json'
import { importScene } from './transfer'
import Landscape from './components/Landscape.vue'
import Design from './components/Design.vue'
import Themes from './components/Themes.vue'
import Pets from './components/Pets.vue'
import Library from './components/Library.vue'
import SystemPanel from './components/SystemPanel.vue'
import Preferences from './components/Preferences.vue'
import Share from './components/Share.vue'
const pages = [
  { id: 'design', label: '桌面布局', icon: LayoutDashboard, desc: '拖动分区，自由编排' },
  { id: 'themes', label: '外观主题', icon: Palette, desc: '颜色、壁纸和图标' },
  { id: 'pets', label: '桌面宠物', icon: PawPrint, desc: '伙伴和互动方式' },
  { id: 'library', label: '模板与扩展', icon: GalleryHorizontalEnd, desc: '新场景和自定义组件' },
  { id: 'system', label: '窗口与图标', icon: PanelsTopLeft, desc: '原生位置与还原' },
  { id: 'preferences', label: '偏好设置', icon: Settings2, desc: '本地数据与快捷键' },
] as const
const currentPage = computed(() => pages.find((q) => q.id === page.value)!)
const shownLive = computed(() => workspace.value.scenes.find((s) => s.id === activeLive.value))
const answer = ref('')
const menuPos = ref({ top: '0px', left: '0px' })

function more(e: MouseEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  menuPos.value = { left: Math.min(r.x, window.innerWidth - 240) + 'px', top: r.bottom + 6 + 'px' }
  sheet.value = 'more'
}
async function create() {
  dismiss()
  const name = await question(
    '新建空白场景',
    '可以稍后添加文件分区、小组件和壁纸。',
    '创建',
    '场景 ' + (workspace.value.scenes.length + 1),
  )
  if (name?.trim()) addScene('blank', name.trim().slice(0, 32))
}
function action(f: () => unknown) {
  dismiss()
  f()
}
function orderScene(delta: number) {
  const idx = workspace.value.scenes.findIndex((s) => s.id === scene.value.id)
  if (idx + delta < 0 || idx + delta >= workspace.value.scenes.length) return
  const list = [...workspace.value.scenes]
  list.splice(idx + delta, 0, list.splice(idx, 1)[0])
  workspace.value.scenes = list
  dismiss()
}
async function loadFile() {
  dismiss()
  const config = await api.pick('json')
  if (!config) return
  const value = importScene(
    config,
    monitors.value.map((d) => d.id),
  )
  const count = Object.values(value.layouts).reduce((t, l) => t + l.panels.length, 0)
  if (
    await question(
      '导入「' + value.name + '」？',
      count +
        ' 个组件，' +
        Object.keys(value.layouts).length +
        ' 个显示器布局。将创建独立场景，文件夹请在本机绑定。',
      '导入',
    )
  )
    installScene(value)
}
function key(e: KeyboardEvent) {
  if (promptState.value) {
    if (e.key === 'Escape') promptState.value.complete(null)
    return
  }
  if (e.key === 'Escape') {
    if (sheet.value || tempMenu.value) dismiss()
    else if (focus.value) focus.value = false
    else select('')
    return
  }
  const cmd = e.metaKey || e.ctrlKey,
    k = e.key.toLowerCase()
  // Checkboxes and sliders do not have a text undo stack. Keep typing,
  // selection and IME shortcuts inside editable fields.
  const field =
    e.target instanceof Element ? e.target.closest('textarea,input,select,[contenteditable]') : null
  if (field) {
    if (
      cmd &&
      !sheet.value &&
      field.matches('input[type="checkbox"],input[type="range"]') &&
      (k === 'z' || k === 'y')
    ) {
      e.preventDefault()
      undo(k === 'y' || e.shiftKey)
    }
    return
  }
  if (cmd && k === 's') {
    e.preventDefault()
    void attempt(flush)
  }
  if (cmd && k === 'n') {
    e.preventDefault()
    void create()
  }
  if (cmd && k === 'i') {
    e.preventDefault()
    void attempt(loadFile)
  }
  if (cmd && k === 'enter') {
    e.preventDefault()
    void attempt(() => applyDesktop())
  }
  if (cmd && k === 'z') {
    e.preventDefault()
    undo(e.shiftKey)
  }
  if (cmd && k === 'y') {
    e.preventDefault()
    undo(true)
  }
  if (cmd && k === ',') {
    e.preventDefault()
    goto('preferences')
  }
  if (sheet.value || page.value !== 'design' || focus.value) return
  if (cmd && k === 'f') {
    e.preventDefault()
    add('files')
  }
  const p = selected.value
  if (!p || p.locked) return
  if (['Delete', 'Backspace'].includes(e.key)) {
    e.preventDefault()
    void remove(p)
  }
  if (e.key.startsWith('Arrow')) {
    e.preventDefault()
    const step = e.shiftKey ? 10 : 1
    const { width, height, scale } = screen.value
    const dx = ((e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0) * step * scale) / width
    const dy = ((e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0) * step * scale) / height
    patch(p, { x: Math.max(0, Math.min(1 - p.w, p.x + dx)), y: Math.max(0, Math.min(1 - p.h, p.y + dy)) })
  }
}
function exit() {
  void attempt(quit)
}
const sceneList = ref<HTMLElement>()
function showCurrent() {
  const list = sceneList.value
  const entry = list?.querySelector<HTMLElement>('.scene-link[aria-pressed="true"]')
  if (!list || !entry) return
  const box = list.getBoundingClientRect(),
    item = entry.getBoundingClientRect()
  if (item.top < box.top + 2) list.scrollTop += item.top - box.top - 2
  else if (item.bottom > box.bottom - 2) list.scrollTop += item.bottom - box.bottom + 2
}
watch(
  sceneList,
  (list, _, cleanup) => {
    if (!list) return
    const observer = new ResizeObserver(showCurrent)
    observer.observe(list)
    cleanup(() => observer.disconnect())
  },
  { flush: 'post' },
)
watch(() => workspace.value.scenes.map((s) => s.id === scene.value.id), showCurrent, { flush: 'post' })
onMounted(() => {
  window.addEventListener('keydown', key)
  void boot()
})
onBeforeUnmount(() => window.removeEventListener('keydown', key))
watch(promptState, (v) => {
  answer.value = v?.value || ''
})
</script>
<template>
  <div class="app-shell" :class="{ expanded: focus, 'motion-off': !scene.theme.motion }">
    <template v-if="loadError">
      <div class="empty" style="margin: auto">
        <TriangleAlert />
        <h2>未能载入工作区</h2>
        <p>{{ loadError }}</p>
        <button class="btn" @click="boot">重试</button>
        <Preferences recovery />
      </div>
    </template>
    <div v-else-if="!loaded" class="empty" style="margin: auto">
      <img src="/mark.svg" width="59" alt="" />
      <h2>DeskScene</h2>
    </div>
    <template v-else>
      <aside v-if="!focus" class="navrail">
        <div class="brand">
          <img src="/mark.svg" width="33" height="33" alt="" />
          <strong>DeskScene</strong>
        </div>
        <nav>
          <button
            v-for="p in pages.slice(0, -1)"
            :key="p.id"
            class="rail-link"
            :aria-pressed="page === p.id"
            :title="p.label"
            @click="goto(p.id)"
          >
            <component :is="p.icon" :size="18" />
            <span>{{ p.label }}</span>
          </button>
        </nav>
        <div class="rail-cut"></div>
        <div class="rail-title">
          <span>我的场景</span>
          <button class="icon sm" title="新建场景" aria-label="新建场景" @click="create"><Plus /></button>
        </div>
        <div class="scenes" ref="sceneList">
          <button
            v-for="(s, i) in workspace.scenes"
            :key="s.id"
            class="rail-link scene-link"
            :title="
              s.name +
              (i < 9 && prefs.hotkeys ? '　' + hotkeyText(prefs.shortcutStyle, String(i + 1), mac) : '')
            "
            :aria-pressed="s.id === scene.id"
            @click="chooseScene(s.id)"
          >
            <span class="swatch"><Landscape :theme="s.theme" mini /></span>
            <span class="truncate">{{ s.name }}</span>
            <i v-if="s.id === activeLive" class="dot" title="正在显示" />
          </button>
        </div>
        <div class="bottomnav">
          <button v-if="shownLive" class="rail-link" title="收起桌面层" @click="attempt(stop)">
            <EyeOff :size="17" />
            <span>收起桌面</span>
          </button>
          <button
            class="rail-link original-link"
            title="一键恢复原始桌面"
            aria-label="恢复原始桌面"
            :disabled="restoring || quitting"
            @click="attempt(restoreOriginal)"
          >
            <History :size="17" />
            <span>{{ restoring ? '正在还原…' : '恢复原始桌面' }}</span>
            <i v-if="outstanding" class="dot" />
          </button>
          <button
            class="rail-link"
            :aria-pressed="page === 'preferences'"
            title="偏好设置"
            @click="goto('preferences')"
          >
            <Settings2 :size="18" />
            <span>偏好设置</span>
            <TriangleAlert
              v-if="hotkeyIssues.length"
              :size="15"
              class="conflict-dot"
              aria-label="存在快捷键冲突"
            />
          </button>
          <div class="rail-status" v-if="native">
            <button aria-label="保存状态" @click="attempt(flush)">
              <CheckCircle2 v-if="saveStatus === 'saved'" :size="14" />
              <TriangleAlert v-if="saveStatus === 'failed'" :size="14" />
              <span>
                {{
                  saveStatus === 'saved'
                    ? '已保存到本机'
                    : saveStatus === 'failed'
                      ? '保存失败，重试'
                      : '保存中…'
                }}
              </span>
            </button>
            <button class="icon sm" title="退出 DeskScene" @click="exit"><Power /></button>
          </div>
          <div v-else class="rail-status">
            <CloudOff :size="14" />
            <span>浏览器预览</span>
          </div>
        </div>
      </aside>
      <main class="workspace">
        <header v-if="!focus" class="app-head">
          <div class="crumbs">
            <h1 class="truncate">{{ page === 'design' ? scene.name : currentPage.label }}</h1>
            <button v-if="page !== 'preferences'" class="icon sm" title="场景菜单" @click="more">
              <Ellipsis />
            </button>
            <span v-if="page !== 'design' && page !== 'preferences'" class="hush truncate compact-hide">
              /　{{ scene.name }}
            </span>
            <span v-if="enabled" class="pill compact-hide">
              <i class="dot" />
              桌面同步中
            </span>
          </div>
          <div v-if="page !== 'preferences'" class="flex">
            <button v-if="shownLive" class="icon" title="收起工作台" @click="attempt(() => api.app('hide'))">
              <Minimize2 />
            </button>
            <button class="btn" title="导入或导出主题包" @click="sheet = 'share'">
              <Share2 />
              分享
            </button>
            <button class="btn primary" :disabled="updating" @click="attempt(() => applyDesktop())">
              <Monitor v-if="!enabled" />
              <Check v-else />
              {{ updating ? '应用中…' : enabled ? '重新应用' : native ? '应用到桌面' : '全屏预览' }}
            </button>
          </div>
          <span v-else class="hush">DeskScene {{ version }}</span>
        </header>
        <Design v-if="page === 'design'" />
        <Themes v-else-if="page === 'themes'" />
        <Pets v-else-if="page === 'pets'" />
        <Library v-else-if="page === 'library'" @import="attempt(loadFile)" />
        <SystemPanel v-else-if="page === 'system'" />
        <Preferences v-else />
      </main>
      <button v-if="focus" class="exit-full btn" @click="focus = false">
        <Minimize2 />
        退出预览　Esc
      </button>
      <div v-if="sheet === 'more'" class="veil" @pointerdown.self="dismiss">
        <div class="floating" :style="{ ...menuPos, width: '202px' }">
          <button class="popup-action" @click="action(renameScene)">
            <PenLine />
            重命名
          </button>
          <button class="popup-action" @click="action(cloneScene)">
            <Copy />
            复制为新场景
          </button>
          <button class="popup-action" :disabled="scene === workspace.scenes[0]" @click="orderScene(-1)">
            <ArrowUp />
            场景上移
          </button>
          <button class="popup-action" :disabled="scene === workspace.scenes.at(-1)" @click="orderScene(1)">
            <ArrowDown />
            场景下移
          </button>
          <div class="rule"></div>
          <button class="popup-action" @click="create">
            <FilePlus2 />
            新建空白场景
          </button>
          <button class="popup-action" @click="attempt(loadFile)">
            <Download />
            导入场景
          </button>
          <div class="rule"></div>
          <button
            class="popup-action danger"
            :disabled="workspace.scenes.length < 2"
            @click="action(deleteScene)"
          >
            <Trash2 />
            移除当前场景
          </button>
        </div>
      </div>
      <Share v-if="sheet === 'share'" @import="attempt(loadFile)" />
    </template>
    <div v-if="promptState" class="overlay query" @pointerdown.self="promptState.complete(null)">
      <form
        class="modal vcol"
        role="dialog"
        aria-modal="true"
        @submit.prevent="promptState.complete(promptState.value === undefined ? 'ok' : answer.trim())"
      >
        <div class="modal-title">
          <h2>{{ promptState.title }}</h2>
          <button type="button" class="icon" aria-label="关闭" @click="promptState.complete(null)">
            <X />
          </button>
        </div>
        <p class="hush">{{ promptState.description }}</p>
        <input
          v-if="promptState.value !== undefined"
          ref="nameField"
          v-model="answer"
          class="input"
          maxlength="40"
          autofocus
          @vue:mounted="($event.el as HTMLInputElement).select()"
        />
        <div class="flex end">
          <button type="button" class="btn" @click="promptState.complete(null)">取消</button>
          <button
            type="submit"
            class="btn"
            :disabled="promptState.value !== undefined && !answer.trim()"
            :class="promptState.danger ? 'danger solid' : 'primary'"
          >
            {{ promptState.accept }}
          </button>
        </div>
      </form>
    </div>
    <div v-if="notice" class="notice" :class="{ err: notice.error }" role="status">
      <TriangleAlert v-if="notice.error" :size="18" />
      <CheckCircle2 v-else :size="17" />
      {{ notice.msg }}
      <button aria-label="关闭提示" @click="notice = null"><X :size="15" /></button>
    </div>
  </div>
</template>
<style scoped>
.navrail {
  width: var(--side-width);
  flex: none;
  display: flex;
  flex-direction: column;
  background: var(--side);
  border-right: 1px solid var(--line);
  padding: 0 13px;
  gap: 4px;
}
.brand {
  font-size: 19px;
  line-height: 1;
  display: flex;
  align-items: center;
  gap: 9px;
  letter-spacing: -0.7px;
  height: 77px;
  flex: none;
  padding-left: 8px;
}
.brand strong {
  font-weight: 660;
}
nav,
.scenes,
.bottomnav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rail-link {
  width: 100%;
  position: relative;
  justify-content: flex-start;
  padding: 0 12px;
  min-height: 40px;
  gap: 11px;
  color: var(--soft);
  font-size: 14px;
  font-weight: 480;
  border-radius: 10px;
}
.rail-link:hover {
  background: var(--hover);
  color: var(--text);
}
.rail-link[aria-pressed='true'] {
  background: var(--accent-pale);
  color: var(--accent);
  font-weight: 600;
}
.rail-cut {
  height: 1px;
  background: var(--line);
  margin: 17px 9px 9px;
  flex: none;
}
.rail-title,
.rail-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  padding: 2px 5px 3px 11px;
  color: var(--dim);
  gap: 6px;
}
.rail-title {
  font-weight: 550;
}
.scenes {
  flex: 1;
  min-height: 30px;
  overflow: auto;
  padding: 1px;
}
.scene-link {
  font-size: 13px;
  padding-left: 9px;
  gap: 9px;
  text-align: left;
}
.original-link .dot,
.scene-link .dot {
  margin-left: auto;
  color: var(--accent);
}
.scene-link[aria-pressed='true'] {
  box-shadow:
    var(--outline),
    0 2px 3px #1111;
  background: var(--float);
  color: var(--text);
}
.swatch {
  width: 28px;
  height: 22px;
  border-radius: 6px;
  position: relative;
  overflow: hidden;
  flex: none;
}
.bottomnav {
  padding: 9px 0 13px;
}
.rail-status {
  padding-top: 9px;
  border-top: 1px solid var(--line);
  margin-top: 8px;
  min-height: 38px;
}
.rail-status button {
  font-size: 11.5px;
}
.workspace {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
}
.app-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 27px;
  height: 73px;
  flex: none;
  border-bottom: 1px solid var(--line);
}
.crumbs {
  display: flex;
  min-width: 0;
  gap: 9px;
  align-items: center;
}
.crumbs h1 {
  font-size: 21px;
  font-weight: 620;
  letter-spacing: -0.03em;
  flex-shrink: 1;
}
.app-head .btn {
  min-height: 36px;
  padding: 0 14px;
}
.exit-full {
  position: fixed;
  top: 14px;
  right: 16px;
  opacity: 0.45;
  box-shadow: var(--dshadow);
  z-index: 109;
}
.exit-full:hover {
  opacity: 1;
}
.query {
  z-index: 400;
}
.notice {
  position: fixed;
  bottom: 27px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(610px, 86%);
  padding: 12px 14px;
  display: flex;
  gap: 10px;
  align-items: center;
  background: #152b29;
  color: #f6fffb;
  border-radius: 12px;
  box-shadow: var(--dshadow);
  z-index: 500;
  overflow-wrap: anywhere;
}
.notice.err {
  background: #86392a;
  color: #fff9f7;
}
.notice button {
  opacity: 0.85;
  color: inherit;
  flex: none;
}
@media (max-width: 1080px) {
  .navrail {
    padding: 0 9px;
  }
  .app-head {
    height: 62px;
    padding: 0 20px;
  }
  .brand {
    height: 65px;
    font-size: 17px;
  }
  .rail-link {
    font-size: 13px;
    gap: 8px;
  }
  .app-head .btn {
    padding: 0 10px;
  }
}
@media (max-width: 890px) {
  .brand {
    padding: 0 3px;
    gap: 5px;
    font-size: 16px;
  }
  .brand img {
    width: 28px;
  }
  .navrail {
    padding: 0 7px;
  }
  .app-head {
    padding: 0 14px;
  }
  .rail-status {
    padding-left: 6px;
  }
  .crumbs h1 {
    font-size: 18px;
  }
}
@media (max-height: 750px) {
  .brand {
    height: 58px;
  }
  nav,
  .bottomnav,
  .scenes {
    gap: 3px;
  }
  .rail-link {
    min-height: 36px;
  }
  .rail-cut {
    margin-block: 12px 6px;
  }
  /* Keep the six most-used scenes in view alongside the recovery controls. */
  .scenes:has(.scene-link:nth-child(6)) {
    gap: 2px;
  }
  .scenes:has(.scene-link:nth-child(6)) .scene-link {
    min-height: 30px;
  }
  .bottomnav {
    padding-block: 7px 10px;
  }
}
@media (max-height: 610px) {
  .brand {
    height: 51px;
  }
  .rail-link {
    min-height: 33px;
  }
  .rail-cut {
    margin-block: 7px 4px;
  }
  .rail-status {
    min-height: 33px;
    margin-top: 3px;
    padding-top: 5px;
  }
}
@media (max-width: 720px) {
  .navrail {
    align-items: center;
  }
  .brand strong,
  .rail-link span:not(.swatch),
  .rail-status span,
  .rail-title span,
  .rail-status button:first-child {
    display: none;
  }
  .rail-link {
    justify-content: center;
    padding: 0;
    width: 43px;
  }
  .app-head .btn {
    font-size: 12px;
    padding: 0 8px;
  }
  .app-head {
    gap: 4px;
  }
  .app-head .btn svg {
    display: none;
  }
}
</style>
