import { invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { listen } from '@tauri-apps/api/event'
import {
  virtualDisplay,
  type Display,
  type Live,
  type Item,
  type Stats,
  type FilesResult,
  type WindowInfo,
  type IconPoint,
  type Box,
  type Category,
} from './model'
export const native = isTauri()
export const mac = navigator.userAgent.includes('Mac OS')
export const surface = native && getCurrentWebview().label.startsWith('desk-')
export interface Drop {
  id: string
  name: string
  folder: boolean
}
export interface Edit {
  screen: string
  scene: string
  action: { type: string; panel?: string; patch?: Record<string, unknown> }
}
export const on = <T>(event: string, fn: (payload: T) => void) =>
  native ? listen<T>(event, (e) => fn(e.payload)) : Promise.resolve(() => {})
const offline = () => Promise.reject(new Error('需在桌面应用中使用，此处为浏览器预览。'))
const cacheKey = 'ds.showroom.v1'
const sample = (id: string, name: string, kind: Category = 'app', ext = 'app'): Item => ({
  id,
  name,
  kind,
  ext,
  modified: Date.now(),
  size: 24020,
})
const apps = ['Notes', 'Safari', 'Terminal', 'Calendar', 'Preview', 'Calculator'].map((x, i) =>
  sample('app' + i, x + '.app'),
)
const samples: Item[] = [
  sample('f1', '草稿.md', 'document', 'md'),
  sample('f2', '设计文件', 'folder', ''),
  sample('f3', 'Lake.jpg', 'image', 'jpg'),
  sample('f4', 'fonts.zip', 'archive', 'zip'),
  sample('f5', 'desk.ts', 'code', 'ts'),
  sample('f6', '报价单.pdf', 'document', 'pdf'),
]
function browserDownload(kind: string, text: string) {
  const a = document.createElement('a')
  const file = kind === 'preview' ? text : URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.href = file
  a.download = kind === 'preview' ? 'DeskScene.png' : 'DeskScene.' + kind + '.json'
  a.click()
  if (kind !== 'preview') setTimeout(() => URL.revokeObjectURL(file), 5000)
  return true
}
async function browserPick(mode: string): Promise<unknown> {
  if (mode !== 'json' && mode !== 'icon' && mode !== 'image') return offline()
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = mode === 'json' ? '.json' : 'image/png,image/jpeg,image/webp'
    input.oncancel = () => resolve(null)
    input.onchange = async () => {
      const f = input.files?.[0]
      if (!f) {
        resolve(null)
        return
      }
      if (f.size > 3 * 1024 * 1024) {
        reject(Error('预览版仅支持 3 MB 以内的文件'))
        return
      }
      if (mode === 'json') {
        try {
          resolve(JSON.parse(await f.text()))
        } catch {
          reject(Error('JSON 格式不正确'))
        }
      } else {
        const r = new FileReader()
        r.onload = () => resolve(r.result)
        r.onerror = () => reject(r.error)
        r.readAsDataURL(f)
      }
    }
    input.click()
  })
}
// Several rule panels may point at one folder. Share each scan and promptly release the entries.
const scans = new Map<string, Promise<FilesResult>>()
function scan(source: string, pins: string[]): Promise<FilesResult> {
  if (source === 'pins') return invoke('directory', { source, pins })
  const previous = scans.get(source)
  if (previous) return previous
  const pending = invoke<FilesResult>('directory', { source, pins: [] }).finally(() =>
    setTimeout(() => {
      scans.delete(source)
    }, 450),
  )
  scans.set(source, pending)
  return pending
}
// The offline browser edition keeps its demonstration state entirely in memory.
const demoWindows: WindowInfo[] = ['Browser', 'Editor', 'Notes', 'Terminal'].map((app, n) => ({
  id: 'demo-' + n,
  key: 'sample-' + n,
  app,
  title: '示例窗口 ' + (n + 1),
  frame: { x: 68 + n * 108, y: 62 + n * 87, w: 710, h: 420 },
}))
const demoIcons: IconPoint[] = Array.from({ length: 18 }, (_, i) => ({
  id: '示例 ' + (i + 1) + '.txt',
  x: 72 + Math.floor(i / 7) * 110,
  y: 84 + (i % 7) * 104,
}))
function previewMove<T extends { id: string }>(existing: T[], items: T[]): Promise<number> {
  let count = 0
  for (const item of items) {
    const i = existing.findIndex((v) => v.id === item.id)
    if (i === -1) continue
    existing[i] = JSON.parse(JSON.stringify(item))
    count++
  }
  return Promise.resolve(count)
}
let previewOriginal: [number, string] | null = null
export type LoginState = 'off' | 'on' | 'approval' | 'conflict' | 'unavailable' | 'longPath'
export const api = {
  login: (action: 'status' | 'enable' | 'disable' | 'settings' = 'status'): Promise<LoginState> =>
    native ? invoke('login_item', { action }) : Promise.resolve('unavailable'),
  finishLaunch: (quiet: boolean): Promise<void> =>
    native ? invoke('finish_launch', { quiet }) : Promise.resolve(),
  storage: async <T>(op: string, data = '', offset = 0): Promise<T> => {
    if (native) return invoke('storage', { op, data, offset })
    if (op === 'original') return previewOriginal as T
    if (op === 'save-original') {
      if ((previewOriginal?.[0] ?? 0) !== offset) throw Error('预览备份已变化')
      previewOriginal = [offset + 1, data]
      return (offset + 1) as T
    }
    if (op === 'save') localStorage.setItem(cacheKey, data)
    return (
      op === 'read'
        ? localStorage.getItem(cacheKey)
        : op === 'apps'
          ? apps.map((a) => a.id)
          : op === 'history'
            ? []
            : null
    ) as T
  },
  screens: (): Promise<Display[]> => (native ? invoke('screens') : Promise.resolve([virtualDisplay])),
  files: async (source: string, pins: string[]): Promise<FilesResult> => {
    if (native) return scan(source, pins)
    const items =
      source === 'pins'
        ? pins.flatMap((id) => [...apps, ...samples].filter((a) => a.id === id))
        : source === 'none'
          ? []
          : samples
    return { items, count: items.length, truncated: false, label: '示例文件' }
  },
  file: <T = void>(source: string, id: string, op: string): Promise<T> =>
    native ? invoke('file_op', { source, id, op }) : op === 'pin' ? Promise.resolve(id as T) : offline(),
  pick: <T = unknown>(mode: string): Promise<T | null> =>
    native ? invoke('pick', { mode }) : (browserPick(mode) as Promise<T | null>),
  image: (id: string): Promise<string> => (native ? invoke('wallpaper_image', { id }) : Promise.resolve(id)),
  export: (kind: string, text: string): Promise<boolean> =>
    native ? invoke('export_file', { kind, text }) : Promise.resolve(browserDownload(kind, text)),
  music: (direction: number): Promise<void> => (native ? invoke('music', { direction }) : offline()),
  stats: (): Promise<Stats> => (native ? invoke('stats') : offline()),
  app: (action: 'show' | 'hide' | 'exit'): Promise<void> =>
    native ? invoke('ui_action', { action }) : offline(),
  windows: (prompt = false): Promise<WindowInfo[]> =>
    native ? invoke('system_windows', { prompt }) : Promise.resolve(JSON.parse(JSON.stringify(demoWindows))),
  move: (moves: WindowInfo[]): Promise<number> =>
    native ? invoke('arrange_windows', { moves }) : previewMove(demoWindows, moves),
  icons: (quiet = false): Promise<IconPoint[]> =>
    native ? invoke('system_icons', { quiet }) : Promise.resolve(JSON.parse(JSON.stringify(demoIcons))),
  place: (points: IconPoint[]): Promise<number> =>
    native ? invoke('arrange_icons', { points }) : previewMove(demoIcons, points),
  configure: (
    resident: boolean,
    shortcuts: boolean,
    count: number,
    functionKeys: boolean,
  ): Promise<string[]> =>
    native ? invoke('configure', { resident, shortcuts, count, functionKeys }) : Promise.resolve([]),
  sync: (contents: Live[]): Promise<number> =>
    native ? invoke('set_surfaces', { contents }) : Promise.resolve(0),
  live: (): Promise<Live> => invoke('get_surface'),
  patch: (payload: Edit['action']): Promise<void> => invoke('surface_event', { payload }),
  hits: (rects: Box[], full: boolean): Promise<void> =>
    native ? invoke('hit_test', { rects, full }) : Promise.resolve(),
  drops: async (
    fn: (entries: Drop[], x: number, y: number) => void,
    hover: (x: number, y: number) => void,
    clear: () => void,
    fail: (err: unknown) => void,
  ) => {
    if (!native) return () => {}
    return getCurrentWebview().onDragDropEvent(async (ev) => {
      const p = ev.payload
      if (p.type === 'leave') {
        clear()
        return
      }
      const { x, y } = p.position,
        d = window.devicePixelRatio || 1
      if (p.type === 'drop') {
        clear()
        try {
          const files = await invoke<Drop[]>('accept_drop')
          fn(files, x / d, y / d)
        } catch (e) {
          fail(e)
        }
      } else hover(x / d, y / d)
    })
  },
}
const wallCache = new Map<string, Promise<string>>()
export function wallpaper(id: string) {
  if (!wallCache.has(id)) {
    if (wallCache.size >= 3) wallCache.delete(wallCache.keys().next().value!)
    wallCache.set(id, api.image(id))
  }
  return wallCache.get(id)!
}
