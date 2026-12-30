<script setup lang="ts">
import { ref, computed } from 'vue'
import { Blocks, ArrowDownToLine, ArrowUpFromLine, Trash2, Plus, ArrowRight, Check, Info } from '@lucide/vue'
import { templates, themes, builtins, templatePets } from '../themes'
import {
  add,
  addScene,
  attempt,
  workspace,
  question,
  toast,
  screenId,
  monitors,
  installScene,
} from '../studio'
import { api } from '../bridge'
import { parsePlugin, importScene } from '../transfer'
import type { Plugin } from '../model'
import { TOKENS } from '../model'
import { slotIcons } from '../icons'
import MiniScene from './MiniScene.vue'
const emit = defineEmits<{ import: [] }>()
const tab = ref<'templates' | 'plugins' | 'shared'>('templates')
const shared = Object.values(
  import.meta.glob('../../community/scenes/*.json', { eager: true, import: 'default' }),
).map((raw) => {
  const scene = importScene(raw)
  return { raw, name: scene.name, theme: scene.theme, layouts: Object.values(scene.layouts) }
})
function useShared(raw: unknown) {
  const order = [screenId.value, ...monitors.value.map((m) => m.id).filter((id) => id !== screenId.value)]
  installScene(importScene(raw, order))
}
const cards = templates.map((t) => ({
  ...t,
  tiles: t.panels(),
  pets: templatePets(t.id),
  appearance: themes.find((x) => x.id === t.theme)!,
}))
const filter = ref('全部')
const tag = (key: string) => '{{' + key + '}}'
const filtered = computed(() => cards.filter((c) => filter.value === '全部' || filter.value === c.category))
const available = computed(() => [...workspace.value.plugins, ...builtins])
const source = ref(
  JSON.stringify(
    {
      version: 1,
      title: '下班倒数',
      author: '我',
      glyph: 'coffee',
      headline: '{{time}}',
      caption: '{{weekday}} · {{date}}',
      footer: '{{text}}',
      alignment: 'center',
    },
    null,
    2,
  ),
)
const draft = computed(() => {
  try {
    return { plugin: parsePlugin(JSON.parse(source.value)) }
  } catch (e) {
    return { error: String(e) }
  }
})
async function pick() {
  const v = await api.pick('json')
  if (!v) return
  const p = parsePlugin(v)
  workspace.value.plugins.push(p)
  toast('已添加扩展「' + p.title + '」')
}
async function savePlugin(v: Plugin) {
  const { id, ...item } = v
  if (await api.export('plugin', JSON.stringify(item, null, 2))) toast('已导出组件清单')
}
async function remove(id: string) {
  if (await question('移除此扩展？', '现有场景中的组件会保留自己的副本。', '移除', undefined, true))
    workspace.value.plugins = workspace.value.plugins.filter((p) => p.id !== id)
}
function makePlugin() {
  if (draft.value.plugin) {
    const v = parsePlugin(draft.value.plugin)
    workspace.value.plugins.unshift(v)
    toast('已添加到扩展库')
  }
}
</script>
<template>
  <div class="pagebody library">
    <div class="flex between wrap">
      <div class="switcher">
        <button :aria-pressed="tab === 'templates'" @click="tab = 'templates'">场景模板</button>
        <button :aria-pressed="tab === 'shared'" @click="tab = 'shared'">社区模板</button>
        <button :aria-pressed="tab === 'plugins'" @click="tab = 'plugins'">扩展组件</button>
      </div>
      <button class="btn" @click="tab === 'plugins' ? attempt(pick) : emit('import')">
        <ArrowDownToLine />
        导入{{ tab === 'plugins' ? '扩展' : '场景' }}
      </button>
    </div>
    <template v-if="tab === 'templates'">
      <div class="flex wrap">
        <button
          class="subtle"
          v-for="q in ['全部', '工作', '专注', '生活', '空白']"
          :key="q"
          :class="{ active: filter === q }"
          @click="filter = q"
        >
          {{ q }}
        </button>
        <span class="grow"></span>
        <span class="hush">为{{ screenId === 'main' ? '主屏' : '选中屏幕' }}创建新场景，保留原布局</span>
      </div>
      <div class="template-grid">
        <button class="template-card" v-for="c in filtered" :key="c.id" @click="addScene(c.id)">
          <MiniScene :theme="c.appearance" :panels="c.tiles" :pets="c.pets" />
          <div class="flex between">
            <b>{{ c.name }}</b>
            <ArrowRight :size="16" />
          </div>
          <span class="hush">{{ c.note }}</span>
        </button>
      </div>
    </template>
    <template v-else-if="tab === 'shared'">
      <div class="msgbar">
        <Info />
        这些示例来自项目的 community 目录，可离线使用。点击模板会创建新场景，多余的屏幕布局会保留到下次连接。
      </div>
      <div class="template-grid">
        <button class="template-card" v-for="c in shared" :key="c.name" @click="useShared(c.raw)">
          <MiniScene :theme="c.theme" :panels="c.layouts[0].panels" />
          <div class="flex between">
            <b>{{ c.name }}</b>
            <ArrowRight :size="16" />
          </div>
          <span class="hush">DeskScene · {{ c.layouts.length }} 块屏幕 · {{ c.theme.name }}</span>
        </button>
      </div>
      <div class="pane-card vcol">
        <h3 class="h3">分享你的布局</h3>
        <p class="hush">
          在工作台选择「分享」并导出场景。对方可以直接导入
          JSON，重新选择自己的文件夹。桌面图标位置和窗口绑定始终留在本机。
        </p>
      </div>
    </template>
    <template v-else>
      <div class="msgbar">
        <Info />
        扩展只读取下方列出的显示变量。导入清单不会运行第三方脚本，组件不需要联网。
      </div>
      <div class="plugin-grid">
        <div class="vcol">
          <div v-for="p in available" :key="p.id" class="pane-card flex">
            <span class="p-icon"><component :is="slotIcons[p.glyph]" :size="23" /></span>
            <div class="grow">
              <div class="h3 truncate">{{ p.title }}</div>
              <div class="hush truncate">{{ p.author }}</div>
            </div>
            <button
              v-if="!builtins.some((x) => x.id === p.id)"
              class="icon sm danger"
              title="删除"
              @click="remove(p.id)"
            >
              <Trash2 />
            </button>
            <button class="icon sm" title="导出组件" @click="attempt(() => savePlugin(p))">
              <ArrowUpFromLine />
            </button>
            <button class="btn compact" @click="add('extension', {}, p)">
              <Plus />
              添加
            </button>
          </div>
        </div>
        <div class="vcol pane-card">
          <div class="h3 flex">
            <Blocks :size="17" />
            创建扩展
          </div>
          <textarea
            v-model="source"
            class="input plugin-source"
            aria-label="组件清单"
            spellcheck="false"
          ></textarea>
          <p v-if="draft.error" class="hush danger">{{ draft.error }}</p>
          <p v-else class="flex hush">
            <Check :size="14" />
            格式正确
          </p>
          <div class="hush">可用的变量</div>
          <div class="token-list">
            <code v-for="v in TOKENS" :key="v">{{ tag(v) }}</code>
          </div>
          <button class="btn primary" :disabled="!!draft.error" @click="makePlugin">保存到扩展库</button>
        </div>
      </div>
    </template>
  </div>
</template>
<style scoped>
.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr));
  gap: 18px;
}
.template-card {
  display: block;
  text-align: left;
  border: 1px solid var(--line);
  background: var(--float);
  border-radius: 14px;
  padding: 9px;
  overflow: hidden;
}
.template-card:hover {
  border-color: var(--accent);
  box-shadow: 0 5px 18px #17303512;
}
.template-card .flex {
  margin: 13px 5px 3px;
  font-size: 14px;
  font-weight: 500;
}
.template-card .hush {
  display: block;
  margin: 1px 5px 6px;
}
.template-card svg {
  color: var(--accent);
}
.plugin-grid {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  gap: 16px;
  align-items: start;
}
.plugin-grid > * {
  min-width: 0;
}
.p-icon {
  display: grid;
  place-items: center;
  height: 42px;
  width: 42px;
  flex: none;
  background: var(--accent-pale);
  border-radius: 12px;
  color: var(--accent);
}
.plugin-source.input {
  height: 282px;
  font:
    12px/1.55 Menlo,
    monospace;
  padding: 12px;
}
.token-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
code {
  background: var(--hover);
  font-size: 11px;
  padding: 2px 4px;
  border-radius: 4px;
  color: var(--soft);
}
@media (max-width: 1060px) {
  .plugin-grid {
    grid-template-columns: 1fr;
  }
  .template-grid {
    gap: 11px;
  }
}
</style>
