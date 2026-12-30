import type { Panel } from './model'

export type LinkChange = { target: string; from?: string; item: string; ordered: string[] }

export function linkPlan(
  from: Panel,
  target: Panel,
  id: string,
  visible: string[],
  anchor: string,
  after: boolean,
  copy: boolean,
): LinkChange {
  if (target.kind !== 'files' || target.source !== 'pins')
    throw Error('请拖到快捷收纳分区。文件夹映射不会改动原文件。')
  if (target.pins.length >= 1000 && !target.pins.includes(id)) throw Error('这个分区已收纳 1000 个项目。')
  const existing = new Set(target.pins)
  const ordered = [...new Set([...visible, ...target.pins])].filter((key) => key !== id && existing.has(key))
  const index = anchor ? ordered.indexOf(anchor) : -1
  ordered.splice(index < 0 ? ordered.length : index + (after ? 1 : 0), 0, id)
  const remove = !copy && from.id !== target.id && from.source === 'pins'
  return { target: target.id, from: remove ? from.id : undefined, item: id, ordered }
}
export function applyLink(panels: Panel[], plan: LinkChange) {
  const target = panels.find((p) => p.id === plan.target && p.kind === 'files' && p.source === 'pins')
  if (!target || !Array.isArray(plan.ordered) || !plan.item || !plan.ordered.includes(plan.item)) return false
  // Preserve additions that arrived while a desktop was sending the drag.
  const allowed = new Set([...target.pins, plan.item])
  if (allowed.size > 1000) return false
  target.pins = [...new Set([...plan.ordered, ...target.pins])].filter((k) => allowed.has(k))
  target.sort = 'manual'
  target.reverse = false
  const old = panels.find((p) => p.id === plan.from && p !== target && p.source === 'pins')
  if (old) old.pins = old.pins.filter((key) => key !== plan.item)
  return true
}
