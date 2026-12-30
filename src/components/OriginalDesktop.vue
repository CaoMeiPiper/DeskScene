<script setup lang="ts">
import { computed } from 'vue'
import { History, MonitorCheck, ShieldCheck, RefreshCw, CircleAlert, ScanLine } from '@lucide/vue'
import { native } from '../bridge'
import { localTime } from '../model'
import { issueText, resultText } from '../recovery'
import {
  attempt,
  originalDesktop as saved,
  backupBusy,
  backupError,
  restoring,
  quitting,
  prepareBackup,
  setRestoreOnExit,
  restoreOriginal,
  activeLive,
  outstanding,
} from '../studio'
const partial = computed(() => saved.value && (saved.value.icons === null || saved.value.windows === null))
const busy = computed(() => backupBusy.value || restoring.value || quitting.value)
const last = computed(() => saved.value?.last)
const label = computed(() =>
  !native
    ? '模拟备份'
    : backupError.value
      ? '备份异常'
      : !saved.value
        ? '正在备份'
        : partial.value
          ? '部分已备份'
          : '本机已备份',
)
async function toggle(e: Event) {
  const el = e.target as HTMLInputElement
  const checked = el.checked
  await attempt(() => setRestoreOnExit(checked))
  el.checked = !!saved.value?.auto
}
</script>
<template>
  <div class="pane-card originals" aria-labelledby="original-title">
    <div class="summary">
      <div class="emblem" aria-hidden="true">
        <MonitorCheck :size="25" :stroke-width="1.65" />
      </div>
      <div class="copy">
        <div class="heading">
          <h2 class="h2" id="original-title">原始桌面</h2>
          <span class="stamp" :class="{ caution: partial || backupError }">
            <ShieldCheck :size="13" />
            {{ label }}
          </span>
        </div>
        <p v-if="saved" class="hush" data-backup-details>
          {{ native ? '首次备份' : '演示数据' }} {{ localTime(saved.firstAt) }}
          <span>·</span>
          {{ saved.icons === null ? '图标待授权' : saved.icons + ' 个图标' }}
          <span>·</span>
          {{ saved.windows === null ? '窗口待授权' : saved.windows + ' 个窗口' }}
        </p>
        <p v-else class="hush">{{ backupError ? '备份暂不可用' : '正在读取原始位置…' }}</p>
      </div>
      <button
        class="btn primary recover"
        :disabled="busy"
        data-restore-original
        @click="attempt(restoreOriginal)"
      >
        <History :size="16" :class="{ spin: restoring }" />
        {{ restoring ? '正在还原…' : '一键恢复原始桌面' }}
      </button>
    </div>
    <div class="scope">
      <ScanLine :size="15" />
      <div>
        <p v-if="!native">仅模拟图标和窗口的还原，不会改动真实桌面。</p>
        <p v-else-if="outstanding && saved">
          仅还原 DeskScene 调整过的 {{ saved.pendingIcons }} 个图标、{{ saved.pendingWindows }} 个窗口{{
            activeLive ? '，同时收起桌面层' : ''
          }}。
        </p>
        <p v-else>
          {{ activeLive ? '当前只需收起桌面层。' : '目前没有需要还原的系统位置。' }} 只还原 DeskScene
          动过的图标和窗口。
        </p>
        <p class="hush">场景和文件都会保留。新图标和新窗口在首次移动前自动补记位置。</p>
      </div>
    </div>
    <div v-if="backupError || partial" class="warning">
      <CircleAlert :size="16" />
      <p>{{ backupError || '部分位置暂时无法读取。可先在「窗口与图标」中授权，再补齐备份。' }}</p>
      <button class="btn compact" :disabled="busy" @click="prepareBackup">
        <RefreshCw :size="13" />
        重试
      </button>
    </div>
    <div
      v-if="last && last.remaining === outstanding"
      class="result"
      role="status"
      :class="{ unresolved: last.remaining && outstanding }"
    >
      <span>{{ localTime(last.at) }}</span>
      <span>
        {{ resultText(last) }}{{ last.remaining && outstanding ? '。' + issueText(last.issues) : '' }}
      </span>
    </div>
    <label class="line-field exit-rule">
      <span>
        退出时自动还原
        <span class="hush">正常退出 DeskScene 时恢复原始位置。关闭工作台后留在后台时不触发。</span>
      </span>
      <input
        type="checkbox"
        class="toggle"
        aria-label="退出时自动还原"
        :checked="saved?.auto ?? false"
        :disabled="!saved || busy"
        @change="toggle"
      />
    </label>
  </div>
</template>
<style scoped>
.originals {
  position: relative;
  border-color: color-mix(in srgb, var(--accent) 16%, var(--line));
  background: linear-gradient(
    118deg,
    color-mix(in srgb, var(--accent-pale) 42%, var(--float)),
    var(--float) 62%
  );
  container-type: inline-size;
}
.summary,
.heading,
.stamp,
.scope,
.warning,
.result {
  display: flex;
  align-items: center;
}
.summary {
  gap: 13px;
}
.emblem {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--float), var(--accent-pale));
  color: var(--accent);
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--accent) 15%, transparent),
    0 3px 10px #183c3510;
}
.heading {
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 3px;
}
.copy {
  flex: 1;
}
.copy p span {
  margin: 0 6px;
}
.stamp {
  color: var(--accent);
  font-size: 11px;
  font-weight: 550;
  border-radius: 20px;
  padding: 2px 8px 2px 6px;
  gap: 4px;
  background: var(--accent-pale);
}
.scope,
.warning {
  gap: 9px;
  align-items: flex-start;
  font-size: 13px;
  margin-top: 17px;
  line-height: 1.6;
}
.scope svg,
.warning svg {
  margin-top: 3px;
  flex: none;
  color: var(--accent);
}
.scope .hush {
  margin-top: 2px;
}
.exit-rule {
  border-top: 1px solid var(--line);
  padding: 14px 0 0;
  margin-top: 16px;
  gap: 24px;
}
.exit-rule .hush {
  display: block;
  margin-top: 3px;
}
.result {
  align-items: baseline;
  gap: 10px;
  margin-top: 11px;
  font-size: 12px;
  color: var(--accent);
}
.result span:first-child {
  white-space: nowrap;
}
.warning,
.stamp.caution,
.unresolved {
  color: var(--alert);
}
.warning svg {
  color: var(--alert);
}
.warning p {
  flex: 1;
}
@container (max-width:525px) {
  .summary {
    flex-wrap: wrap;
    gap: 10px;
  }
  .summary .copy {
    min-width: calc(100% - 58px);
  }
  .recover {
    width: 100%;
  }
  .result {
    flex-wrap: wrap;
    gap: 4px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .spin {
    animation: turn 0.9s infinite linear;
  }
}
@keyframes turn {
  to {
    transform: rotate(-360deg);
  }
}
</style>
