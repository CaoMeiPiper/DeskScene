<script setup lang="ts">
import { computed } from 'vue'
import { X, Folder, FolderPlus, FilePlus2, ArrowRightLeft, RotateCcw, Import } from '@lucide/vue'
import { type Panel, kindNames, groupNames, type Category, rootNames, restrict, type Box } from '../model'
import {
  screen,
  screenId,
  monitors,
  checkpoint,
  patch,
  attempt,
  dismiss,
  pinFiles,
  assignFolder,
  reloadKey,
} from '../studio'
import { api } from '../bridge'
import { activityData } from '../transfer'
import { boundBox } from '../geometry'
const props = defineProps<{ p: Panel }>()
const emit = defineEmits<{ move: [id: string] }>()
const zones = [
  '',
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/Berlin',
  'Europe/London',
  'Europe/Paris',
  'UTC',
]
const physical = computed(() => ({
  w: Math.round(screen.value.width / screen.value.scale),
  h: Math.round(screen.value.height / screen.value.scale),
}))
const keys: [keyof Box, string][] = [
  ['x', '横坐标'],
  ['y', '纵坐标'],
  ['w', '宽度'],
  ['h', '高度'],
]
function update(k: keyof Box, e: Event) {
  const target = e.target as HTMLInputElement
  const size = physical.value
  const ratio = k === 'x' || k === 'w' ? size.w : size.h
  const b = boundBox({ ...props.p, [k]: target.valueAsNumber / ratio }, 148 / size.w, 94 / size.h)
  patch(props.p, b)
  target.value = String(Math.round(b[k] * ratio))
}
function change(k: keyof Panel, e: Event) {
  const value = (e.target as HTMLInputElement).value
  const reset = k === 'source' && value !== 'pins' && props.p.sort === 'manual'
  patch(props.p, reset ? { source: value, sort: 'name' } : { [k]: value })
}
const activeGroups = computed(() => [props.p.category, ...(props.p.also || [])])
function changeGroup(k: Category) {
  const groups = activeGroups.value.filter((g) => g !== 'all' && g !== k)
  if (k !== 'all' && !activeGroups.value.includes(k)) groups.push(k)
  patch(
    props.p,
    k === 'all' || !groups.length
      ? { category: 'all', also: [] }
      : { category: groups[0], also: groups.slice(1) },
  )
}
function setTime(e: Event) {
  const minutes = restrict(Math.round((e.target as HTMLInputElement).valueAsNumber), 1, 180)
  patch(props.p, { end: 0, minutes, seconds: minutes * 60 })
}
async function importActivity() {
  const source = await api.pick('json')
  if (source) patch(props.p, activityData(source))
}
</script>
<template>
  <aside class="inspector">
    <header class="flex between">
      <h2 class="h3">{{ kindNames[p.kind] }}设置</h2>
      <button class="icon sm" title="关闭面板" @click="dismiss"><X /></button>
    </header>
    <div class="scroll-inspector vcol">
      <label class="field">
        <span>标题</span>
        <input class="input" maxlength="48" :value="p.title" @change="change('title', $event)" />
      </label>
      <template v-if="p.kind === 'files'">
        <label class="field">
          <span>文件来源</span>
          <select class="input" :value="p.source" @change="change('source', $event)">
            <option v-if="!rootNames[p.source]" :value="p.source">已映射文件夹</option>
            <option v-for="(label, k) in rootNames" :key="k" :value="k">{{ label }}</option>
          </select>
        </label>
        <div v-if="p.source === 'pins'" class="flex">
          <button class="btn grow" @click="attempt(() => pinFiles(p))">
            <FilePlus2 />
            文件
          </button>
          <button class="btn grow" @click="attempt(() => pinFiles(p, true))">
            <FolderPlus />
            文件夹
          </button>
        </div>
        <p v-if="p.source === 'pins'" class="hush">
          拖入文件或应用创建快捷入口。区内可拖动排序，跨区按住 Alt / Option 可复制引用。
        </p>
        <button v-else class="btn" @click="attempt(() => assignFolder(p))">
          <Folder />
          选择映射文件夹
        </button>
        <label class="field">
          <span>项目样式</span>
          <select class="input" :value="p.layout" @change="change('layout', $event)">
            <option value="tiles">网格</option>
            <option value="list">列表</option>
            <option value="masonry">瀑布流 · 含缩略图</option>
            <option value="shelf">横向快捷栏</option>
          </select>
        </label>
        <label class="field">
          <span class="field-value">
            图标大小
            <span>{{ p.size }} px</span>
          </span>
          <input type="range" min="24" max="96" step="2" v-model.number="p.size" @pointerdown="checkpoint" />
        </label>
        <div class="field">
          <span>按类型显示 · 可多选</span>
          <div class="group-list">
            <button
              v-for="(label, k) in groupNames"
              :key="k"
              class="subtle"
              :aria-pressed="activeGroups.includes(k)"
              @click="changeGroup(k)"
            >
              {{ label }}
            </button>
          </div>
        </div>
        <label class="field">
          <span>名称包含或扩展名匹配</span>
          <input
            :value="p.rule"
            maxlength="180"
            placeholder="例如：周报, .pdf, .docx"
            class="input"
            @change="change('rule', $event)"
          />
        </label>
        <div class="flex">
          <select aria-label="排序" class="input" :value="p.sort" @change="change('sort', $event)">
            <option v-if="p.source === 'pins'" value="manual">手动排序</option>
            <option value="name">文件名</option>
            <option value="modified">最近修改</option>
            <option value="size">大小优先</option>
            <option value="type">类型</option>
          </select>
          <button
            class="btn"
            :disabled="p.sort === 'manual'"
            :class="{ selected: p.reverse }"
            @click="patch(p, { reverse: !p.reverse })"
          >
            倒序
          </button>
          <button class="icon" title="刷新文件" @click="reloadKey++"><RotateCcw /></button>
        </div>
      </template>
      <label v-if="p.kind === 'clock' || p.kind === 'extension'" class="field">
        <span>时区</span>
        <select class="input" :value="p.timezone" @change="change('timezone', $event)">
          <option v-for="z in zones" :key="z" :value="z">{{ z || '跟随系统' }}</option>
        </select>
      </label>
      <label v-if="p.kind === 'countdown' || p.kind === 'extension'" class="field">
        <span>目标日期</span>
        <input
          type="date"
          class="input"
          :value="p.target"
          @change="
            (e) => {
              if ((e.target as HTMLInputElement).value) change('target', e)
            }
          "
        />
      </label>
      <label v-if="p.kind === 'note' || p.kind === 'extension'" class="field">
        <span>{{ p.kind === 'note' ? '便签内容' : '组件文字' }}</span>
        <textarea :value="p.text" maxlength="6000" class="input" @change="change('text', $event)"></textarea>
      </label>
      <label v-if="p.kind === 'pomodoro'" class="field">
        <span>专注时长（分钟）</span>
        <input class="input" type="number" min="1" max="180" :value="p.minutes" @change="setTime" />
      </label>
      <template v-if="p.kind === 'activity'">
        <p class="hush">
          本地导入 GitHub 贡献记录。支持 GitHub GraphQL 的 contributionCalendar 数据或按日汇总数组。
        </p>
        <code class="hush">[{"date":"2026-10-01","count":6}]</code>
        <button class="btn" @click="attempt(importActivity)">
          <Import />
          导入贡献记录
        </button>
        <button v-if="p.activity.length" class="subtle" @click="patch(p, { activity: [], activityEnd: '' })">
          移除记录
        </button>
      </template>
      <p v-if="p.kind === 'player'" class="hush">
        macOS 控制已打开的音乐或 Spotify，Windows 使用系统媒体控制。
      </p>
      <div class="rule"></div>
      <div class="flex between">
        <h3 class="h3">位置与尺寸</h3>
        <label class="rowcheck">
          <input
            class="toggle"
            type="checkbox"
            :checked="p.locked"
            @change="patch(p, { locked: !p.locked })"
          />
          锁定
        </label>
      </div>
      <div class="grid2">
        <label v-for="[k, label] in keys" :key="k" class="field">
          <span>{{ label }}</span>
          <input
            type="number"
            :disabled="p.locked"
            class="input"
            :value="Math.round(p[k] * (k === 'x' || k === 'w' ? physical.w : physical.h))"
            @change="update(k, $event)"
          />
        </label>
      </div>
      <div class="flex between">
        <span>独立底色</span>
        <input
          type="color"
          aria-label="独立底色"
          :value="p.tint || '#ffffff'"
          @input="p.tint = ($event.target as HTMLInputElement).value"
          @click="checkpoint"
        />
        <button class="icon sm" title="跟随主题" @click="patch(p, { tint: '', alpha: -1 })">
          <RotateCcw />
        </button>
      </div>
      <label class="field">
        <span class="field-value">
          面板不透明度
          <span>{{ p.alpha < 0 ? '跟随主题' : p.alpha + '%' }}</span>
        </span>
        <input
          type="range"
          min="25"
          max="100"
          :value="p.alpha < 0 ? 82 : p.alpha"
          @pointerdown="checkpoint"
          @input="p.alpha = ($event.target as HTMLInputElement).valueAsNumber"
        />
      </label>
      <div v-if="monitors.length > 1" class="vcol">
        <div class="rule"></div>
        <div class="h3">移到其他屏幕</div>
        <button
          v-for="m in monitors.filter((x) => x.id !== screenId)"
          :key="m.id"
          class="btn"
          @click="emit('move', m.id)"
        >
          <ArrowRightLeft />
          {{ m.name }}
        </button>
      </div>
      <button class="btn primary" @click="dismiss">完成</button>
    </div>
  </aside>
</template>
<style scoped>
.group-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.group-list button {
  font-size: 12px;
  min-height: 27px;
  padding: 3px 9px;
  border: 1px solid var(--line);
  border-radius: 9px;
}
.group-list button[aria-pressed='true'] {
  color: var(--accent);
  background: var(--accent-pale);
  border-color: var(--accent);
}
.inspector {
  background: var(--float);
  display: flex;
  flex-direction: column;
  width: 264px;
  flex: none;
  border-left: 1px solid var(--line);
  z-index: 50;
  min-height: 0;
}
.inspector header {
  padding: 13px 16px;
  border-bottom: 1px solid var(--line);
}
.scroll-inspector {
  padding: 16px 17px 24px;
  overflow: auto;
  flex: 1;
}
.scroll-inspector > * {
  flex: none;
}
code {
  white-space: normal;
  overflow-wrap: anywhere;
}
@media (max-width: 1000px) {
  .inspector {
    width: 236px;
  }
  .scroll-inspector {
    padding: 12px;
  }
}
</style>
