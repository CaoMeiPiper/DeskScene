import { computed, ref, shallowRef, watch } from 'vue'
import { api, native, on, type Edit, type Drop } from './bridge'
import { arrange, freeBox, planWindows, iconGrid, changedIcons, type Arrangement } from './geometry'
import { defaults, makeScene } from './themes'
import { displayTicker } from './ticker'
import {
  clone,
  ensureLayout,
  assignPendingDisplays,
  uid,
  virtualDisplay,
  panel,
  type Panel,
  type Scene,
  type State,
  type Display,
  type Kind,
  type Plugin,
  type Live,
  type IconPoint,
  type IconRule,
  type Placement,
  type Box,
} from './model'
import { applyLink, type LinkChange } from './references'
import { hydrate } from './transfer'
import {
  DesktopRecovery,
  resultText,
  issueText,
  sameWindow,
  samePosition,
  type BackupSummary,
} from './recovery'
import { cleanPerch, isBreed, remapPets } from './pets/companions'

export const workspace = ref<State>(defaults())
export const monitors = ref<Display[]>([virtualDisplay])
export const screenId = ref('main')
export const screen = computed(
  () => monitors.value.find((m) => m.id === screenId.value) || monitors.value[0] || virtualDisplay,
)
export const scene = computed(
  () => workspace.value.scenes.find((s) => s.id === workspace.value.active) || workspace.value.scenes[0],
)
export const current = computed(() => scene.value.layouts[screenId.value])
export const panels = computed(() => current.value?.panels ?? [])
export const selectedId = ref('')
export const selected = computed(() => panels.value.find((p) => p.id === selectedId.value))
export const page = ref<'design' | 'themes' | 'library' | 'system' | 'preferences' | 'pets'>('design')
export const sheet = ref<
  '' | 'add' | 'arrange' | 'share' | 'scenes' | 'inspect' | 'import' | 'more' | 'attach' | 'tidy' | 'screens'
>('')
export const focus = ref(false)
export const previewOuting = ref(false)
export const activeLive = ref('')
export const prefs = computed(() => workspace.value.prefs)
export const hotkeyIssues = ref<string[]>([])
export const enabled = computed(() => activeLive.value === scene.value.id)
export const loaded = ref(false)
export const loadError = ref('')
export const notice = ref<{ msg: string; error: boolean } | null>(null)
export const saveStatus = ref<'saved' | 'dirty' | 'failed'>('saved')
export const updating = ref(false)
export const reloadKey = ref(0)
export const tempMenu = ref<{ id: string; x: number; y: number } | null>(null)
export const promptState = shallowRef<{
  title: string
  description: string
  value?: string
  accept: string
  danger?: boolean
  complete: (v: string | null) => void
} | null>(null)
let noticeTimer = 0
export function toast(msg: string, error = false) {
  notice.value = { msg, error }
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(
    () => {
      notice.value = null
    },
    error ? 6700 : 3200,
  )
}
export function problem(e: unknown) {
  toast(e instanceof Error ? e.message : String(e), true)
}
export async function attempt<T>(f: () => Promise<T>) {
  try {
    return await f()
  } catch (e) {
    problem(e)
  }
}
export async function question(
  title: string,
  description: string,
  accept: string,
  value?: string,
  danger = false,
) {
  if (promptState.value) return null
  return new Promise<string | null>((resolve) => {
    promptState.value = {
      title,
      description,
      accept,
      value,
      danger,
      complete: (v) => {
        promptState.value = null
        resolve(v)
      },
    }
  })
}
export function dismiss() {
  sheet.value = ''
  tempMenu.value = null
}
export function goto(view: typeof page.value) {
  dismiss()
  focus.value = false
  page.value = view
}
export function select(id: string, edit = false) {
  selectedId.value = id
  tempMenu.value = null
  if (edit) sheet.value = 'inspect'
}
export function monitor(id: string) {
  screenId.value = id
  select('')
  dismiss()
}
export function chooseScene(id: string, design = true) {
  if (!workspace.value.scenes.some((s) => s.id === id)) return
  workspace.value.active = id
  select('')
  dismiss()
  if (design) goto('design')
}
const past = ref<Scene[]>([]),
  future = ref<Scene[]>([])
export const canUndo = computed(() => past.value.length > 0)
export const canRedo = computed(() => future.value.length > 0)
export function checkpoint() {
  const s = clone(scene.value)
  if (JSON.stringify(s) !== JSON.stringify(past.value[past.value.length - 1])) {
    past.value.push(s)
    if (past.value.length > 40) past.value.shift()
  }
  future.value = []
}
export function undo(redo = false) {
  const src = redo ? future : past,
    dest = redo ? past : future
  const target = src.value.pop()
  if (!target || target.id !== scene.value.id) return
  dest.value.push(clone(scene.value))
  workspace.value.scenes.splice(
    workspace.value.scenes.findIndex((s) => s.id === scene.value.id),
    1,
    target,
  )
  if (!selected.value) select('')
}
export function patch(p: Panel, props: Partial<Panel>, remember = true) {
  if (remember) checkpoint()
  Object.assign(p, props)
}
export function add(kind: Kind, extra: Partial<Panel> = {}, plugin?: Plugin) {
  if (panels.value.length >= 48) {
    toast('每个显示器最多支持 48 个组件', true)
    return
  }
  checkpoint()
  const data = ensureLayout(scene.value, screenId.value)
  data.off = false
  const b = freeBox(panels.value, kind === 'files' || kind === 'activity')
  const p = panel(kind, b, plugin?.title, { ...extra, plugin: plugin ? clone(plugin) : undefined })
  data.panels.push(p)
  scene.value.hidden = false
  goto('design')
  select(p.id)
  return data.panels[data.panels.length - 1]
}
export function replicate(p: Panel) {
  const q = clone(p)
  q.id = uid()
  q.title += ' 副本'
  q.locked = false
  Object.assign(q, freeBox(panels.value, p.kind === 'files'))
  add(p.kind, q, p.plugin)
}
export function toFront(p: Panel) {
  const index = panels.value.indexOf(p)
  if (index < 0 || index === panels.value.length - 1) return
  checkpoint()
  panels.value.push(...panels.value.splice(index, 1))
}
export async function remove(p: Panel) {
  if (
    (p.pins.length || p.text || p.tasks.length) &&
    !(await question(
      '移除「' + p.title + '」？',
      '将移除此组件的内容和快捷引用，磁盘上的原文件会保留。',
      '移除',
      undefined,
      true,
    ))
  )
    return
  checkpoint()
  panels.value.splice(panels.value.indexOf(p), 1)
  select('')
  dismiss()
}
export function pack(mode: Arrangement) {
  if (!panels.value.length) {
    toast('先添加一些分区或组件')
    return
  }
  checkpoint()
  arrange(panels.value, mode, screen.value)
  select('')
  dismiss()
}
export function installScene(newScene: Scene) {
  workspace.value.scenes.push(newScene)
  chooseScene(newScene.id)
  toast('已添加「' + newScene.name + '」')
}
export function addScene(template: string, name?: string) {
  const s = makeScene(template, name, screenId.value)
  if (screenId.value !== 'main') s.layouts.main = { panels: [], off: true }
  installScene(s)
  if (['prism', 'arcade', 'observatory', 'friends', 'terraces'].includes(template)) {
    const shortcuts = s.layouts[screenId.value].panels.find((p) => p.kind === 'files' && p.source === 'pins')
    if (shortcuts)
      void attempt(async () => {
        const apps = await api.storage<string[]>('apps')
        const fresh = workspace.value.scenes.find((v) => v.id === s.id)
        const view =
          fresh &&
          Object.values(fresh.layouts)
            .flatMap((l) => l.panels)
            .find((v) => v.id === shortcuts.id)
        if (view && view.source === 'pins' && !view.pins.length) view.pins = apps
      })
  }
}
function refreshIds(l: Scene['layouts'][string]) {
  const old = l.panels.map((p) => p.id)
  l.panels.forEach((p) => (p.id = uid()))
  if (l.pets)
    l.pets = remapPets(
      l.pets,
      old,
      l.panels.map((p) => p.id),
    )
}
export function cloneScene() {
  const copy = clone(scene.value)
  copy.name = copy.name.slice(0, 27) + ' 副本'
  copy.id = uid()
  Object.values(copy.layouts).forEach(refreshIds)
  installScene(copy)
}
export async function renameScene() {
  const s = scene.value
  const name = await question('重命名场景', '为这套桌面布局取一个名字。', '保存', s.name)
  if (name?.trim()) {
    checkpoint()
    s.name = name.trim().slice(0, 32)
  }
}
export async function deleteScene() {
  if (workspace.value.scenes.length < 2) {
    toast('请至少保留一个场景')
    return
  }
  const s = scene.value
  if (
    !(await question(
      '移除「' + s.name + '」？',
      '场景中的布局和组件数据将被移除，原始文件不受影响。',
      '移除',
      undefined,
      true,
    ))
  )
    return
  if (activeLive.value === s.id) await stop()
  if (prefs.value.launchScene === s.id) prefs.value.launchScene = ''
  workspace.value.scenes = workspace.value.scenes.filter((it) => it.id !== s.id)
  chooseScene(workspace.value.scenes[0].id)
}
export function copyScreen(from: string) {
  const s = scene.value
  if (!s.layouts[from]) return
  checkpoint()
  const data = clone(s.layouts[from])
  data.off = false
  refreshIds(data)
  s.layouts[screenId.value] = data
}
export async function assignFolder(p: Panel) {
  const pick = await api.pick<{ name: string; id: string }>('folder')
  if (!pick) return
  patch(p, { source: pick.id, title: pick.name || p.title, sort: p.sort === 'manual' ? 'name' : p.sort })
}
export function attach(p: Panel, ids: string[]) {
  const all = [...new Set([...p.pins, ...ids])]
  patch(p, { source: 'pins', pins: all.slice(0, 1000) })
  if (all.length > 1000) toast('每个分区最多收纳 1000 个项目', true)
}
export async function pinFiles(p: Panel, folder = false) {
  const files = folder
    ? (await api.pick<{ name: string; id: string }>('folder'))?.id
    : await api.pick<string[]>('pins')
  if (files) attach(p, Array.isArray(files) ? files : [files])
}
export function dropInto(entries: Drop[], target?: Panel) {
  if (!entries.length) return
  const first = entries[0]
  if (target?.kind === 'files' && target.source === 'pins') {
    attach(
      target,
      entries.map((e) => e.id),
    )
    return
  }
  if (entries.length === 1 && first.folder) {
    if (target?.source === 'none') patch(target, { source: first.id, title: first.name })
    else add('files', { source: first.id, title: first.name })
  } else add('files', { pins: entries.map((e) => e.id), title: '临时收纳' })
}

let timer = 0,
  liveTimer = 0,
  saveQueue = Promise.resolve(),
  last = '',
  revision = 0
export function flush() {
  if (!loaded.value) return Promise.resolve()
  clearTimeout(timer)
  const data = JSON.stringify(workspace.value)
  if (data === last && saveStatus.value === 'saved') return saveQueue
  const n = ++revision
  saveQueue = saveQueue
    .catch(() => {})
    .then(async () => {
      await api.storage('save', data)
      last = data
      if (n === revision && JSON.stringify(workspace.value) === data) saveStatus.value = 'saved'
    })
    .catch((e) => {
      saveStatus.value = 'failed'
      problem(e)
      throw e
    })
  return saveQueue
}
let publishQueue = Promise.resolve()
function publish(id: string) {
  publishQueue = publishQueue
    .catch(() => {})
    .then(async () => {
      const s = workspace.value.scenes.find((x) => x.id === id)
      const data: Live[] = s
        ? monitors.value
            .filter((m) => s.layouts[m.id] && !s.layouts[m.id].off)
            .map((m) => ({
              scene: clone({
                ...s,
                layouts: { [m.id]: s.layouts[m.id] },
                windows: [],
                points: [],
                customIcons: [],
              }),
              screen: m.id,
              monitor: clone(m),
              prefs: clone(prefs.value),
            }))
        : []
      if (s && !data.length) {
        if (activeLive.value === id) {
          await api.sync([])
          activeLive.value = ''
          toast('所有屏幕均已停用，已收起桌面。')
          return
        }
        throw Error('当前显示器没有启用的布局。请先添加分区或开启此屏幕。')
      }
      await api.sync(data)
      activeLive.value = s?.id || ''
    })
  return publishQueue
}
export async function stop() {
  clearTimeout(liveTimer)
  await publish('')
  toast('已收起桌面，原有文件保持原位')
}
export async function refreshMonitors() {
  const values = await api.screens()
  if (!values.length || JSON.stringify(values) === JSON.stringify(monitors.value)) return
  monitors.value = values
  if (loaded.value) assignPendingDisplays(workspace.value, values)
  if (!values.some((m) => m.id === screenId.value)) monitor('main')
  if (activeLive.value) {
    const s = workspace.value.scenes.find((s) => s.id === activeLive.value)
    if (s && !values.some((m) => s.layouts[m.id] && !s.layouts[m.id].off)) {
      await stop()
      return
    }
    if (!restoring.value && !quitting.value) await publish(activeLive.value)
  }
}
export const originalDesktop = shallowRef<BackupSummary>()
export const backupError = ref('')
export const backupBusy = ref(false)
export const restoring = ref(false)
export const quitting = ref(false)
export const outstanding = computed(
  () => (originalDesktop.value?.pendingIcons || 0) + (originalDesktop.value?.pendingWindows || 0),
)

const recovery = new DesktopRecovery(
  {
    read: () => api.storage<[number, string] | null>('original'),
    save: (text, rev) => api.storage<number>('save-original', text, rev),
    icons: () => api.icons(true),
    windows: () => api.windows(false),
    displays: () => api.screens(),
    place: (rows) => api.place(rows),
    move: (rows) => api.move(rows),
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
  (state) => {
    originalDesktop.value = state
    backupError.value = ''
  },
)
export async function prepareBackup() {
  if (backupBusy.value) return
  backupBusy.value = true
  try {
    await recovery.initialize()
    backupError.value = ''
  } catch (e) {
    backupError.value = e instanceof Error ? e.message : '无法写入本地备份，已暂停系统排列。'
  } finally {
    backupBusy.value = false
  }
}
export async function setRestoreOnExit(checked: boolean) {
  if (backupBusy.value || quitting.value || restoring.value) return
  backupBusy.value = true
  try {
    await recovery.setAuto(checked)
    toast(checked ? '已开启退出时自动还原' : '已关闭退出时自动还原')
  } finally {
    backupBusy.value = false
  }
}

// One queue covers manual placements, scene hotkeys, last-action undo, restoration and quit.
// An exit arriving between the window and icon steps of a scene runs after both.
let desktopQueue = Promise.resolve()
function enqueue<T>(action: () => Promise<T>): Promise<T> {
  const result = desktopQueue.then(action)
  desktopQueue = result.then(
    () => {},
    () => {},
  )
  return result
}
function arrangeDesktop<T>(action: () => Promise<T>): Promise<T> {
  if (restoring.value || quitting.value) return Promise.reject(Error('请等待桌面还原或退出完成。'))
  return enqueue(action)
}
export function applyWindows(saved: Placement[], fallback = true) {
  return arrangeDesktop(() => applyWindowsNow(saved, fallback))
}
export function restoreWindows() {
  return arrangeDesktop(restoreWindowsNow)
}
export function applyIcons(points: IconPoint[], before?: IconPoint[]) {
  return arrangeDesktop(() => applyIconsNow(points, before))
}
export function restoreIcons() {
  return arrangeDesktop(restoreIconsNow)
}
export function applyDesktop(automatic = false) {
  return arrangeDesktop(() => applyDesktopNow(automatic))
}

async function resetOriginal(auto: boolean) {
  if (activeLive.value) await stop()
  if (!auto) {
    focus.value = false
    dismiss()
  }
  const result = await recovery.restore(auto)
  if (result && !auto) {
    toast(resultText(result) + (result.remaining ? '。' + issueText(result.issues) : ''), !!result.remaining)
  }
  return result
}
export async function restoreOriginal() {
  if (restoring.value || quitting.value || !loaded.value) return
  if (promptState.value) throw Error('请先处理当前确认窗口。')
  restoring.value = true
  try {
    return await enqueue(() => resetOriginal(false))
  } finally {
    restoring.value = false
  }
}
let pendingExit: Promise<void> | undefined
export function quit() {
  if (pendingExit) return pendingExit
  quitting.value = true
  pendingExit = enqueue(async () => {
    try {
      await flush()
    } catch {
      await api.app('show')
      if (
        !(await question(
          '保存失败，仍要退出？',
          '最近的修改尚未写入。可取消后检查磁盘空间再保存。',
          '放弃修改并退出',
          undefined,
          true,
        ))
      )
        return
    }
    await recovery.idle()
    if (originalDesktop.value?.auto) {
      try {
        await resetOriginal(true)
      } catch {
        await api.app('show')
        if (
          !(await question(
            '未能完成自动还原',
            '原始备份仍保留在本机。取消退出可检查权限或重试。',
            '仍然退出',
            undefined,
            true,
          ))
        )
          return
      }
    }
    await api.app('exit')
  }).finally(() => {
    pendingExit = undefined
    quitting.value = false
  })
  return pendingExit
}

async function applyWindowsNow(saved: Placement[], fallback = true) {
  if (!saved.length) return
  const wins = await api.windows(false)
  const { moves, missing } = planWindows(wins, saved, monitors.value, fallback)
  if (!moves.length) throw Error('没有匹配到可操作的窗口，请先打开计划中的应用。')
  const changes = moves.filter((m) => !wins.some((w) => sameWindow(m, w) && samePosition(m, w)))
  const skipped = missing.length ? '，未找到 ' + missing.join('、') : ''
  if (!changes.length) {
    toast('当前窗口位置无需更改' + skipped, !!missing.length)
    return 0
  }
  const previous = workspace.value.windowUndo
  workspace.value.windowUndo = wins
    .filter((w) => changes.some((m) => sameWindow(m, w)))
    .map((w) => ({ ...w, title: '' }))
  let n = 0
  try {
    await flush()
    n = await recovery.move(wins, changes)
  } finally {
    if (!n) {
      workspace.value.windowUndo = previous
      await flush()
    }
  }
  toast(
    '已提交 ' + n + ' / ' + changes.length + ' 个窗口的位置' + skipped,
    n !== changes.length || !!missing.length,
  )
  return n
}
async function restoreWindowsNow() {
  if (!workspace.value.windowUndo?.length) return
  const current = await api.windows(false)
  const matching = workspace.value.windowUndo.filter((t) => current.some((w) => sameWindow(t, w)))
  if (!matching.length) throw Error('上次排列的窗口已关闭或不可用。')
  const changes = matching.flatMap((w) => {
    const live = current.find((c) => sameWindow(w, c))!
    return samePosition(w, live) ? [] : [{ ...w, instance: live.instance }]
  })
  const n = changes.length ? await recovery.move(current, changes) : 0
  const total = n + matching.length - changes.length
  const count = workspace.value.windowUndo.length
  toast(
    total === count && !changes.length
      ? '窗口已在原位'
      : '已在原位或已提交还原 ' + total + ' / ' + count + ' 个窗口',
    total !== count,
  )
}
export function iconPlan(rule: IconRule, list: IconPoint[], display: Display, step = 100) {
  if (rule === 'off') return []
  if (rule === 'saved' || rule === 'custom') {
    const present = new Set(list.map((p) => p.id))
    const points = rule === 'saved' ? scene.value.points : scene.value.customIcons || []
    return points.filter((pt) => present.has(pt.id))
  }
  const points = iconGrid(list.length, display, rule, step)
  return points.map((v, i) => ({ id: list[i].id, ...v }))
}
async function applyIconsNow(points: IconPoint[], before?: IconPoint[]) {
  if (!points.length) throw Error('没有可排列的图标')
  const original = before || (await api.icons())
  if (!original.length) throw Error('未读取到图标位置，已取消操作')
  const changes = changedIcons(points, original)
  if (!changes.next.length) {
    toast('当前图标位置无需更改')
    return
  }
  const previous = workspace.value.iconUndo
  workspace.value.iconUndo = { time: Date.now(), points: changes.before }
  let n = 0
  try {
    await flush()
    n = await recovery.place(original, changes.next)
  } finally {
    // If the OS blocks positioning, keep the previous useful restore point.
    if (!n) {
      workspace.value.iconUndo = previous
      await flush()
    }
  }
  toast(
    '已提交 ' +
      n +
      ' / ' +
      changes.next.length +
      ' 个图标的位置' +
      (n === changes.next.length ? '' : '，请检查自动排列和堆叠设置'),
    n !== changes.next.length,
  )
}
async function restoreIconsNow() {
  const list = workspace.value.iconUndo?.points
  if (!list?.length) return
  const current = await api.icons()
  const present = new Set(current.map((pt) => pt.id))
  const missing = list.filter((pt) => !present.has(pt.id)).length
  const { next } = changedIcons(list, current)
  const n = next.length ? await recovery.place(current, next) : 0
  const total = list.length - missing - next.length + n
  toast(
    '已还原 ' + total + ' / ' + list.length + ' 个图标' + (missing ? '，部分图标已不存在' : ''),
    total !== list.length,
  )
}
async function applyDesktopNow(automatic = false) {
  if (!native) {
    focus.value = true
    gotoPreview()
    toast('当前为浏览器预览，实际桌面请使用安装包')
    return
  }
  if (updating.value) return
  updating.value = true
  try {
    const s = scene.value
    await flush()
    await publish(s.id)
    if (activeLive.value !== s.id) return
    toast('「' + s.name + '」已应用。可从托盘或菜单栏打开工作台。')
    if (!automatic) {
      if (s.windows.length) await attempt(() => applyWindowsNow(s.windows))
      if (s.icons !== 'off')
        await attempt(async () => {
          const before = await api.icons()
          const display = monitors.value.find((m) => m.id === (s.iconScreen || 'main'))
          if (!display) throw Error('图标目标显示器未连接，已跳过。')
          await applyIconsNow(iconPlan(s.icons, before, display, s.iconStep), before)
        })
      if (prefs.value.hideEditor && !notice.value?.error) await api.app('hide')
    }
  } finally {
    updating.value = false
  }
}
export function previewTrip() {
  previewOuting.value = true
  gotoPreview()
}
export function gotoPreview() {
  page.value = 'design'
  dismiss()
  select('')
  focus.value = true
}
export function patchFromDesk(e: Edit) {
  const s = workspace.value.scenes.find((s) => s.id === e.scene)
  if (!s || e.scene !== activeLive.value) return
  const l = s.layouts[e.screen],
    a = e.action
  if (!l) return
  if (a.type === 'edit') {
    chooseScene(s.id)
    monitor(e.screen)
    if (a.panel) select(a.panel, true)
    return
  }
  if (a.type === 'toggle') {
    s.hidden = !s.hidden
    return
  }
  if (a.type === 'stop') {
    void attempt(stop)
    return
  }
  if (a.type === 'notify') {
    toast(String(a.patch?.message || ''))
    return
  }
  if (
    a.type === 'perch' &&
    a.patch &&
    l.pets?.enabled &&
    !l.pets.fixed &&
    isBreed(a.patch.id) &&
    l.pets.members.includes(a.patch.id)
  ) {
    const home = cleanPerch(
      a.patch.home,
      l.panels.map((p) => p.id),
    )
    if (home) {
      if (s.id === scene.value.id) checkpoint()
      l.pets.homes[a.patch.id] = home
    }
    return
  }
  if (a.type === 'relink' && a.patch) {
    if (s.id === scene.value.id) checkpoint()
    applyLink(l.panels, a.patch as LinkChange)
    return
  }
  if (a.type === 'patch' && a.patch) {
    const item = l.panels.find((q) => q.id === a.panel)
    if (item) {
      if (s.id === scene.value.id) checkpoint()
      const data = a.patch
      for (const k of [
        'x',
        'y',
        'w',
        'h',
        'locked',
        'collapsed',
        'tasks',
        'text',
        'pins',
        'end',
        'seconds',
        'source',
        'title',
        'activity',
        'activityEnd',
      ]) {
        if (Object.hasOwn(data, k)) Object.assign(item, { [k]: data[k] })
      }
    }
  }
}
async function controls(message: string) {
  if (message === 'save') {
    await flush()
    return
  }
  if (message === 'exit') return quit()
  if (quitting.value || restoring.value) return
  // A tray-only session has no polling loop. Resolve display changes before
  // acting on a tray command or global hotkey while the editor is hidden.
  if (native && !activeLive.value && document.hidden) await refreshMonitors()
  if (message === 'original') {
    try {
      const result = await restoreOriginal()
      if (result?.remaining) {
        await api.app('show')
        goto('preferences')
      }
    } catch (e) {
      await api.app('show')
      if (!promptState.value) goto('preferences')
      throw e
    }
    return
  }
  if (message === 'toggle') {
    if (activeLive.value) await stop()
    else await applyDesktop(true)
    return
  }
  const list = workspace.value.scenes
  const index =
    message === 'next'
      ? (list.findIndex((s) => s.id === (activeLive.value || scene.value.id)) + 1) % list.length
      : Number(message.split('-')[1]) - 1
  if (list[index]) {
    chooseScene(list[index].id)
    await applyDesktop()
  }
}
let keyQueue = Promise.resolve()
async function setupKeys() {
  if (!loaded.value) return
  keyQueue = keyQueue
    .catch(() => {})
    .then(async () => {
      hotkeyIssues.value = await api.configure(
        prefs.value.keep,
        prefs.value.hotkeys,
        workspace.value.scenes.length,
        prefs.value.shortcutStyle === 'function',
      )
    })
  return keyQueue
}
export async function restoreVersion(id: number) {
  const data = await api.storage<string | null>('revision', '', id)
  if (!data) throw Error('这个版本已过期，请刷新历史记录。')
  const restored = hydrate(JSON.parse(data))
  if (
    !(await question(
      '恢复这个版本？',
      '现有布局会进入历史版本。不会修改磁盘文件或移动其他应用的窗口。',
      '恢复',
    ))
  )
    return
  if (activeLive.value) await stop()
  assignPendingDisplays(restored, monitors.value)
  workspace.value = restored
  past.value = []
  future.value = []
  goto('design')
  monitor('main')
  loaded.value = true
  loadError.value = ''
  await flush()
  await connect()
  toast('已恢复布局')
}
let connected = false
async function connect() {
  if (!connected) {
    await on<string>('desk-control', (msg) => void attempt(() => controls(msg)))
    await on<Edit>('desk-edit', patchFromDesk)
    if (native) {
      const displays = displayTicker(() => void attempt(refreshMonitors))
      watch(activeLive, (id) => displays.setLive(!!id), { immediate: true })
    }
    connected = true
  }
  await attempt(setupKeys)
}
export async function launchWorkspace() {
  if (!prefs.value.restore) return
  if (prefs.value.launchScene) chooseScene(prefs.value.launchScene, false)
  await applyDesktop(true)
}
export async function boot() {
  loadError.value = ''
  try {
    await refreshMonitors()
    const text = await api.storage<string | null>('read')
    if (text) {
      workspace.value = hydrate(JSON.parse(text))
      last = text
    } else {
      const items = await api.storage<string[]>('apps')
      const first = workspace.value.scenes[0].layouts.main.panels
      first[0].pins = items
      if (!native) {
        first[1].pins = ['f1', 'f2', 'f6']
        first[3].tasks = [
          { id: uid(), label: '调整桌面布局', done: true },
          { id: uid(), label: '挑选配色', done: false },
        ]
      }
    }
    assignPendingDisplays(workspace.value, monitors.value)
    void prepareBackup().then(() => {
      const last = originalDesktop.value?.last
      if (last?.auto && last.remaining && last.remaining === outstanding.value)
        toast('上次退出仍有未还原的项目，可在偏好设置中重试。', true)
    })
    loaded.value = true
    if (!text) await flush()
    await connect()
    if (native) {
      await api.finishLaunch(prefs.value.loginQuiet)
      await attempt(launchWorkspace)
    }
  } catch (e) {
    loaded.value = false
    loadError.value = String(e)
    // Keep the recovery view reachable if boot failed before the first reveal.
    if (native) await api.app('show').catch(() => {})
  }
}
watch(
  () => scene.value.id,
  () => {
    past.value = []
    future.value = []
  },
  { flush: 'sync' },
)
watch(
  [
    () => prefs.value.keep,
    () => prefs.value.hotkeys,
    () => prefs.value.shortcutStyle,
    () => workspace.value.scenes.length,
  ],
  () => {
    if (connected && loaded.value) void attempt(setupKeys)
  },
)
watch(
  workspace,
  () => {
    if (!loaded.value || loadError.value) return
    clearTimeout(timer)
    saveStatus.value = 'dirty'
    timer = window.setTimeout(() => void flush().catch(() => {}), 320)
    if (activeLive.value) {
      clearTimeout(liveTimer)
      liveTimer = window.setTimeout(() => {
        if (activeLive.value && !restoring.value && !quitting.value)
          void attempt(() => publish(activeLive.value))
      }, 185)
    }
  },
  { deep: true },
)
export function layoutToPercent(b: Box) {
  return { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' }
}
