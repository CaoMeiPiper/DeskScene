<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { X, ShieldCheck, Download, Upload, Copy, Image } from '@lucide/vue'
import { scene, dismiss, toast, attempt, monitors } from '../studio'
import { share, importScene } from '../transfer'
import { api } from '../bridge'
import { kindNames } from '../model'
import MiniScene from './MiniScene.vue'
import { previewSeats } from '../pets/perches'
const emit = defineEmits<{ import: [] }>()
const titles = ref(false)
const no = ref(0)
const preview = ref<HTMLElement>()
const bundle = computed(() => share(scene.value, titles.value))
const sample = computed(() =>
  importScene(
    bundle.value,
    monitors.value.map((d) => d.id),
  ),
)
const panels = computed(() => Object.values(sample.value.layouts)[no.value]?.panels || [])
const pets = computed(() => Object.values(sample.value.layouts)[no.value]?.pets)
const seats = computed(() => previewSeats(pets.value, panels.value))
const text = computed(() => JSON.stringify(bundle.value, null, 2))
const showText = ref(false)
async function exportFile() {
  if (await api.export('scene', text.value)) toast('已导出场景包')
}
async function copy() {
  try {
    await navigator.clipboard.writeText(text.value)
    toast('已复制可分享的 JSON')
  } catch {
    showText.value = true
  }
}
async function picture() {
  await nextTick()
  const canvas = document.createElement('canvas')
  canvas.width = 1600
  canvas.height = 900
  const ctx = canvas.getContext('2d')!,
    theme = sample.value.theme
  const svg = preview.value?.querySelector<SVGElement>('.landscape>svg')
  const g = ctx.createLinearGradient(0, 0, 1600, 900)
  g.addColorStop(0, theme.sky)
  g.addColorStop(0.48, theme.haze)
  g.addColorStop(1, theme.horizon)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1600, 900)
  if (svg) {
    const source = svg.cloneNode(true) as SVGElement
    source.setAttribute('width', '1600')
    source.setAttribute('height', '900')
    const xml = new XMLSerializer()
      .serializeToString(source)
      .replace(/var\(--(sky|horizon|peak|foot|haze)\)/g, (_, key: keyof typeof theme) => String(theme[key]))
    const art = new window.Image()
    art.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)
    await art.decode()
    ctx.drawImage(art, 0, 0)
  }
  // Frost the illustration once, before adding any labels or placeholders.
  const matte = document.createElement('canvas')
  matte.width = canvas.width
  matte.height = canvas.height
  const backdrop = matte.getContext('2d')!
  if (theme.blur > 0) {
    backdrop.filter = 'blur(' + theme.blur + 'px) saturate(140%)'
    backdrop.drawImage(canvas, 0, 0)
  }
  for (const p of panels.value) {
    const [x, y, w, h] = [p.x * 1600, p.y * 900, p.w * 1600, p.collapsed ? 54 : p.h * 900]
    const r = Math.min(w / 2, h / 2, theme.radius)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    if (theme.blur > 0) {
      ctx.save()
      ctx.clip()
      ctx.drawImage(matte, 0, 0)
      ctx.restore()
    }
    ctx.fillStyle = p.tint || theme.panel
    ctx.globalAlpha = (p.alpha === -1 ? theme.alpha : p.alpha) / 100
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.save()
    ctx.clip()
    const sheen = ctx.createLinearGradient(x, y, x + w, y + h)
    sheen.addColorStop(0, '#ffffff44')
    sheen.addColorStop(0.51, '#ffffff04')
    sheen.addColorStop(1, '#ffffff1f')
    if (theme.blur > 0) {
      ctx.fillStyle = sheen
      ctx.fill()
    }
    ctx.strokeStyle = theme.art === 'pixel' ? theme.text : '#ffffff9e'
    ctx.lineWidth = theme.art === 'pixel' ? 5 : 2
    ctx.stroke()
    ctx.fillStyle = theme.text
    ctx.font = '600 21px sans-serif'
    const occupied = seats.value.filter((s) => s.mini && s.tile === p.id).length * 34
    ctx.fillText(p.title || kindNames[p.kind], x + 21 + occupied, y + 34, w - 40 - occupied)
    ctx.fillStyle = theme.accent
    ctx.globalAlpha = 0.52
    if (p.kind === 'clock') {
      ctx.font = '500 65px sans-serif'
      ctx.fillText('10:24', x + 27, y + Math.max(115, h * 0.61), w - 55)
    } else if (!p.collapsed && p.kind === 'files' && p.layout === 'tiles') {
      for (let a = 0; a < Math.min(12, Math.floor((w - 10) / 96) * Math.floor((h - 40) / 84)); a++) {
        const cols = Math.floor((w - 10) / 96),
          l = x + 38 + (a % cols) * 96,
          t = y + 63 + Math.floor(a / cols) * 84
        ctx.fillRect(l, t + 6, 50, 36)
        ctx.fillRect(l, t, 24, 8)
        ctx.globalAlpha = 0.24
        ctx.fillRect(l - 3, t + 51, 56, 5)
        ctx.globalAlpha = 0.52
      }
    } else {
      for (let j = 0; j < Math.min(6, Math.floor((h - 38) / 36)); j++) {
        ctx.globalAlpha = 0.35
        ctx.fillRect(x + 26, y + 61 + j * 36, 13, 13)
        ctx.globalAlpha = 0.21
        ctx.fillRect(x + 53, y + 64 + j * 36, (w - 96) * (1 - (j % 3) * 0.16), 7)
      }
    }
    ctx.restore()
  }
  // Render only our static vector figures. Nicknames, moods and private text
  // do not enter this picture or the transferable scene data.
  for (const s of seats.value) {
    const el = preview.value?.querySelector<SVGElement>('[data-companion="' + s.id + '"]')
    if (!el) continue
    const svg = el.cloneNode(true) as SVGElement
    svg.setAttribute('width', String(s.w * 2))
    svg.setAttribute('height', String(s.h * 2))
    for (const key of ['position', 'top', 'left', 'width', 'height']) svg.style.removeProperty(key)
    for (const n of svg.querySelectorAll('.pet-asleep,.pet-pad')) n.setAttribute('opacity', '0')
    const art = new window.Image()
    art.src =
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
    await art.decode()
    ctx.save()
    if (theme.art === 'ink') ctx.filter = 'sepia(40%) saturate(42%) contrast(103%)'
    ctx.drawImage(art, s.x, s.y, s.w, s.h)
    ctx.restore()
  }
  if (await api.export('preview', canvas.toDataURL('image/png'))) toast('已导出隐藏个人内容的布局示意图')
}
</script>
<template>
  <div class="overlay" @pointerdown.self="dismiss">
    <div class="modal share-box vcol" role="dialog">
      <div class="modal-title">
        <h2>分享场景</h2>
        <button class="icon" title="关闭" @click="dismiss"><X /></button>
      </div>
      <div ref="preview"><MiniScene :theme="sample.theme" :panels="panels" :pets="pets" /></div>
      <div class="flex between">
        <b class="truncate">{{ sample.name }}</b>
        <div class="flex">
          <select v-if="bundle.layouts.length > 1" class="input" aria-label="预览屏幕" v-model="no">
            <option v-for="(_, i) in bundle.layouts" :key="i" :value="i">屏幕 {{ i + 1 }}</option>
          </select>
          <span class="pill">{{ (text.length / 1024).toFixed(1) }} KB</span>
        </div>
      </div>
      <div class="msgbar">
        <ShieldCheck />
        <span>
          场景包包含布局、配色、组件和宠物设置。宠物昵称、路径、文件、壁纸、图标图片、待办、便签、窗口和图标快照留在本机。
        </span>
      </div>
      <label class="rowcheck">
        <input type="checkbox" v-model="titles" />
        保留自定义名称和扩展组件的文本模板
      </label>
      <textarea
        v-if="showText"
        class="input"
        readonly
        :value="text"
        @focus="($event.target as HTMLTextAreaElement).select()"
      ></textarea>
      <div class="flex between wrap">
        <button class="subtle" @click="emit('import')">
          <Download :size="15" />
          导入
        </button>
        <div class="flex">
          <button class="icon" title="复制 JSON" @click="copy"><Copy /></button>
          <button class="btn" @click="attempt(picture)">
            <Image />
            示意图
          </button>
          <button class="btn primary" @click="attempt(exportFile)">
            <Upload />
            导出场景
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
<style scoped>
.share-box {
  width: min(480px, 100%);
}
.share-box > * {
  flex: none;
}
</style>
