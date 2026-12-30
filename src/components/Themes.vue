<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Check,
  Plus,
  ImagePlus,
  Save,
  Download,
  Upload,
  Trash2,
  RotateCcw,
  Palette,
  ArrowLeft,
  ArrowRight,
} from '@lucide/vue'
import { scene, workspace, goto, checkpoint, toast, attempt, question, canUndo, undo } from '../studio'
import { themes, wallpaperNames, chooseFinish, finishNames } from '../themes'
import { api, wallpaper } from '../bridge'
import { cleanTheme } from '../transfer'
import { clone, uid, groupNames, type Finish, type Category, type Theme } from '../model'
import { itemIcons } from '../icons'
import MiniScene from './MiniScene.vue'
import FileBadge from './FileBadge.vue'
const t = computed(() => scene.value.theme)
const tab = ref<'colors' | 'icons'>('colors')
const colors = [
  ['sky', '天空'],
  ['haze', '渐变'],
  ['horizon', '地平线'],
  ['peak', '远景'],
  ['foot', '近景'],
  ['panel', '底色'],
  ['text', '文字'],
  ['accent', '强调色'],
] as const
const ranges = [
  ['alpha', '不透明度', 28, 100, '%'],
  ['radius', '圆角', 0, 54, 'px'],
  ['blur', '模糊', 0, 48, 'px'],
  ['shadow', '阴影', 0, 60, '%'],
] as const
const categories = Object.keys(groupNames).filter((k) => k !== 'all') as Category[]
const base = computed(() => [...workspace.value.presets, ...themes].find((x) => x.id === t.value.id))
const custom = computed(() => JSON.stringify(base.value) !== JSON.stringify(t.value))
function use(t: Theme) {
  checkpoint()
  scene.value.theme = clone(
    themes.some((v) => v.id === t.id) ? { ...t, motion: scene.value.theme.motion && t.motion } : t,
  )
}
function material(v: Finish) {
  if (t.value.finish === v) return
  checkpoint()
  Object.assign(t.value, chooseFinish(t.value, v))
}
async function save() {
  const name = await question(
    '存为我的主题',
    '保存在本机，其他场景也可以使用这套外观。',
    '保存',
    t.value.name,
  )
  if (!name) return
  const v = clone(t.value)
  v.name = name.slice(0, 32)
  v.id = uid()
  workspace.value.presets.unshift(v)
  use(v)
  toast('主题已保存')
}
async function remove(id: string) {
  if (await question('移除主题预设？', '使用中的场景会保留原来的配色。', '移除', undefined, true))
    workspace.value.presets = workspace.value.presets.filter((v) => v.id !== id)
}
async function importTheme() {
  const v = await api.pick<{ format: string; version: number; theme: Theme }>('json')
  if (!v) return
  if (!['deskscene-theme', 'deskscene'].includes(v.format) || v.version !== 1) throw Error('不支持的主题文件')
  const q = cleanTheme(v.theme)
  workspace.value.presets.unshift(q)
  use(q)
  toast('已导入主题，原布局保持不变')
}
async function exportTheme() {
  const item = cleanTheme(t.value)
  item.id = 'shared'
  if (
    item.iconPack &&
    !(await question(
      '要导出图标包吗？',
      '自定义图标会包含在主题中。本地壁纸、路径和文件不导出。',
      '包含图标',
    ))
  )
    delete item.iconPack
  if (
    await api.export('theme', JSON.stringify({ format: 'deskscene-theme', version: 1, theme: item }, null, 2))
  )
    toast('主题已导出')
}
async function loadImage(data: string) {
  const img = new Image()
  img.src = data
  await img.decode()
  return img
}
function raster(img: HTMLImageElement, size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const r = Math.min(size / img.width, size / img.height)
  ctx.drawImage(img, (size - img.width * r) / 2, (size - img.height * r) / 2, img.width * r, img.height * r)
  return canvas
}
async function chooseIcon(cat: Category) {
  const v = await api.pick<string>('icon')
  if (!v) return
  const img = await loadImage(v)
  const value = raster(img, 88).toDataURL('image/png')
  checkpoint()
  t.value.iconPack = { ...t.value.iconPack, [cat]: value }
}
function clearIcon(cat: Category) {
  checkpoint()
  if (t.value.iconPack) delete t.value.iconPack[cat]
}
async function picture() {
  const ref = await api.pick<string>('image')
  if (ref) {
    await loadImage(await wallpaper(ref))
    checkpoint()
    t.value.image = ref
    scene.value.wallpaper = true
  }
}
async function palette() {
  if (!t.value.image) return
  const canvas = raster(await loadImage(await wallpaper(t.value.image)), 36),
    pixels = canvas.getContext('2d')!.getImageData(0, 0, 36, 36).data
  let r = 0,
    g = 0,
    b = 0,
    n = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 152) continue
    r += pixels[i]
    g += pixels[i + 1]
    b += pixels[i + 2]
    n++
  }
  if (!n) throw Error('图片没有不透明区域')
  const shade = (dest: number, f: number) =>
    '#' +
    [r, g, b]
      .map((a) =>
        Math.round((a / n) * (1 - f) + dest * f)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  const dark = (r * 0.299 + g * 0.587 + b * 0.114) / n < 127
  checkpoint()
  Object.assign(t.value, {
    panel: shade(dark ? 10 : 255, 0.72),
    text: shade(dark ? 255 : 8, 0.92),
    accent: shade(dark ? 255 : 0, 0.48),
  })
  toast('已从图片提取配色')
}
</script>
<template>
  <div class="theme-page">
    <div class="catalog">
      <div class="flex between wrap">
        <h2 class="h2">主题库</h2>
        <div class="flex">
          <button class="btn compact" @click="attempt(importTheme)">
            <Download />
            导入
          </button>
          <button class="btn compact" @click="attempt(exportTheme)">
            <Upload />
            导出
          </button>
        </div>
      </div>
      <div v-for="(list, i) in [workspace.presets, themes]" :key="i">
        <h3 v-if="list.length" class="kicker">{{ i === 0 ? '我的主题' : '内置主题' }} · {{ list.length }}</h3>
        <div class="theme-grid">
          <div class="theme-set" v-for="v in list" :key="v.id">
            <button class="pick-theme" :aria-pressed="t.id === v.id" @click="use(v)">
              <MiniScene :theme="v" sample />
              <span>
                <span class="truncate">{{ v.name }}</span>
                <Check v-if="t.id === v.id" :size="15" />
              </span>
            </button>
            <button v-if="i === 0" class="delete-theme icon sm" title="移除主题" @click="remove(v.id)">
              <Trash2 />
            </button>
          </div>
        </div>
      </div>
      <button class="btn" @click="goto('design')">
        <ArrowLeft />
        返回桌面布局
      </button>
    </div>
    <aside class="theme-editor vcol">
      <div class="flex between">
        <h3 class="h3 grow truncate">{{ t.name }}{{ custom ? ' · 已调整' : '' }}</h3>
        <button title="撤销修改" class="icon sm" :disabled="!canUndo" @click="undo()"><RotateCcw /></button>
        <button class="btn compact soft" @click="save">
          <Save />
          另存
        </button>
      </div>
      <MiniScene :theme="t" sample />
      <div class="switcher">
        <button :aria-pressed="tab === 'colors'" @click="tab = 'colors'">外观编辑</button>
        <button :aria-pressed="tab === 'icons'" @click="tab = 'icons'">图标包</button>
      </div>
      <template v-if="tab === 'colors'">
        <label class="flex between">
          应用主题壁纸
          <input type="checkbox" class="toggle" v-model="scene.wallpaper" @click="checkpoint" />
        </label>
        <div class="field">
          <span>组件材质</span>
          <div class="finishes" role="group" aria-label="组件材质">
            <button
              v-for="(name, id) in finishNames"
              :key="id"
              type="button"
              :aria-pressed="t.finish === id"
              @click="material(id)"
            >
              {{ name }}
            </button>
          </div>
        </div>
        <div class="grid2">
          <label class="field">
            <span>背景样式</span>
            <select class="input" v-model="t.art" @focus="checkpoint" @change="delete t.image">
              <option v-for="(name, k) in wallpaperNames" :key="k" :value="k">{{ name }}</option>
            </select>
          </label>
          <label class="field">
            <span>字体</span>
            <select class="input" v-model="t.font" @focus="checkpoint">
              <option value="system">系统</option>
              <option value="serif">宋体</option>
              <option value="mono">等宽</option>
              <option value="round">圆体</option>
            </select>
          </label>
        </div>
        <div class="flex">
          <button class="btn grow" @click="attempt(picture)">
            <ImagePlus />
            {{ t.image ? '更换壁纸' : '选择本地壁纸' }}
          </button>
          <button v-if="t.image" class="icon" title="从壁纸取色" @click="attempt(palette)">
            <Palette />
          </button>
          <button
            v-if="t.image"
            class="icon"
            title="恢复内置壁纸"
            @click="
              () => {
                checkpoint()
                delete t.image
              }
            "
          >
            <RotateCcw />
          </button>
        </div>
        <div class="palette">
          <label v-for="[key, label] in colors" :key="key">
            <input type="color" :aria-label="label" v-model="t[key]" @click="checkpoint" />
            {{ label }}
          </label>
        </div>
        <label class="field" v-for="[key, label, min, max, unit] in ranges" :key="key">
          <span class="field-value">
            {{ label }}
            <span>{{ t[key] }}{{ unit }}</span>
          </span>
          <input type="range" :min="min" :max="max" v-model.number="t[key]" @pointerdown="checkpoint" />
        </label>
        <label class="flex between">
          界面过渡动画
          <input type="checkbox" class="toggle" v-model="t.motion" @click="checkpoint" />
        </label>
      </template>
      <template v-else>
        <div class="grid2">
          <button
            v-for="(label, k) in { soft: '彩色', mono: '单色', outline: '线性', pixel: '像素' }"
            :key="k"
            class="btn style-demo"
            :class="{ selected: t.icons === k }"
            @click="
              () => {
                checkpoint()
                t.icons = k
              }
            "
          >
            <FileBadge
              :theme="{ ...t, icons: k as Theme['icons'], iconPack: undefined }"
              source="none"
              :preview="false"
              :item="{ kind: 'folder', ext: '', size: 0, name: '', id: '', modified: 0 }"
            />
            {{ label }}
          </button>
        </div>
        <p class="hush">为不同文件类型指定图标，支持 PNG、JPEG 和 WebP。</p>
        <div v-for="k in categories" :key="k" class="flex">
          <img v-if="t.iconPack?.[k]" width="26" height="26" :src="t.iconPack[k]" alt="" />
          <component v-else :is="itemIcons[k]" :size="21" />
          <div class="grow">{{ groupNames[k] }}</div>
          <button class="btn compact" @click="attempt(() => chooseIcon(k))">
            <Plus />
            选择
          </button>
          <button v-if="t.iconPack?.[k]" title="恢复默认图标" class="icon sm" @click="clearIcon(k)">
            <RotateCcw />
          </button>
        </div>
      </template>
      <button class="btn primary" @click="goto('design')">
        查看桌面
        <ArrowRight />
      </button>
    </aside>
  </div>
</template>
<style scoped>
.finishes {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: var(--hover);
  padding: 3px;
  border-radius: 10px;
  gap: 2px;
}
.finishes button {
  font-size: 12px;
  color: var(--soft);
  border-radius: 8px;
  padding: 6px 0;
  min-width: 0;
}
.finishes button:hover {
  color: var(--accent);
}
.finishes button[aria-pressed='true'] {
  background: var(--float);
  box-shadow: 0 1px 4px #152f3318;
  color: var(--accent);
  font-weight: 600;
}
.theme-page {
  display: flex;
  flex: 1;
  min-height: 0;
}
.catalog {
  padding: 22px 25px;
  overflow: auto;
  flex: 1;
  min-width: 0;
}
.catalog .kicker {
  margin: 22px 0 11px;
}
.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 179px), 1fr));
  gap: 16px;
}
.theme-set {
  position: relative;
  min-width: 0;
}
.pick-theme {
  display: block;
  text-align: left;
  min-width: 0;
  width: 100%;
  border-radius: 12px;
}
.pick-theme > span {
  display: flex;
  justify-content: space-between;
  padding: 9px 2px 3px;
  font-size: 13px;
  font-weight: 510;
}
.pick-theme:hover .miniscene {
  box-shadow:
    var(--outline),
    0 5px 14px #173d421f;
}
.pick-theme[aria-pressed='true'] .miniscene {
  box-shadow:
    0 0 0 2px var(--bg),
    0 0 0 4px var(--accent);
}
.pick-theme[aria-pressed='true'] {
  color: var(--accent);
}
.catalog > .btn {
  margin-top: 24px;
}
.theme-editor {
  width: 305px;
  background: var(--float);
  border-left: 1px solid var(--line);
  padding: 20px;
  overflow: auto;
  gap: 15px;
}
.theme-editor > * {
  flex: none;
}
.theme-editor .miniscene {
  max-height: 151px;
}
.style-demo {
  --icon-size: 31px;
  min-height: 49px;
}
.palette {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.palette label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: var(--soft);
  text-align: center;
}
.palette input {
  width: 100%;
}
.delete-theme {
  position: absolute;
  right: 6px;
  top: 6px;
  background: var(--float);
  color: var(--alert);
}
@media (max-width: 1000px) {
  .catalog {
    padding: 16px;
  }
  .theme-editor {
    width: 261px;
    padding: 15px;
  }
  .theme-grid {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr));
  }
}
</style>
