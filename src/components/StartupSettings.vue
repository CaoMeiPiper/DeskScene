<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ExternalLink, Power, RefreshCw } from '@lucide/vue'
import { api, mac, native, type LoginState } from '../bridge'
import { prefs, workspace } from '../studio'

const login = ref<LoginState | null>(null)
const problem = ref('')
const busy = ref(false)
const enabled = computed(() => login.value === 'on' || login.value === 'approval')
const editable = computed(() => enabled.value || login.value === 'off')
const tray = mac ? '菜单栏' : '系统托盘'
const summary = computed(() => {
  if (!native) return '网页预览不会写入系统启动项。'
  if (login.value === 'approval') return '系统批准后，登录时才会自动运行。'
  if (login.value === 'conflict') return '已保留其他副本的启动设置。'
  if (login.value === null || !editable.value) return '管理登录、显示场景和关闭工作台的行为。'
  const { loginQuiet, launchScene, restore } = prefs.value
  const target = workspace.value.scenes.find((s) => s.id === launchScene)
  const scene = target ? '「' + target.name + '」' : '上次选中的场景'
  if (!enabled.value)
    return restore ? '手动打开工作台时，同时显示' + scene + '。' : '手动启动时只打开工作台。'
  if (loginQuiet)
    return restore ? '登录后显示' + scene + '，工作台留在' + tray + '。' : '登录后只显示' + tray + '图标。'
  return restore ? '登录后打开工作台并显示' + scene + '。' : '登录后打开工作台。'
})
const messages: Record<LoginState, string> = {
  off: '开启后，登录当前账户时自动运行 DeskScene。',
  on: mac ? '已加入当前账户的登录项。' : '已登记当前账户的启动项，实际启动受 Windows 设置控制。',
  approval: '等待系统批准。请在系统登录项中允许 DeskScene。',
  conflict: '已有同名启动项指向其他位置，将保留原项。请先在旧版应用中关闭自启。',
  unavailable: !native
    ? '请在桌面客户端中设置开机自启。'
    : mac
      ? '请将 DeskScene 安装到「应用程序」后重试。'
      : '当前环境不支持系统登录项。',
  longPath: '安装路径过长。请将 DeskScene 移到路径较短的目录后重试。',
}
let ticket = 0
async function readLogin() {
  if (busy.value) return
  const own = ++ticket
  try {
    const result = await api.login()
    if (own !== ticket) return
    login.value = result
    problem.value = ''
  } catch (e) {
    if (own !== ticket) return
    login.value = null
    problem.value = String(e)
  }
}
function refresh() {
  if (!document.hidden) void readLogin()
}
async function changeLogin(event: Event) {
  const control = event.target as HTMLInputElement
  const target = control.checked
  control.checked = enabled.value
  if (!editable.value || busy.value) return
  ticket++
  busy.value = true
  problem.value = ''
  try {
    login.value = await api.login(target ? 'enable' : 'disable')
    if (editable.value && target !== enabled.value) problem.value = '启动项未更改，请检查系统设置后重试。'
  } catch (e) {
    login.value = await api.login().catch(() => null)
    problem.value = String(e)
  } finally {
    busy.value = false
  }
}
async function openSettings() {
  try {
    await api.login('settings')
  } catch (e) {
    problem.value = String(e)
  }
}
onMounted(() => {
  void readLogin()
  if (!native) return
  window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', refresh)
})
onUnmounted(() => {
  ticket++
  window.removeEventListener('focus', refresh)
  document.removeEventListener('visibilitychange', refresh)
})
</script>
<template>
  <section class="pane-card startup" aria-labelledby="startup-title">
    <div class="heading flex">
      <div class="emblem" aria-hidden="true"><Power :size="23" :stroke-width="1.75" /></div>
      <div class="behavior">
        <h2 id="startup-title" class="h2">启动与后台</h2>
        <p class="hush" role="status" data-launch-summary>{{ summary }}</p>
      </div>
      <button class="btn compact" v-if="native" :disabled="busy" @click="openSettings">
        {{ mac ? '系统登录项' : '系统启动设置' }}
        <ExternalLink :size="14" />
      </button>
    </div>
    <div v-if="problem" class="failure flex between" role="alert">
      {{ problem }}
      <button class="btn compact" :disabled="busy" @click="readLogin">
        <RefreshCw :size="14" />
        重新读取
      </button>
    </div>
    <label class="line-field">
      <span>
        开机自动启动
        <span class="hush" aria-live="polite">
          {{
            busy
              ? '正在更新系统启动项…'
              : login
                ? messages[login]
                : problem
                  ? '启动状态未知'
                  : '正在读取系统启动项…'
          }}
        </span>
      </span>
      <input
        class="toggle"
        type="checkbox"
        aria-label="开机自动启动"
        :disabled="busy || !editable"
        :checked="enabled"
        @change="changeLogin"
      />
    </label>
    <label class="line-field sub" :class="{ inactive: !enabled }">
      <span>
        静默启动
        <span class="hush">登录时收进{{ tray }}，手动打开仍会显示工作台。</span>
      </span>
      <input
        class="toggle"
        type="checkbox"
        aria-label="静默启动"
        :disabled="busy || !enabled"
        v-model="prefs.loginQuiet"
      />
    </label>
    <label class="line-field">
      <span>
        启动时显示桌面组件
        <span class="hush">手动和自动启动均生效。只加载场景，不移动系统图标或窗口。</span>
      </span>
      <input class="toggle" type="checkbox" aria-label="启动时显示桌面组件" v-model="prefs.restore" />
    </label>
    <label class="line-field sub" v-if="prefs.restore">
      <span>启动场景</span>
      <select v-model="prefs.launchScene" aria-label="启动场景" class="input">
        <option value="">上次选中的场景</option>
        <option v-for="s in workspace.scenes" :value="s.id" :key="s.id">{{ s.name }}</option>
      </select>
    </label>
    <label class="line-field">
      <span>
        关闭工作台后留在后台
        <span class="hush">通过{{ tray }}重新打开。关闭此选项后，点关闭按钮会退出应用。</span>
      </span>
      <input class="toggle" type="checkbox" aria-label="关闭工作台后留在后台" v-model="prefs.keep" />
    </label>
    <label class="line-field">
      <span>
        应用后自动收起工作台
        <span class="hush">手动应用场景后，工作台收进{{ tray }}。</span>
      </span>
      <input class="toggle" type="checkbox" aria-label="应用后自动收起工作台" v-model="prefs.hideEditor" />
    </label>
  </section>
</template>
<style scoped>
.startup {
  margin-bottom: 20px;
  background: linear-gradient(
    124deg,
    color-mix(in srgb, var(--accent-pale) 32%, var(--float)),
    var(--float) 50%
  );
}
.heading {
  gap: 13px;
  padding-bottom: 5px;
}
.behavior {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.emblem {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 14px;
  color: var(--accent);
  background: linear-gradient(135deg, var(--float), var(--accent-pale));
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--accent) 15%, transparent),
    0 3px 10px #183c3510;
}
.heading .btn {
  flex-shrink: 0;
}

.startup > .flex {
  margin-bottom: 6px;
}
.startup .hush {
  display: block;
  margin-top: 3px;
}
.startup .line-field {
  gap: 22px;
}
.startup .line-field:last-child {
  padding-bottom: 0;
}
.sub {
  padding-left: 18px;
  position: relative;
}
.sub::before {
  content: '';
  position: absolute;
  left: 0;
  top: 14px;
  bottom: 14px;
  width: 3px;
  border-radius: 2px;
  background: var(--accent-pale);
}
.sub select {
  max-width: min(230px, 65%);
}
.inactive {
  color: var(--soft);
}
.inactive .toggle {
  opacity: 0.5;
}
.failure {
  background: var(--error-bg);
  color: var(--alert);
  border-radius: 8px;
  padding: 8px 12px;
}
</style>
