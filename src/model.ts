export type Kind =
  | 'files'
  | 'clock'
  | 'calendar'
  | 'tasks'
  | 'note'
  | 'countdown'
  | 'stats'
  | 'pomodoro'
  | 'player'
  | 'activity'
  | 'extension'
export type Render = 'tiles' | 'list' | 'masonry' | 'shelf'
export type Sort = 'name' | 'modified' | 'size' | 'type' | 'manual'
export type Category =
  'all' | 'folder' | 'image' | 'document' | 'code' | 'archive' | 'audio' | 'video' | 'app' | 'other'
export type Finish = 'auto' | 'crystal' | 'frost' | 'matte'
export type Wallpaper =
  'forest' | 'night' | 'lake' | 'ink' | 'grid' | 'dunes' | 'aurora' | 'pixel' | 'plain' | 'orbit' | 'sakura'
export type IconStyle = 'soft' | 'outline' | 'mono' | 'pixel'
export type IconRule = 'off' | 'left' | 'right' | 'top' | 'saved' | 'custom'
export type Box = { x: number; y: number; w: number; h: number }
export type Display = {
  id: string
  name: string
  width: number
  height: number
  scale: number
  x: number
  y: number
  primary: boolean
}
export type Theme = {
  id: string
  name: string
  art: Wallpaper
  finish: Finish
  sky: string
  haze: string
  horizon: string
  peak: string
  foot: string
  panel: string
  text: string
  accent: string
  alpha: number
  radius: number
  blur: number
  shadow: number
  icons: IconStyle
  font: 'system' | 'serif' | 'mono' | 'round'
  motion: boolean
  image?: string
  iconPack?: Partial<Record<Category, string>>
}
export type Item = {
  id: string
  name: string
  kind: Category
  ext: string
  size: number
  modified: number
  missing?: boolean
}
export type FilesResult = { label: string; items: Item[]; count: number; truncated: boolean }
export type Todo = { id: string; label: string; done: boolean }
export const TOKENS = [
  'date',
  'time',
  'weekday',
  'year',
  'month',
  'day',
  'hour',
  'minute',
  'cpu',
  'memory',
  'down',
  'up',
  'remaining',
  'text',
] as const
export type Plugin = {
  id: string
  title: string
  version: 1
  author: string
  glyph: 'sparkles' | 'chart' | 'sun' | 'flower' | 'coffee' | 'box'
  headline: string
  caption: string
  footer: string
  alignment: 'left' | 'center'
  color?: string
}
export type Panel = Box & {
  id: string
  kind: Kind
  title: string
  locked: boolean
  collapsed: boolean
  tint: string
  alpha: number
  source: string
  pins: string[]
  layout: Render
  sort: Sort
  reverse: boolean
  category: Category
  also?: Category[]
  rule: string
  size: number
  text: string
  tasks: Todo[]
  target: string
  minutes: number
  end: number
  seconds: number
  timezone: string
  plugin?: Plugin
  activity: number[]
  activityEnd: string
}
export type PetKind = 'cat' | 'panda' | 'bot'
export type Perch = { x: number; y: number; tile?: string; edge?: 'top' | 'left' | 'right' | 'bottom' }
export type PetSettings = {
  enabled: boolean
  members: PetKind[]
  names: Partial<Record<PetKind, string>>
  size: number
  mode: 'calm' | 'gentle' | 'playful'
  linked: boolean
  roam: boolean
  social: boolean
  fixed: boolean
  homes: Partial<Record<PetKind, Perch>>
}
export type MonitorLayout = { panels: Panel[]; off: boolean; pets?: PetSettings }
export type WindowInfo = {
  id: string
  app: string
  title: string
  frame: Box
  key: string
  instance?: string
  maximized?: boolean
}
export type Placement = {
  app: string
  key: string
  ordinal: number
  slot: Box
  monitor: string
  targetId?: string
  exact?: boolean
  maximized?: boolean
}
export type IconPoint = { id: string; x: number; y: number }
export type Scene = {
  id: string
  name: string
  theme: Theme
  layouts: Record<string, MonitorLayout>
  wallpaper: boolean
  windows: Placement[]
  icons: IconRule
  points: IconPoint[]
  customIcons?: IconPoint[]
  hidden: boolean
  iconScreen?: string
  iconStep?: number
  iconTime?: number
}
export type Prefs = {
  energySaver: boolean
  snap: boolean
  grid: number
  openSingle: boolean
  keep: boolean
  restore: boolean
  loginQuiet: boolean
  launchScene: string
  hotkeys: boolean
  shortcutStyle: 'classic' | 'function'
  interval: number
  hideOnDouble: boolean
  hideEditor: boolean
  appearance: 'system' | 'light' | 'dark'
}
export type Snapshot = { time: number; points: IconPoint[] }
export type State = {
  version: 1
  scenes: Scene[]
  active: string
  plugins: Plugin[]
  presets: Theme[]
  prefs: Prefs
  iconUndo?: Snapshot
  windowUndo?: WindowInfo[]
}
export type Stats = { cpu: number; memory: number; used: number; total: number; down: number; up: number }
export type Portable = {
  format: 'deskscene'
  version: 1
  name: string
  theme: Theme
  layouts: { panels: Partial<Panel>[]; pets?: PetSettings }[]
  wallpaper: boolean
}
export type Live = { scene: Scene; screen: string; monitor: Display; prefs: Prefs }
export const groupNames: Record<Category, string> = {
  all: '全部类型',
  folder: '文件夹',
  image: '图片',
  document: '文档',
  code: '代码',
  archive: '压缩包',
  audio: '音乐',
  video: '视频',
  app: '应用',
  other: '其他',
}
export const kindNames: Record<Kind, string> = {
  files: '文件分区',
  clock: '时钟',
  calendar: '日历',
  tasks: '待办清单',
  note: '便签',
  countdown: '倒计时',
  stats: '系统监测',
  pomodoro: '番茄钟',
  player: '音乐控制',
  activity: '贡献日历',
  extension: '自定义组件',
}
export const rootNames: Record<string, string> = {
  desktop: '系统桌面',
  downloads: '下载目录',
  documents: '文稿目录',
  pins: '快捷收纳',
  none: '选择文件夹',
}
export const uid = () =>
  globalThis.crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)
export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
export const restrict = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min))
export const today = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
export const moreDays = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return today(d)
}
export const leftDays = (d: string, now = new Date()) =>
  Math.round((Date.parse(d) - Date.parse(today(now))) / 86400000)
export function panel(
  kind: Kind,
  box: Box,
  title: string = kindNames[kind],
  extra: Partial<Panel> = {},
): Panel {
  return {
    id: uid(),
    kind,
    title,
    locked: false,
    collapsed: false,
    tint: '',
    alpha: -1,
    source: 'pins',
    pins: [],
    layout: 'tiles',
    sort: 'name',
    reverse: false,
    category: 'all',
    rule: '',
    size: 44,
    text: '',
    tasks: [],
    target: moreDays(30),
    minutes: 25,
    end: 0,
    seconds: 1500,
    timezone: '',
    activity: [],
    activityEnd: '',
    ...box,
    ...extra,
  }
}
export function ensureLayout(scene: Scene, screen: string): MonitorLayout {
  return scene.layouts[screen] ?? (scene.layouts[screen] = { panels: [], off: false })
}
export function assignPendingDisplays(state: State, displays: Display[]) {
  for (const s of state.scenes) {
    const pending = Object.keys(s.layouts).filter((k) => /^extra-\d+$/.test(k))
    for (const display of displays) {
      if (s.layouts[display.id]) continue
      const next = pending.shift()
      if (!next) break
      s.layouts[display.id] = s.layouts[next]
      delete s.layouts[next]
    }
  }
}
export function formatBytes(n: number, per = false) {
  const i = n >= 1 ? Math.min(4, Math.floor(Math.log(n) / Math.log(1024))) : 0
  return (n / 1024 ** i).toFixed(i === 0 ? 0 : 1) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][i] + (per ? '/s' : '')
}
export const localTime = (n: number) =>
  new Date(n).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export function sortedEntries(
  items: Item[],
  filter: Pick<Panel, 'category' | 'also' | 'sort' | 'reverse' | 'rule'>,
  search = '',
) {
  const terms = filter.rule
    .toLowerCase()
    .split(/[,，、\s]+/)
    .filter(Boolean)
  const f = search.trim().toLowerCase()
  return items
    .filter(
      (a) =>
        (filter.category === 'all' || filter.category === a.kind || filter.also?.includes(a.kind)) &&
        a.name.toLowerCase().includes(f) &&
        (!terms.length ||
          terms.some((t) =>
            t.startsWith('.') ? a.ext.toLowerCase() === t.slice(1) : a.name.toLowerCase().includes(t),
          )),
    )
    .sort((a, b) => {
      if (filter.sort === 'manual') return 0
      const n =
        (filter.sort === 'size'
          ? b.size - a.size
          : filter.sort === 'modified'
            ? b.modified - a.modified
            : filter.sort === 'type'
              ? a.kind.localeCompare(b.kind)
              : 0) || a.name.localeCompare(b.name, 'zh', { numeric: true, sensitivity: 'base' })
      return filter.reverse ? -n : n
    })
}
export const defaultPrefs = (): Prefs => ({
  energySaver: true,
  snap: true,
  grid: 16,
  openSingle: false,
  keep: true,
  restore: false,
  loginQuiet: true,
  launchScene: '',
  hotkeys: true,
  shortcutStyle: 'classic',
  interval: 12,
  hideOnDouble: true,
  hideEditor: false,
  appearance: 'system',
})
export const virtualDisplay: Display = {
  id: 'main',
  name: '主显示器',
  x: 0,
  y: 0,
  width: 1440,
  height: 900,
  scale: 1,
  primary: true,
}
