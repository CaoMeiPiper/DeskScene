import { type Category, type Theme, type Render, type Scene, type Sort, panel, clone } from './model'
import { makeScene } from './themes'

export interface RuleGroup {
  title: string
  types: Category[]
  layout: Render
}
export const groups: RuleGroup[] = [
  { title: '文件夹', types: ['folder'], layout: 'tiles' },
  { title: '文档', types: ['document'], layout: 'list' },
  { title: '图片', types: ['image'], layout: 'masonry' },
  { title: '音频与视频', types: ['audio', 'video'], layout: 'list' },
  { title: '应用与代码', types: ['app', 'code'], layout: 'tiles' },
  { title: '压缩包与其他', types: ['archive', 'other'], layout: 'list' },
]
export function organizedScene(options: {
  title: string
  source: string
  theme: Theme
  wallpaper: boolean
  monitor: string
  portrait: boolean
  sort: Sort
}): Scene {
  const { title, source, theme, wallpaper, monitor, portrait, sort } = options
  const scene = makeScene('blank', title, monitor)
  scene.theme = clone(theme)
  scene.wallpaper = wallpaper
  const cols = portrait ? 2 : 3,
    rows = 6 / cols
  const xgap = 0.018,
    ygap = 0.027
  const w = (1 - (cols + 1) * xgap) / cols,
    h = (1 - (rows + 1) * ygap) / rows
  scene.layouts[monitor].panels = groups.map(({ title, types, layout }, i) => {
    const x = xgap + (i % cols) * (w + xgap),
      y = ygap + Math.floor(i / cols) * (h + ygap)
    return panel('files', { x, y, w, h }, title, {
      source,
      layout,
      category: types[0],
      also: types.slice(1),
      sort,
      size: 42,
    })
  })
  return scene
}
