// The optional playground has its own entry point and cache. Never import
// this module from a desktop build or from the ordinary offline editor.
import { watch } from 'vue'
import { api, native } from '../src/bridge'
import { gotoPreview, loaded } from '../src/studio'
import { defaults, makeScene } from '../src/themes'
import { uid, today } from '../src/model'
import { importScene } from '../src/transfer'
import blossom from '../community/showcases/blossom.json'

if (native) throw new Error('Browser playground only')
const key = 'ds.pets.showroom.v2'
const storage = api.storage
let memory = ''
async function sampleWorkspace() {
  const state = defaults()
  const friends = makeScene('friends')
  const panels = friends.layouts.main.panels
  const items = await storage('apps')
  panels.find((p) => p.kind === 'files').pins = items
  panels.find((p) => p.kind === 'tasks').tasks = [
    '摸摸小栖的耳朵',
    '给栗栗换个主题',
    '和点点专注 25 分钟',
  ].map((label, index) => ({ id: uid(), label, done: index === 0 }))
  // A second, complementary desk covers the five remaining widget types.
  // Populate only the offline copy with example data. The shared JSON stays empty.
  const journal = importScene(blossom, ['main'])
  const cards = journal.layouts.main.panels
  cards.find((p) => p.kind === 'note').text = '花瓣落在了书页里。\n\n下午，去走一走。'
  const history = cards.find((p) => p.kind === 'activity')
  history.title = '贡献日历 · 示例'
  history.activityEnd = today()
  history.activity = Array.from({ length: 371 }, (_, i) =>
    i % 7 > 4 ? 0 : (Math.floor(i / 7) * 11 + i * i + 2 * i) % 11,
  )
  const hillside = makeScene('terraces')
  const steps = hillside.layouts.main.panels
  steps.find((p) => p.kind === 'files').pins = items
  steps.find((p) => p.kind === 'note').text = '雨停了。\n\n听见谁的脚步声，\n从树梢一路过来？'
  steps.find((p) => p.kind === 'tasks').tasks = ['沿小路去看山', '在树荫下歇脚', '把星星带给朋友'].map(
    (label, index) => ({ id: uid(), label, done: index === 0 }),
  )
  state.scenes.unshift(friends, journal, hillside)
  state.active = friends.id
  return JSON.stringify(state)
}
api.storage = async (op, data, offset) => {
  if (op === 'read') {
    if (memory) return memory
    try {
      memory = localStorage.getItem(key) || ''
    } catch {
      // A restrictive file: browser policy may still allow a temporary demo.
    }
    if (!memory) memory = await sampleWorkspace()
    return memory
  }
  if (op === 'save') {
    memory = data
    try {
      localStorage.setItem(key, data)
    } catch {
      throw new Error('浏览器限制了本地存储。本次改动仅保留到关闭页面，可通过「分享」导出。')
    }
    return null
  }
  return storage(op, data, offset)
}
watch(
  loaded,
  (ready) => {
    if (ready) gotoPreview()
  },
  { once: true },
)
