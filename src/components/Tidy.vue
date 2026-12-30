<script setup lang="ts">
import { computed, ref } from 'vue'
import { X, FolderOpen, FolderDown, Monitor, ArrowRight, Check } from '@lucide/vue'
import { type Sort } from '../model'
import { groups, organizedScene } from '../organizer'
import { itemIcons } from '../icons'
import { api } from '../bridge'
import { dismiss, installScene, screen, scene, attempt, toast, sheet } from '../studio'
const source = ref('desktop'),
  busy = ref(false),
  folder = ref<{ id: string; name: string }>()
const name = ref('分类桌面'),
  wallpaper = ref(true),
  sort = ref<Sort>('modified')
const choices = computed(() => [
  { id: 'desktop', name: '系统桌面', icon: Monitor },
  { id: 'downloads', name: '下载目录', icon: FolderDown },
  { id: folder.value?.id || 'pick', name: folder.value?.name || '选择文件夹', icon: FolderOpen },
])
async function choose(index: number) {
  if (busy.value) return
  if (index === 2) {
    const pick = await api.pick<{ name: string; id: string }>('folder')
    if (!pick) return
    folder.value = pick
  }
  const item = choices.value[index]
  source.value = item.id
  name.value = index === 0 ? '分类桌面' : index === 1 ? '下载分类' : item.name.slice(0, 24) + ' · 分类'
}
async function create() {
  if (!name.value.trim() || busy.value) return
  busy.value = true
  try {
    const result = await api.files(source.value, [])
    if (sheet.value !== 'tidy') return
    installScene(
      organizedScene({
        title: name.value.trim(),
        source: source.value,
        theme: scene.value.theme,
        wallpaper: wallpaper.value,
        monitor: screen.value.id,
        portrait: screen.value.height > screen.value.width,
        sort: sort.value,
      }),
    )
    toast(
      '已分区显示 ' +
        result.items.length +
        ' 个项目' +
        (result.truncated ? '，目录过大，仅显示前 8000 项' : '，原件保留在文件夹中'),
    )
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div class="overlay" @pointerdown.self="dismiss">
    <form class="modal tidy vcol" role="dialog" aria-label="一键整理" @submit.prevent="attempt(create)">
      <div class="modal-title">
        <h2>一键整理</h2>
        <button type="button" class="icon" title="关闭" @click="dismiss"><X /></button>
      </div>
      <p class="hush">
        选择一个目录，新建 6 个自动更新的分区。只读取该目录下的项目，文件位置和现有场景都会保留。
      </p>
      <div class="sources">
        <button
          type="button"
          v-for="(item, i) in choices"
          :key="item.id"
          class="btn"
          :class="{ selected: item.id === source }"
          @click="attempt(() => choose(i))"
        >
          <component :is="item.icon" />
          <span class="truncate">{{ item.name }}</span>
          <Check v-if="item.id === source" :size="15" />
        </button>
      </div>
      <div class="buckets">
        <div class="bucket" v-for="g in groups" :key="g.title">
          <component :is="itemIcons[g.types[0]]" :size="20" />
          <span>{{ g.title }}</span>
        </div>
      </div>
      <div class="flex">
        <label class="field grow">
          <span>新场景名称</span>
          <input class="input" v-model="name" maxlength="32" />
        </label>
        <label class="field">
          <span>分区内排序</span>
          <select class="input" v-model="sort">
            <option value="modified">最近修改</option>
            <option value="name">文件名</option>
            <option value="size">大小优先</option>
            <option value="type">类型</option>
          </select>
        </label>
      </div>
      <label class="rowcheck">
        <input type="checkbox" class="toggle" v-model="wallpaper" />
        应用时显示主题壁纸
      </label>
      <p class="hush">
        {{
          wallpaper
            ? '主题壁纸会遮住原来的系统图标，收起桌面即可恢复。'
            : '桌面分区会叠加在原有壁纸和系统图标之上。'
        }}
      </p>
      <div class="flex end">
        <button type="button" class="btn" @click="dismiss">取消</button>
        <button class="btn primary" :disabled="busy || !name.trim()">
          {{ busy ? '读取中…' : '创建分类场景' }}
          <ArrowRight />
        </button>
      </div>
    </form>
  </div>
</template>
<style scoped>
.tidy {
  width: min(580px, 100%);
  gap: 14px;
}
.sources,
.buckets {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 9px;
}
.sources button {
  justify-content: center;
}
.buckets {
  gap: 8px;
  border-radius: 13px;
  padding: 12px;
  background: var(--accent-pale);
}
.bucket {
  padding: 14px;
  background: var(--float);
  border-radius: 9px;
  display: grid;
  gap: 6px;
  font-size: 13px;
  font-weight: 550;
}
.bucket svg {
  color: var(--accent);
}

@media (max-height: 660px) {
  .tidy {
    gap: 10px;
  }
  .bucket {
    display: flex;
    align-items: center;
    padding: 9px;
  }
}
</style>
