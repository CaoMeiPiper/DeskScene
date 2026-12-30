<script setup lang="ts">
import { ref, shallowRef, computed, onUnmounted, watch, nextTick } from 'vue'
import {
  Search,
  FolderOpen,
  Plus,
  ArrowUpRight,
  RefreshCw,
  X,
  Trash2,
  FolderPlus,
  FilePlus2,
  Ellipsis,
  MapPin,
} from '@lucide/vue'
import {
  formatBytes,
  sortedEntries,
  type Panel,
  type Item,
  type FilesResult,
  type Theme,
  type Prefs,
} from '../model'
import { api } from '../bridge'
import { visibleTicker } from '../ticker'
import { problem, reloadKey, attempt, toast } from '../studio'
import FileBadge from './FileBadge.vue'
const props = defineProps<{ p: Panel; theme: Theme; prefs: Prefs; editing: boolean }>()
const emit = defineEmits<{
  patch: [change: Partial<Panel>]
  inspect: []
  cue: []
  collect: [id: string]
  menu: [open: boolean]
  grab: [event: PointerEvent, item: Item]
}>()
const error = ref(''),
  pending = ref(false),
  data = shallowRef<FilesResult>({ label: '', items: [], count: 0, truncated: false })
const filter = ref(''),
  expanded = ref(false),
  limit = ref(100)
const searchEl = ref<HTMLInputElement>(),
  active = ref(''),
  menu = ref<Item>(),
  plus = ref(false)
const items = computed(() => sortedEntries(data.value.items, props.p, filter.value))
const shown = computed(() => items.value.slice(0, limit.value))
defineExpose({
  order: () =>
    sortedEntries(data.value.items, {
      category: 'all',
      sort: props.p.sort,
      reverse: props.p.reverse,
      rule: '',
    }).map((v) => v.id),
})
const manual = computed(() => props.p.source === 'pins')
let received = false
let epoch = 0
let stopPolling: (() => void) | undefined
async function reload() {
  const version = ++epoch
  pending.value = true
  try {
    const result = await api.files(props.p.source, props.p.pins)
    if (version === epoch) {
      if (received && data.value.count !== result.count) emit('cue')
      received = true
      data.value = result
      error.value = ''
    }
  } catch (e) {
    if (version === epoch) {
      error.value = String(e)
      data.value.items = []
    }
  } finally {
    if (version === epoch) pending.value = false
  }
}
watch(
  [() => props.p.source, () => props.p.pins.join('/'), () => props.prefs.interval, () => reloadKey.value],
  () => {
    received = false
    data.value = { label: '', items: [], count: 0, truncated: false }
    limit.value = 100
    active.value = ''
    error.value = ''
    stopPolling?.()
    stopPolling = undefined
    epoch++
    pending.value = false
    if (props.prefs.interval > 0) {
      stopPolling = visibleTicker(props.prefs.interval * 1000, () => {
        if (!pending.value) void reload()
      })()
    } else void reload()
  },
  { immediate: true },
)
onUnmounted(() => {
  stopPolling?.()
  epoch++
})
function appName(item: Item) {
  if (item.kind !== 'app') return item.name
  return item.name.replace(/\.(exe|lnk|app|url|webloc)$/i, '')
}
function showMenu(item?: Item) {
  menu.value = item
  plus.value = !item
  active.value = item?.id || ''
  emit('menu', true)
}
function close() {
  menu.value = undefined
  plus.value = false
  emit('menu', false)
}
function toggleSearch() {
  if (!expanded.value) emit('cue')
  expanded.value = !expanded.value
  filter.value = ''
  nextTick(() => searchEl.value?.focus())
}
function open(id = '', op = 'open') {
  close()
  void attempt(() => api.file(props.p.source, id, op))
}
function openClick(e: MouseEvent, item: Item) {
  emit('cue')
  active.value = item.id
  if (props.prefs.openSingle || e.detail === 0) open(item.id)
}
function unpin(item: Item) {
  close()
  emit('patch', { pins: props.p.pins.filter((id) => id !== item.id) })
}
async function collect(item: Item) {
  close()
  try {
    const id = await api.file<string>(props.p.source, item.id, 'pin')
    emit('collect', id)
  } catch (e) {
    problem(e)
  }
}
async function attach(folder: boolean) {
  close()
  try {
    const ids = folder ? (await api.pick<{ id: string }>('folder'))?.id : await api.pick<string[]>('pins')
    if (!ids) return
    const pins = [...new Set([...props.p.pins, ...(Array.isArray(ids) ? ids : [ids])])]
    if (pins.length > 1000) toast('保留前 1000 项')
    emit('patch', { source: 'pins', pins: pins.slice(0, 1000) })
  } catch (e) {
    problem(e)
  }
}
async function mapFolder() {
  try {
    const d = await api.pick<{ id: string; name: string }>('folder')
    if (d) emit('patch', { source: d.id, title: d.name || props.p.title })
  } catch (e) {
    problem(e)
  }
}
function scroll(e: Event) {
  const t = e.target as HTMLElement
  if (
    (props.p.layout === 'shelf'
      ? t.scrollLeft + t.clientWidth >= t.scrollWidth - 38
      : t.scrollTop + t.clientHeight >= t.scrollHeight - 65) &&
    limit.value < items.value.length
  )
    limit.value += 90
}
</script>
<template>
  <div class="fbox" :style="{ '--s': p.size + 'px' }">
    <div class="fbar" data-grip>
      <button v-if="p.source !== 'none'" title="搜索本分区" @click="toggleSearch">
        <Search :size="15" />
      </button>
      <button v-if="manual" title="添加快捷引用" @click="showMenu()"><Plus :size="17" /></button>
      <button v-else-if="p.source !== 'none'" :title="'打开 ' + data.label" @click="open()">
        <FolderOpen :size="16" />
      </button>
    </div>
    <div v-if="expanded" class="fsearch">
      <Search :size="14" />
      <input ref="searchEl" v-model="filter" placeholder="搜索文件" @keydown.esc.stop="toggleSearch" />
      <button title="关闭搜索" @click="toggleSearch"><X :size="14" /></button>
    </div>
    <div v-if="error" class="fempty">
      <span class="file-error" :title="error">{{ error }}</span>
      <button @click="reload">
        <RefreshCw :size="15" />
        重新读取
      </button>
    </div>
    <div v-else-if="p.source === 'none'" class="fempty">
      <div class="folder-art" aria-hidden="true"><span></span></div>
      <button @click="mapFolder">
        <FolderPlus :size="21" />
        选择文件夹
      </button>
      <small>或将文件夹拖到这里</small>
    </div>
    <div v-else-if="!items.length" class="fempty">
      <template v-if="pending && data.label === ''">读取中…</template>
      <template v-else-if="filter || p.category !== 'all' || p.rule">
        <small>没有匹配的项目</small>
        <button
          @click="
            () => {
              filter = ''
              emit('inspect')
            }
          "
        >
          查看筛选条件
        </button>
      </template>
      <template v-else-if="manual">
        <div class="folder-art" aria-hidden="true"><span></span></div>
        <button class="add-files" @click="showMenu()">
          <Plus :size="18" />
          添加快捷引用
        </button>
        <small>拖入文件或文件夹，原件留在原处</small>
      </template>
      <template v-else>文件夹为空</template>
    </div>
    <div
      v-else
      class="fitems"
      :class="p.layout"
      :style="p.layout === 'shelf' ? { '--shown': String(Math.min(6, shown.length)) } : {}"
      @scroll="scroll"
    >
      <button
        v-for="item in shown"
        :key="item.id"
        class="entry"
        :data-item="item.id"
        @pointerdown="emit('grab', $event, item)"
        @dragstart.prevent
        :title="item.name + (item.missing ? ' · 引用失效' : '')"
        :class="{ highlighted: item.id === active }"
        @click.stop="openClick($event, item)"
        @dblclick.stop="!prefs.openSingle && open(item.id)"
        @contextmenu.stop.prevent="showMenu(item)"
        @keydown.space.prevent="showMenu(item)"
      >
        <FileBadge :item="item" :theme="theme" :source="p.source" :preview="p.layout === 'masonry'" />
        <span class="fname">{{ appName(item) }}</span>
        <small v-if="p.layout === 'list' && item.size > 0">{{ formatBytes(item.size) }}</small>
        <span v-if="p.layout === 'list'" class="fmore" @click.stop="showMenu(item)">
          <Ellipsis :size="16" />
        </span>
      </button>
      <button v-if="limit < items.length" class="fmore-b" @click="limit += 100">更多</button>
    </div>
    <small v-if="data.truncated" class="fcap">仅显示前 8,000 项</small>
    <div v-if="menu || plus" class="f-popup" @pointerdown.stop @click.self="close" @keydown.esc.stop="close">
      <div class="f-card" @click.stop>
        <header>
          <span>{{ menu?.name || '添加快捷引用' }}</span>
          <button aria-label="关闭" @click="close"><X :size="15" /></button>
        </header>
        <template v-if="menu">
          <button @click="open(menu.id)">
            <ArrowUpRight />
            打开
          </button>
          <button @click="open(menu.id, 'reveal')">
            <FolderOpen />
            在文件夹中显示
          </button>
          <button v-if="manual" @click="unpin(menu)">
            <Trash2 />
            移除引用
          </button>
          <button v-else @click="collect(menu)">
            <MapPin />
            收纳快捷引用
          </button>
        </template>
        <template v-else>
          <button @click="attach(false)">
            <FilePlus2 />
            文件或应用
          </button>
          <button @click="attach(true)">
            <FolderPlus />
            文件夹
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
<style scoped>
.fbox {
  min-height: 0;
  display: flex;
  flex-direction: column;
  flex: 1;
  --icon-size: var(--s);
}
.fbar {
  display: flex;
  align-items: center;
  position: absolute;
  top: 9px;
  right: 70px;
  gap: 1px;
}
.fbox button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: inherit;
  cursor: pointer;
  border: none;
  background: none;
  font: inherit;
  padding: 0;
}
.fbar button {
  width: 25px;
  height: 26px;
  border-radius: 7px;
}
.fbar button:hover,
.fbox .f-card button:hover,
.fbox .entry:hover,
.fbox .entry.highlighted {
  background: color-mix(in srgb, var(--ink) 9%, transparent);
}
.fitems {
  overflow: auto;
  flex: 1;
  min-height: 0;
  display: grid;
  align-content: start;
  gap: 6px 3px;
  padding: 2px 8px 8px;
}
.fitems.tiles,
.fitems.masonry {
  grid-template-columns: repeat(auto-fill, minmax(min(calc(var(--s) + 34px), 100%), 1fr));
}
.fbox .entry {
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  width: 100%;
  padding: 6px 4px;
  border-radius: 10px;
  font-size: 13px;
  transition:
    background var(--duration),
    color var(--duration),
    box-shadow var(--duration),
    transform var(--duration) var(--glide);
}
.fname {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
  font-weight: 500;
  max-width: 100%;
  line-height: 1.5;
}
.fitems.masonry {
  display: block;
  columns: calc(var(--s) + 36px);
  column-gap: 6px;
}
.fbox .masonry .entry {
  background: color-mix(in srgb, var(--ink) 5%, transparent);
  break-inside: avoid;
  margin-bottom: 6px;
  display: inline-flex;
}
.fbox .masonry .entry :deep(.image) {
  width: 100%;
  height: auto;
  min-height: var(--s);
}
.fbox .masonry .entry :deep(.image img) {
  object-fit: cover;
  border-radius: 8px;
  max-height: 185px;
}
.fbox .masonry .fname {
  white-space: normal;
  overflow-wrap: anywhere;
  max-height: 40px;
}
.fitems.list {
  grid-template-columns: 1fr;
  gap: 2px;
  --icon-size: clamp(22px, calc(var(--s) * 0.66), 46px);
}
.fbox .list .entry {
  flex-direction: row;
  text-align: left;
  padding: 5px 9px;
  gap: 9px;
}
.list .fname {
  flex: 1;
  min-width: 0;
}
.list small {
  font-size: 11px;
  opacity: 0.65;
  white-space: nowrap;
}
.fmore {
  padding: 3px 1px;
  display: flex;
  opacity: 0.72;
}
.shelf {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
}
.shelf .entry {
  flex: 0 0
    clamp(min(43px, calc(var(--s) + 9px)), calc((100% + 3px) / var(--shown, 4) - 3px), calc(var(--s) + 48px));
  min-width: 0;
}
.fempty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 12px;
  flex: 1;
  gap: 8px;
  text-align: center;
  font-size: 13px;
  overflow: auto;
}
.fempty small {
  opacity: 0.74;
  font-size: 12px;
}
.file-error {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.fbox .fempty button {
  font-size: 14px;
  font-weight: 500;
  min-height: 28px;
  color: inherit;
  flex: none;
}
.fbox .fempty button:hover {
  text-decoration: underline;
}
.fsearch {
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--ink) 8%, transparent);
  padding: 5px 10px;
  margin: 0 12px 6px;
}
.fsearch input {
  width: 0;
  flex: 1;
  background: none;
  color: inherit;
  border: none;
  outline: none;
  font: inherit;
}
.fsearch input::placeholder {
  color: inherit;
  opacity: 0.62;
}
.f-popup {
  position: absolute;
  inset: 0;
  background: #18203323;
  display: grid;
  place-items: center;
  z-index: 10;
  padding: 6px;
  overflow: auto;
}
.f-card {
  background: var(--board);
  color: var(--ink);
  box-shadow: 0 9px 30px #0b142438;
  border-radius: 12px;
  padding: 6px;
  width: min(100%, 206px);
  min-width: 0;
}
.f-card header,
.fbox .f-card button {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  min-height: 26px;
  font-size: 13px;
}
.fbox .f-card button {
  text-align: left;
  justify-content: flex-start;
  border-radius: 8px;
  width: 100%;
}
.f-card header {
  padding: 3px 8px 6px;
  opacity: 0.7;
}
.f-card header span {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.f-card header button {
  padding: 0 !important;
  width: auto !important;
}
.f-card svg {
  width: 15px;
  height: 15px;
}
.fcap {
  font-size: 11px;
  opacity: 0.67;
  text-align: center;
}
@container tile (max-width:230px) {
  .fbar {
    right: 55px;
  }
  .fbar button {
    width: 22px;
  }
  .list small,
  .fempty small:not(.file-error) {
    display: none;
  }
}
@container tile (max-height:153px) {
  .fbox .f-card button {
    padding: 3px 5px;
    font-size: 12px;
  }
  .f-card header {
    padding: 1px 6px;
  }
  .fbox .shelf .entry {
    --icon-size: 27px;
    padding: 1px 5px;
    gap: 1px;
  }
  .fbox .fempty small {
    display: none;
  }
}
.folder-art {
  position: relative;
  width: 56px;
  height: 38px;
  margin: 10px auto 4px;
  flex: none;
  background: var(--tone);
  border-radius: 6px 8px 7px 7px;
  transform: rotate(-6deg);
  filter: drop-shadow(0 6px 6px var(--day-glow));
  opacity: 0.91;
}
.folder-art:before,
.folder-art:after,
.folder-art span {
  content: '';
  position: absolute;
  left: 0;
}
.folder-art:before {
  background: var(--tone);
  border-radius: 5px 8px 0 0;
  width: 46%;
  height: 10px;
  top: -5px;
}
.folder-art span {
  background: #fffbef;
  width: 84%;
  height: 30px;
  left: 8%;
  top: -2px;
  border-radius: 4px;
  transform: rotate(12deg);
  box-shadow: 0 -4px 0 -1px color-mix(in srgb, var(--board) 65%, var(--tone));
}
.folder-art:after {
  inset: 7px -2px 0 -1px;
  border-radius: 6px 6px 8px 8px;
  background: linear-gradient(160deg, color-mix(in srgb, var(--tone) 55%, white), var(--tone));
  box-shadow: inset 0 1px 0 #fffa;
  transform: skewX(-6deg);
}
.fbox .fempty {
  gap: 5px;
}
.fbox .fempty button {
  color: var(--chrome);
  font-size: 14px;
  font-weight: 630;
}
.fbox .fempty small {
  font-size: 12px;
}
.fbox .fempty button:hover {
  background: var(--tint-wash);
  border-radius: 8px;
  text-decoration: none;
  padding-inline: 8px;
}
.fbox .list .entry {
  min-height: 38px;
  padding: 7px 10px;
  border-radius: var(--control-radius);
}
.fbox .entry.highlighted {
  background: var(--tint-wash);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 28%, transparent);
}
.fbox .entry :deep(.badge-file) {
  transition:
    transform var(--duration) var(--glide),
    filter var(--duration) ease;
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .fbox .entry:hover :deep(.badge-file) {
    transform: translateY(-2px) scale(1.05);
    filter: drop-shadow(0 4px 5px #09132430);
  }
  .fbox .entry:active :deep(.badge-file) {
    transform: scale(0.97);
  }
  .fbox .shelf .entry:hover :deep(.badge-file) {
    transform: translateY(-2px) scale(1.1);
  }
}
.fsearch {
  animation: enter-search var(--duration) var(--glide);
}
@keyframes enter-search {
  from {
    opacity: 0.3;
    transform: translateY(-3px);
  }
}
@container tile (max-height:174px) {
  .folder-art {
    display: none;
  }

  .fbox .shelf .entry .fname {
    font-size: 11.5px;
  }
}
.fbox .shelf {
  justify-content: safe center;
}
@container tile (max-width:330px) {
  .fbox .shelf .entry {
    padding-inline: 2px;
  }
  .fbox .shelf .fname {
    font-size: 11px;
  }
}
@container tile (max-height:132px) {
  .fbox .shelf .entry {
    --icon-size: 25px;
    padding: 0 2px;
    gap: 1px;
  }
  .fbox .shelf .entry .fname {
    font-size: 11px;
  }
  .fbox .shelf {
    padding-bottom: 5px;
  }
}
</style>
