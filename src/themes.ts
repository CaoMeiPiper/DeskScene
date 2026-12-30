import {
  type Finish,
  type Kind,
  type Panel,
  type Scene,
  type State,
  type Theme,
  type Plugin,
  type Box,
  type Wallpaper,
  uid,
  panel,
  clone,
  defaultPrefs,
} from './model'
import { petDefaults } from './pets/companions'
function style(id: string, name: string, art: Wallpaper, colors: string, extra: Partial<Theme> = {}): Theme {
  const [sky, haze, horizon, peak, foot, panel, text, accent] = colors.split(' ').map((c) => '#' + c)
  return {
    id,
    name,
    art,
    finish: 'auto',
    sky,
    haze,
    horizon,
    peak,
    foot,
    panel,
    text,
    accent,
    alpha: 64,
    radius: 25,
    blur: 26,
    shadow: 20,
    font: 'system',
    icons: 'soft',
    motion: true,
    ...extra,
  }
}
export const themes: Theme[] = [
  style('sunset', '湖畔落日', 'lake', '7785c1 ffa589 ffdf95 b76677 25223f fff7ed 36222c aa4126'),
  style('jade', '雨后青山', 'forest', '35848b b9e5ca fbf9d1 3c9286 063c3c ebfff6 103530 036551', {
    radius: 34,
    alpha: 68,
    blur: 32,
    shadow: 14,
    font: 'round',
  }),
  style('night', '星夜漫游', 'night', '080e27 3c518d f3a898 495488 08112b 101831 eef4ff a0dfff', {
    alpha: 67,
    radius: 21,
    blur: 28,
    shadow: 30,
  }),
  style('glass', '冰川玻璃', 'aurora', '2671de 52edf3 c5c8ff 684aca 092658 effaff 0b2450 1744aa', {
    alpha: 46,
    blur: 32,
    radius: 30,
    shadow: 25,
  }),
  style('paper', '素笺', 'plain', 'e3e4df f2efe3 f5f1e7 bfc2a5 667464 ffffff 343731 4b6455', {
    radius: 7,
    blur: 0,
    alpha: 97,
    shadow: 4,
    icons: 'mono',
  }),
  style('ink', '远山墨韵', 'ink', 'ede9e1 faf7ea d1d7c6 88a29c 13353a fffdf6 203434 9c372b', {
    radius: 8,
    icons: 'mono',
    font: 'serif',
    shadow: 4,
  }),
  style('neon', '电光边界', 'grid', '15102e 4f2675 f083a4 6d4bdc 0b1029 13122f e3e7ff 4bfff1', {
    radius: 5,
    alpha: 76,
    blur: 14,
    font: 'mono',
    icons: 'outline',
    shadow: 36,
  }),
  style('pixel', '像素假日', 'pixel', '72b2e3 baebee f9dfbd 507686 1e404e fff9e6 244438 c24734', {
    radius: 2,
    blur: 0,
    alpha: 95,
    shadow: 20,
    icons: 'pixel',
    font: 'mono',
  }),
  style('dune', '杏仁沙丘', 'dunes', 'ddb6af ffc57c f9edd5 ce7447 693e36 fff5e5 492b26 994c22', {
    font: 'round',
    alpha: 89,
    blur: 16,
    shadow: 14,
    radius: 36,
  }),
  style('sakura', '樱花手信', 'sakura', '969edb fec8de ffe9dd 9583ba 393465 fff4f6 563447 9b436b', {
    font: 'round',
    icons: 'soft',
    radius: 29,
    alpha: 73,
    shadow: 16,
  }),
  style('orbit', '深空轨道', 'orbit', '080e1f 1c2840 386985 5a71a8 0c1122 121e31 e3edf7 78e3bc', {
    icons: 'outline',
    radius: 14,
    alpha: 74,
    blur: 34,
    shadow: 28,
  }),
]
export const wallpaperNames: Record<Wallpaper, string> = {
  lake: '湖畔',
  forest: '雾林',
  night: '星野',
  ink: '水墨',
  grid: '光网',
  dunes: '沙丘',
  aurora: '极光',
  pixel: '像素山谷',
  plain: '素色',
  orbit: '星球',
  sakura: '花见',
}
export const finishNames: Record<Finish, string> = {
  auto: '随主题',
  frost: '雾面',
  crystal: '透晶',
  matte: '哑光',
}
export function finishFor(t: Theme) {
  if (t.finish && t.finish !== 'auto') return t.finish
  if (['pixel', 'ink', 'plain', 'dunes'].includes(t.art)) return 'matte'
  return ['aurora', 'orbit', 'grid'].includes(t.art) ? 'crystal' : 'frost'
}
export function chooseFinish(t: Theme, finish: Finish) {
  const initial = themes.find((v) => v.art === t.art) || themes[0]
  const { alpha, blur, shadow } = {
    auto: initial,
    frost: { alpha: 67, blur: 32, shadow: 18 },
    crystal: { alpha: 47, blur: 24, shadow: 26 },
    matte: { alpha: 96, blur: 0, shadow: 9 },
  }[finish]
  return { finish, alpha, blur, shadow }
}
function luminance(color: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function darkPanel(t: Theme) {
  return luminance(t.panel) < 0.28
}
export function themeCSS(t: Theme) {
  const font = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft Yahei", sans-serif',
    serif: '"Songti SC","STSong","SimSun",serif',
    mono: '"SF Mono","Consolas",monospace',
    round: 'ui-rounded,"Arial Rounded MT Bold","PingFang SC",sans-serif',
  }[t.font]
  return {
    '--sky': t.sky,
    '--haze': t.haze,
    '--horizon': t.horizon,
    '--peak': t.peak,
    '--foot': t.foot,
    '--board': t.panel,
    '--ink': t.text,
    '--tone': t.accent,
    '--tone-ink': luminance(t.accent) > 0.179 ? '#050e1a' : '#ffffff',
    '--glint': darkPanel(t) ? '0.46' : '1',
    '--shadow-hue': t.foot,
    '--opacity': t.alpha + '%',
    '--radius': t.radius + 'px',
    '--blur': t.blur + 'px',
    '--shade': String(t.shadow / 100),
    '--face': font,
    '--duration': t.motion ? '170ms' : '0ms',
    '--settle': t.motion ? '300ms' : '0ms',
  }
}
export const builtins: Plugin[] = [
  {
    id: 'world-hello',
    title: '此时此刻',
    version: 1,
    author: 'DeskScene',
    glyph: 'sun',
    headline: '{{weekday}}',
    caption: '{{date}}  ·  {{time}}',
    footer: '{{text}}',
    alignment: 'center',
  },
  {
    id: 'network-meter',
    title: '网速一览',
    version: 1,
    author: 'DeskScene',
    glyph: 'chart',
    headline: '↓ {{down}}',
    caption: '↑ {{up}}',
    footer: '本机实时流量',
    alignment: 'left',
  },
  {
    id: 'date-stamp',
    title: '月历印章',
    version: 1,
    author: 'DeskScene',
    glyph: 'flower',
    headline: '{{month}} / {{day}}',
    caption: '{{weekday}}',
    footer: '{{remaining}} 天后见',
    alignment: 'center',
  },
]
export type Template = {
  id: string
  name: string
  note: string
  theme: string
  category: '工作' | '生活' | '专注' | '空白'
  panels: () => Panel[]
}
function p(kind: Kind, title: string, x: number, y: number, w: number, h: number, extra?: Partial<Panel>) {
  const box: Box = { x: x / 100, y: y / 100, w: w / 100, h: h / 100 }
  return panel(kind, box, title, extra)
}
export const templates: Template[] = [
  {
    id: 'everyday',
    name: '日常工作',
    note: '左侧收纳文件，右侧安排日程',
    theme: 'sunset',
    category: '工作',
    panels: () => [
      p('files', '常用入口', 3.2, 5, 30, 43, { source: 'pins', size: 50 }),
      p('files', '临时收纳', 3.2, 53, 30, 32, { source: 'pins', size: 42, layout: 'list' }),
      p('clock', '本地时间', 72.8, 5, 24, 29),
      p('tasks', '今天要做', 72.8, 39, 24, 39),
    ],
  },
  {
    id: 'friends',
    name: '伙伴时光',
    note: '小栖、栗栗和点点一起陪你工作',
    category: '生活',
    theme: 'glass',
    panels: () => [
      p('tasks', '今天要做', 4, 21, 28.5, 43),
      p('clock', '本地时间', 35.75, 21, 28.5, 29),
      p('pomodoro', '专注计时', 67.5, 21, 28.5, 43),
      p('files', '常用入口', 4, 68, 28.5, 24, { layout: 'shelf', size: 37 }),
      p('calendar', '日历', 35.75, 54, 28.5, 38),
      p('player', '音乐控制', 67.5, 68, 28.5, 24),
    ],
  },
  {
    id: 'terraces',
    name: '林间踏石',
    note: '沿高低错落的卡片散步，跳到伙伴身边',
    category: '生活',
    theme: 'jade',
    panels: () => [
      p('tasks', '今天要做', 2, 38, 18, 51),
      p('note', '随手记', 21.5, 30, 18, 34),
      p('clock', '本地时间', 41, 22, 18, 42),
      p('files', '常用入口', 60.5, 30, 18, 34, { layout: 'tiles', size: 36, source: 'pins' }),
      p('pomodoro', '专注计时', 80, 38, 18, 51),
      p('player', '音乐控制', 21.5, 67, 57, 22),
    ],
  },
  {
    id: 'prism',
    name: '浮光看板',
    note: '透晶时钟、月历与专注计时分列两侧',
    theme: 'glass',
    category: '工作',
    panels: () => [
      p('clock', '本地时间', 3.5, 5, 29, 26),
      p('calendar', '日历', 3.5, 34, 29, 41),
      p('files', '常用入口', 3.5, 78, 29, 17, { layout: 'shelf', size: 34 }),
      p('tasks', '今天要做', 69, 5, 27.5, 36),
      p('pomodoro', '专注计时', 69, 44, 27.5, 32),
      p('player', '音乐控制', 69, 79, 27.5, 16),
    ],
  },
  {
    id: 'build',
    name: '开发工作室',
    note: '代码与资料在两侧，保留中间工作区',
    theme: 'night',
    category: '工作',
    panels: () => [
      p('files', '项目目录', 3, 5, 25, 45, { source: 'none', layout: 'list' }),
      p('stats', '系统监测', 3, 54, 25, 32),
      p('pomodoro', '专注计时', 72, 5, 25, 31),
      p('note', '调试笔记', 72, 40, 25, 30),
      p('files', '快捷启动', 72, 74, 25, 20, { layout: 'shelf', size: 38 }),
    ],
  },
  {
    id: 'focus',
    name: '专注时刻',
    note: '单一计时器和一张便签',
    theme: 'jade',
    category: '专注',
    panels: () => [p('pomodoro', '专注计时', 35, 18, 30, 34), p('note', '此刻要做的事', 35, 57, 30, 23)],
  },
  {
    id: 'archive',
    name: '文件中枢',
    note: '文档、图片与项目分类显示',
    theme: 'paper',
    category: '工作',
    panels: () => [
      p('files', '项目', 3, 6, 29, 72, { source: 'none', layout: 'list', category: 'folder' }),
      p('files', '文档', 35.5, 6, 29, 72, { source: 'none', category: 'document' }),
      p('files', '图片', 68, 6, 29, 72, { source: 'none', category: 'image', layout: 'masonry' }),
      p('files', '快捷工具', 3, 81, 94, 16, { layout: 'shelf', size: 32 }),
    ],
  },
  {
    id: 'reader',
    name: '书房',
    note: '书目、日历与随手摘录',
    theme: 'ink',
    category: '生活',
    panels: () => [
      p('files', '书架', 4, 6, 27, 65, { source: 'none', layout: 'list' }),
      p('player', '正在聆听', 4, 74, 27, 21),
      p('calendar', '月历', 68, 6, 28, 43),
      p('note', '摘抄', 68, 52, 28, 43),
    ],
  },
  {
    id: 'shooter',
    name: '游戏之夜',
    note: '快速启动、设备状态和音乐',
    theme: 'neon',
    category: '生活',
    panels: () => [
      p('files', '游戏库', 3, 5, 25, 66, { size: 55 }),
      p('stats', '设备状态', 72, 5, 25, 34),
      p('player', '音乐', 72, 43, 25, 22),
    ],
  },
  {
    id: 'life',
    name: '下班以后',
    note: '倒数下一次旅行',
    theme: 'sakura',
    category: '生活',
    panels: () => [
      p('countdown', '期待的日子', 4, 6, 23, 31),
      p('player', '音乐', 4, 40, 23, 20),
      p('tasks', '周末安排', 70, 12, 26, 45),
      p('files', '照片', 70, 61, 26, 31, { source: 'none', category: 'image', layout: 'masonry' }),
    ],
  },
  {
    id: 'present',
    name: '清爽演示',
    note: '不显示个人文件与待办',
    theme: 'dune',
    category: '专注',
    panels: () => [p('clock', '时钟', 38, 11, 24, 29)],
  },
  {
    id: 'arcade',
    name: '像素小屋',
    note: '快捷入口和计时器贴边排列',
    theme: 'pixel',
    category: '生活',
    panels: () => [
      p('files', '快捷入口', 4, 7, 25, 48, { size: 43 }),
      p('pomodoro', '定时休息', 4, 59, 25, 34),
      p('clock', '本地时间', 70, 7, 26, 25),
      p('note', '通关笔记', 70, 36, 26, 29),
    ],
  },
  {
    id: 'observatory',
    name: '观星台',
    note: '星球两侧显示时间、设备负载和速记',
    theme: 'orbit',
    category: '专注',
    panels: () => [
      p('clock', '本地时间', 4, 7, 26, 25),
      p('stats', '系统监测', 4, 36, 26, 30),
      p('countdown', '倒计时', 74, 7, 22, 28),
      p('note', '速记', 74, 39, 22, 34),
      p('files', '快捷启动', 29, 78, 42, 17, { layout: 'shelf', size: 35 }),
    ],
  },
  {
    id: 'blank',
    name: '空白场景',
    note: '自由搭配分区、组件和主题',
    theme: 'glass',
    category: '空白',
    panels: () => [],
  },
]
export function templatePets(id: string) {
  if (id === 'friends') return petDefaults()
  if (id === 'terraces') return { ...petDefaults(), size: 74 }
}
export function makeScene(id = 'everyday', name?: string, screen = 'main'): Scene {
  const tpl = templates.find((t) => t.id === id) || templates[0]
  const pets = templatePets(id)
  return {
    id: uid(),
    name: name || tpl.name,
    theme: clone(themes.find((t) => t.id === tpl.theme) || themes[0]),
    wallpaper: ['present', 'prism', 'arcade', 'observatory', 'friends', 'terraces'].includes(id),
    layouts: {
      [screen]: { panels: tpl.panels(), off: false, ...(pets ? { pets } : {}) },
    },
    windows: [],
    icons: 'off',
    points: [],
    hidden: false,
  }
}
export function defaults(): State {
  const scenes = ['everyday', 'build', 'focus'].map((k) => makeScene(k))
  return { version: 1, scenes, active: scenes[0].id, plugins: [], presets: [], prefs: defaultPrefs() }
}
