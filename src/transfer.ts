import {
  clone,
  kindNames,
  uid,
  panel,
  TOKENS,
  restrict,
  type Scene,
  type Theme,
  type Panel,
  type Plugin,
  type Portable,
  type Category,
  type State,
  type Prefs,
  defaultPrefs,
} from './model'
import { themes, wallpaperNames, makeScene } from './themes'
import { boundBox } from './geometry'
import { cleanPets, remapPets, slots } from './pets/companions'

const color = /^#[0-9a-f]{6}$/i
const valid = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, otherwise: string, n = 64) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, n) || otherwise
    : otherwise
function pick<const T extends string>(v: unknown, opts: readonly T[], fallback: T) {
  return opts.includes(v as T) ? (v as T) : fallback
}
const num = (v: unknown, def: number, lo = 0, hi = 1) =>
  typeof v === 'number' && Number.isFinite(v) ? restrict(v, lo, hi) : def
const hex = (v: unknown, def: string) => (typeof v === 'string' && color.test(v) ? v : def)
export function cleanTheme(input: unknown, local = false): Theme {
  if (!valid(input)) throw Error('主题数据缺失')
  const def = themes[0],
    t = clone(def)
  for (const key of ['sky', 'haze', 'horizon', 'peak', 'foot', 'panel', 'text', 'accent'] as const)
    t[key] = hex(input[key], def[key])
  t.id = local ? str(input.id, uid()) : uid()
  t.name = str(input.name, '我的主题', 32)
  t.art = pick(input.art, Object.keys(wallpaperNames) as Theme['art'][], def.art)
  t.finish = pick(input.finish, ['auto', 'crystal', 'frost', 'matte'], 'auto')
  // Earlier workspaces shared one lake illustration for three presets.
  // Only upgrade the two stock skies, preserving custom palettes and local photos.
  if (input.finish == null && t.art === 'lake' && !input.image) {
    if (input.id === 'night' && t.sky === '#0d1539') t.art = 'night'
    if (input.id === 'jade' && t.sky === '#65a6ad') t.art = 'forest'
  }
  t.font = pick(input.font, ['system', 'serif', 'round', 'mono'], 'system')
  t.icons = pick(input.icons, ['soft', 'outline', 'pixel', 'mono'], 'soft')
  t.alpha = num(input.alpha, 82, 28, 100)
  t.radius = num(input.radius, 20, 0, 54)
  t.blur = num(input.blur, 18, 0, 48)
  t.shadow = num(input.shadow, 14, 0, 60)
  t.motion = input.motion !== false
  if (local && typeof input.image === 'string' && /^[a-z0-9-]{36}$/.test(input.image)) t.image = input.image
  if (
    local &&
    typeof input.image === 'string' &&
    input.image.length < 4300000 &&
    /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(input.image)
  )
    t.image = input.image
  if (valid(input.iconPack)) {
    const pack: Theme['iconPack'] = {}
    for (const cat of [
      'folder',
      'archive',
      'app',
      'image',
      'code',
      'audio',
      'video',
      'document',
      'other',
    ] as Category[]) {
      const val = input.iconPack[cat]
      if (
        typeof val === 'string' &&
        val.length < 60000 &&
        /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(val)
      )
        pack[cat] = val
    }
    if (Object.keys(pack).length) t.iconPack = pack
  }
  return t
}
export function parsePlugin(v: unknown): Plugin {
  if (!valid(v) || v.version !== 1 || typeof v.title !== 'string' || typeof v.headline !== 'string')
    throw Error('需要版本 1 的 DeskScene 组件清单')
  const allowed = [
    'id',
    'title',
    'version',
    'author',
    'glyph',
    'headline',
    'caption',
    'footer',
    'alignment',
    'color',
  ]
  if (Object.keys(v).some((k) => !allowed.includes(k))) throw Error('组件含有未支持的字段，只允许声明式内容')
  const lines = [str(v.headline, '', 80), str(v.caption, '', 120), str(v.footer, '', 120)]
  for (const s of lines) {
    for (const m of s.matchAll(/\{\{(.*?)\}\}/g))
      if (!TOKENS.some((t) => t === m[1])) throw Error('未知变量 ' + m[1])
  }
  return {
    id: uid(),
    version: 1,
    title: str(v.title, '自定义组件', 24),
    author: str(v.author, '社区', 32),
    glyph: pick(v.glyph, ['sparkles', 'chart', 'sun', 'flower', 'coffee', 'box'], 'sparkles'),
    headline: lines[0],
    caption: lines[1],
    footer: lines[2],
    alignment: pick(v.alignment, ['left', 'center'], 'left'),
    color: hex(v.color, ''),
  }
}
export function publicPanel(p: Panel, keepTitles = false): Partial<Panel> {
  const { kind, x, y, w, h, locked, collapsed, tint, alpha, layout, category, size, sort, reverse, minutes } =
    p
  const out: Partial<Panel> = {
    kind,
    x,
    y,
    w,
    h,
    locked,
    collapsed,
    tint,
    alpha,
    layout,
    category,
    size,
    sort,
    reverse,
    minutes,
  }
  if (p.also?.length) out.also = [...p.also]
  if (keepTitles) out.title = p.title
  if (kind === 'files') out.source = p.source === 'pins' ? 'pins' : 'none'
  if (kind === 'extension' && p.plugin) {
    const value = parsePlugin(p.plugin)
    out.plugin = keepTitles
      ? { ...value, id: 'shared' }
      : {
          id: 'shared',
          version: 1,
          title: '自定义组件',
          author: 'DeskScene',
          glyph: value.glyph,
          headline: '{{time}}',
          caption: '{{weekday}}',
          footer: '',
          alignment: value.alignment,
        }
  }
  return out
}
export function share(scene: Scene, keepTitles = false): Portable {
  const theme = cleanTheme(scene.theme)
  delete theme.iconPack
  theme.id = 'shared'
  if (!keepTitles) theme.name = '分享配色'
  return {
    format: 'deskscene',
    version: 1,
    name: keepTitles ? scene.name : '分享场景',
    theme,
    wallpaper: scene.wallpaper,
    layouts: Object.values(scene.layouts).map((l) => ({
      panels: l.panels.map((p) => publicPanel(p, keepTitles)),
      ...(l.pets
        ? {
            pets: remapPets(
              l.pets,
              l.panels.map((p) => p.id),
              slots(l.panels),
              false,
            ),
          }
        : {}),
    })),
  }
}
export function importScene(v: unknown, monitors: string[] = ['main']): Scene {
  if (
    !valid(v) ||
    v.format !== 'deskscene' ||
    v.version !== 1 ||
    !Array.isArray(v.layouts) ||
    !v.layouts.length ||
    v.layouts.length > 12
  )
    throw Error('无法识别场景文件，请选择 DeskScene v1 格式')
  const s = makeScene('blank', str(v.name, '导入场景', 32))
  s.theme = cleanTheme(v.theme)
  s.wallpaper = v.wallpaper === true
  s.layouts = {}
  v.layouts.forEach((l: unknown, i: number) => {
    if (!valid(l) || !Array.isArray(l.panels) || l.panels.length > 48)
      throw Error('每块屏幕最多支持 48 个组件')
    const panels = l.panels.map((o: unknown) => {
      if (!valid(o) || typeof o.kind !== 'string' || !Object.hasOwn(kindNames, o.kind))
        throw Error('包含不支持的组件')
      const k = o.kind as Panel['kind'],
        minutes = Math.round(num(o.minutes, 25, 1, 180))
      const box = boundBox(
        { x: num(o.x, 0), y: num(o.y, 0), w: num(o.w, 0.25), h: num(o.h, 0.34) },
        0.11,
        0.09,
      )
      return panel(k, box, str(o.title, kindNames[k], 48), {
        locked: o.locked === true,
        collapsed: o.collapsed === true,
        tint: hex(o.tint, ''),
        alpha: num(o.alpha, -1, -1, 100),
        source: o.source === 'pins' ? 'pins' : 'none',
        layout: pick(o.layout, ['tiles', 'masonry', 'list', 'shelf'], 'tiles'),
        category: pick(
          o.category,
          ['all', 'image', 'document', 'folder', 'archive', 'code', 'app', 'audio', 'video', 'other'],
          'all',
        ),
        also: Array.isArray(o.also)
          ? (
              [
                'image',
                'document',
                'folder',
                'archive',
                'code',
                'app',
                'audio',
                'video',
                'other',
              ] as Category[]
            ).filter((c) => (o.also as unknown[]).includes(c))
          : [],
        size: num(o.size, 44, 24, 96),
        sort: pick(o.sort, ['name', 'modified', 'size', 'type', 'manual'], 'name'),
        reverse: o.reverse === true,
        minutes,
        seconds: minutes * 60,
        plugin: k === 'extension' ? parsePlugin(o.plugin) : undefined,
      })
    })
    const pets = remapPets(
      cleanPets(l.pets, slots(panels)),
      slots(panels),
      panels.map((p) => p.id),
      false,
    )
    s.layouts[monitors[i] || 'extra-' + i] = { panels, off: false, ...(pets ? { pets } : {}) }
  })
  return s
}
export function hydrate(input: unknown): State {
  if (
    !valid(input) ||
    input.version !== 1 ||
    !Array.isArray(input.scenes) ||
    !input.scenes.length ||
    input.scenes.some((s) => !valid(s) || typeof s.id !== 'string' || !valid(s.theme) || !valid(s.layouts))
  )
    throw Error('工作区版本不匹配，请保留本地备份')
  const state = clone(input) as unknown as State
  state.presets = Array.isArray(state.presets)
    ? state.presets.filter(valid).map((v) => cleanTheme(v, true))
    : []
  state.prefs = { ...defaultPrefs(), ...state.prefs } as Prefs
  state.prefs.energySaver = state.prefs.energySaver !== false
  // A local preference describes what to display. Registration lives only in the OS.
  state.prefs.loginQuiet = state.prefs.loginQuiet !== false
  state.prefs.restore = state.prefs.restore === true
  if (!state.scenes.some((s) => s.id === state.prefs.launchScene)) state.prefs.launchScene = ''
  if (state.prefs.shortcutStyle !== 'function') state.prefs.shortcutStyle = 'classic'
  if (!state.scenes.some((s) => s.id === state.active)) state.active = state.scenes[0].id
  state.scenes.forEach((s) => {
    s.theme = cleanTheme(s.theme, true)
    for (const layout of Object.values(s.layouts)) {
      if (
        !layout ||
        !Array.isArray(layout.panels) ||
        layout.panels.some((p) => !p || !Object.hasOwn(kindNames, p.kind))
      )
        throw Error('布局数据损坏，请恢复备份')
      if (layout.pets)
        layout.pets = cleanPets(
          layout.pets,
          layout.panels.map((p) => p.id),
        )
    }
  })
  return state
}
export function activityData(input: unknown) {
  const rows: Array<{ date: string; count: number }> = []
  function walk(x: unknown, depth = 0) {
    if (depth > 8 || !x || typeof x !== 'object') return
    if (
      valid(x) &&
      typeof x.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(x.date) &&
      Number.isFinite(Date.parse(x.date))
    ) {
      const val = x.count ?? x.contributionCount
      if (typeof val === 'number' && Number.isFinite(val))
        rows.push({ date: x.date, count: Math.round(restrict(val, 0, 999999)) })
    } else Object.values(x).forEach((v) => walk(v, depth + 1))
  }
  walk(input)
  if (!rows.length) throw Error('需要包含 date 和 count 的贡献记录')
  rows.sort((a, b) => a.date.localeCompare(b.date))
  const end = rows[rows.length - 1].date,
    days = Array(371).fill(0) as number[]
  for (const r of rows) {
    const index = days.length - 1 - Math.round((Date.parse(end) - Date.parse(r.date)) / 86400000)
    if (index >= 0) days[index] = r.count
  }
  return { activity: days, activityEnd: end }
}
