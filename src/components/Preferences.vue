<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { RotateCcw, Keyboard, Database, ShieldCheck, Power, SlidersHorizontal, RefreshCw } from '@lucide/vue'
import { api, mac, native } from '../bridge'
import OriginalDesktop from './OriginalDesktop.vue'
import StartupSettings from './StartupSettings.vue'
import { prefs, workspace, attempt, quit, restoreVersion, hotkeyIssues } from '../studio'
import { localTime } from '../model'
import { hotkeyText, humanizeChord } from '../shortcuts'
defineProps<{ recovery?: boolean }>()
const revisions = ref<[number, number, number][]>([])
const rows = [
  ['energySaver', '节能模式', '时钟平时显示到分钟，悬停时显示秒数。宠物散步之间休息更久。'],
  ['openSingle', '单击打开文件', '默认双击打开，右键显示其他操作。'],
  ['hideOnDouble', '双击空白隐藏或恢复组件', '适用于开启主题壁纸的桌面，透明模式下空白区域由系统接收。'],
  ['snap', '自动对齐', '吸附到网格或邻近边缘，按住 Alt / Option 临时关闭。'],
] as const
async function refresh() {
  if (native) revisions.value = await api.storage<[number, number, number][]>('history')
}
onMounted(() => void attempt(refresh))
</script>
<template>
  <div class="pagebody prefs" :class="{ recovery }">
    <template v-if="!recovery">
      <StartupSettings />
      <OriginalDesktop />
      <div class="pane-card">
        <h2 class="h3 flex">
          <SlidersHorizontal :size="18" />
          常规
        </h2>
        <label class="line-field">
          <span>
            工作台外观
            <span class="hush block">各个场景的桌面主题保持独立。</span>
          </span>
          <select class="input" aria-label="工作台外观" v-model="prefs.appearance">
            <option value="system">跟随系统</option>
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </label>
        <label class="line-field" v-for="[key, title, desc] in rows" :key="key">
          <span>
            <span>{{ title }}</span>
            <span class="hush block">{{ desc }}</span>
          </span>
          <input class="toggle" type="checkbox" v-model="prefs[key]" />
        </label>
        <label class="line-field">
          <span>文件夹自动刷新</span>
          <select v-model="prefs.interval" class="input">
            <option :value="0">手动刷新</option>
            <option v-for="s in [5, 12, 30, 60, 120]" :key="s" :value="s">每 {{ s }} 秒</option>
          </select>
        </label>
      </div>
      <div class="pane-card">
        <div class="flex between">
          <h2 class="h3 flex">
            <Keyboard :size="18" />
            全局快捷键
          </h2>
          <input type="checkbox" aria-label="启用全局快捷键" class="toggle" v-model="prefs.hotkeys" />
        </div>
        <label class="line-field">
          <span>
            快捷键方案
            <span class="hush block">
              {{
                prefs.shortcutStyle === 'function'
                  ? '使用 Ctrl + Shift 和功能键。部分键盘需要同时按住 Fn。'
                  : '如果虚拟机截获按键或出现冲突，可切换到功能键方案。'
              }}
            </span>
          </span>
          <select
            v-model="prefs.shortcutStyle"
            class="input"
            aria-label="快捷键方案"
            :disabled="!prefs.hotkeys"
          >
            <option value="classic">默认组合</option>
            <option value="function">功能键</option>
          </select>
        </label>
        <div v-if="prefs.hotkeys" class="keyrows">
          <div
            v-for="entry in [
              ['打开工作台', 'D'],
              ['显示或收起桌面', 'H'],
              ...workspace.scenes.slice(0, 9).map((q, i) => ['切换到 ' + q.name, String(i + 1)]),
            ]"
            :key="entry[1]"
            class="flex between"
          >
            <span class="truncate">{{ entry[0] }}</span>
            <kbd>{{ hotkeyText(prefs.shortcutStyle, entry[1], mac) }}</kbd>
          </div>
        </div>
        <p class="msgbar fail" v-if="hotkeyIssues.length">
          以下快捷键不可用，可更换方案或使用托盘菜单。{{
            hotkeyIssues.map((key) => humanizeChord(key, mac)).join('、')
          }}
        </p>
      </div>
    </template>
    <div class="pane-card">
      <div class="flex between">
        <h2 class="h3 flex">
          <Database :size="18" />
          本地版本记录
        </h2>
        <button class="icon" title="刷新历史" @click="attempt(refresh)"><RefreshCw /></button>
      </div>
      <p class="hush">自动保留最近 12 次保存。恢复只影响场景和设置。</p>
      <div class="history" v-if="revisions.length">
        <div class="line-field" v-for="([id, seconds, bytes], i) in revisions" :key="id">
          <span>{{ localTime(seconds * 1000) }} · {{ Math.ceil(bytes / 1024) }} KB</span>
          <button v-if="i || recovery" class="btn compact" @click="attempt(() => restoreVersion(id))">
            <RotateCcw />
            恢复
          </button>
          <span v-else class="pill">最近保存</span>
        </div>
      </div>
      <p v-else class="hush">暂无历史版本。</p>
    </div>
    <template v-if="!recovery">
      <div class="pane-card vcol">
        <h2 class="h3 flex">
          <ShieldCheck :size="18" />
          数据与权限
        </h2>
        <p class="hush">
          DeskScene
          在本机保存配置、映射路径、图片和原始位置。原始备份独立于版本历史，不含窗口标题。扩展仅支持声明式模板。应用不会自动上传文件，也不会替你改变系统权限。
        </p>
        <p class="hush">
          只在选择对应功能时申请文件夹访问、Finder
          自动化或辅助功能授权。关闭桌面层会撤下分区和临时壁纸。可在「窗口与图标」撤销上一次排列，或使用「恢复原始桌面」回到首次备份的位置。
        </p>
        <p class="hush">
          配置位置　{{
            mac
              ? '~/Library/Application Support/studio.deskscene.desktop/'
              : '%APPDATA%\\studio.deskscene.desktop\\'
          }}
        </p>
        <div class="flex between">
          <span class="footnote">DeskScene · MIT</span>
          <button v-if="native" class="btn" @click="attempt(quit)">
            <Power />
            保存并退出
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
<style scoped>
.prefs {
  max-width: 890px;
  width: 100%;
  margin: 0 auto;
}
.prefs .h3 {
  margin-bottom: 6px;
}
.line-field {
  gap: 24px;
}
.line-field select {
  max-width: 136px;
}
.block {
  display: block;
  margin-top: 3px;
}
.keyrows {
  margin-top: 17px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr));
  gap: 14px 46px;
}
kbd {
  padding: 5px 9px;
  background: var(--hover);
  border-radius: 6px;
  font:
    12px ui-monospace,
    Menlo,
    monospace;
  white-space: nowrap;
}
.history {
  margin-top: 9px;
  max-height: 207px;
  overflow: auto;
  padding-right: 7px;
}
.history .line-field {
  padding: 7px 0;
  font-size: 12px;
}
.recovery {
  max-height: 55vh;
  min-width: 400px;
}
</style>
