import type { Box, Display, IconPoint, WindowInfo } from './model'

// Independent of scene data, workspace versions, and the per-operation undo buttons.
// Only positions touched by DeskScene are eligible for an automatic restore.
export interface RecoveryPort {
  read(): Promise<[number, string] | null>
  save(text: string, revision: number): Promise<number>
  icons(): Promise<IconPoint[]>
  windows(): Promise<WindowInfo[]>
  displays(): Promise<Display[]>
  place(points: IconPoint[]): Promise<number>
  move(windows: WindowInfo[]): Promise<number>
  pause(ms: number): Promise<void>
}
type Item = IconPoint | WindowInfo
type Section<T> = {
  at: number
  items: { position: T; display: string }[]
  pending: number[]
}
export type RecoveryIssue = 'screen' | 'missing' | 'icons' | 'windows' | 'mismatch'
export interface RecoveryReport {
  at: number
  auto: boolean
  icons: number
  windows: number
  remaining: number
  issues: RecoveryIssue[]
}
interface Baseline {
  version: 1
  firstAt: number
  auto: boolean
  icons: Section<IconPoint> | null
  windows: Section<WindowInfo> | null
  last?: RecoveryReport
}
export interface BackupSummary {
  firstAt: number
  auto: boolean
  icons: number | null
  windows: number | null
  pendingIcons: number
  pendingWindows: number
  last?: RecoveryReport
}
const empty = (): Baseline => ({ version: 1, firstAt: Date.now(), auto: false, icons: null, windows: null })
const integer = (n: unknown) => Number.isSafeInteger(n)
const validId = (id: unknown) => typeof id === 'string' && id.length > 0 && !id.includes('\0')
const validXY = (p: IconPoint | Box) => !!p && integer(p.x) && integer(p.y)
const isWindow = (p: Item): p is WindowInfo => 'frame' in p
const identity = (p: Item) => (isWindow(p) ? JSON.stringify([p.id, p.key, p.instance || '']) : p.id)
export function sameWindow(a: WindowInfo, b: WindowInfo) {
  return a.id === b.id && a.key === b.key && (!a.instance || a.instance === b.instance)
}
const validIcon = (p: IconPoint) => !!p && validId(p.id) && validXY(p) && !isWindow(p)
const validWindow = (p: WindowInfo) =>
  !!p &&
  validId(p.id) &&
  validId(p.key) &&
  typeof p.app === 'string' &&
  p.title === '' &&
  (p.instance === undefined || (typeof p.instance === 'string' && /^\d+$/.test(p.instance))) &&
  (p.maximized === undefined || typeof p.maximized === 'boolean') &&
  validXY(p.frame) &&
  integer(p.frame.w) &&
  integer(p.frame.h) &&
  p.frame.w > 0 &&
  p.frame.h > 0

function validPart<T extends Item>(v: Section<T> | null, validate: (p: T) => boolean) {
  if (v === null) return true
  if (!v || !integer(v.at) || !Array.isArray(v.items) || !Array.isArray(v.pending)) return false
  const keys = new Set<string>()
  for (const row of v.items) {
    if (!row || typeof row.display !== 'string' || !validate(row.position)) return false
    const key = identity(row.position)
    if (keys.has(key)) return false
    keys.add(key)
  }
  return (
    new Set(v.pending).size === v.pending.length &&
    v.pending.every((n) => integer(n) && n >= 0 && n < v.items.length)
  )
}
function validate(v: Baseline) {
  const r = v?.last
  if (
    v?.version !== 1 ||
    !integer(v.firstAt) ||
    v.firstAt <= 0 ||
    typeof v.auto !== 'boolean' ||
    !validPart(v.icons, validIcon) ||
    !validPart(v.windows, validWindow) ||
    (r !== undefined &&
      (!r ||
        ![r.at, r.icons, r.windows, r.remaining].every(integer) ||
        typeof r.auto !== 'boolean' ||
        !Array.isArray(r.issues) ||
        !r.issues.every((i) => ['screen', 'missing', 'icons', 'windows', 'mismatch'].includes(i))))
  )
    throw Error('原始桌面备份无法校验，已保留记录并暂停系统排列。')
  return v
}
function summary(data: Baseline): BackupSummary {
  return {
    firstAt: data.firstAt,
    auto: data.auto,
    icons: data.icons?.items.length ?? null,
    windows: data.windows?.items.length ?? null,
    pendingIcons: data.icons?.pending.length || 0,
    pendingWindows: data.windows?.pending.length || 0,
    last: data.last,
  }
}
function keyForDisplay(d: Display) {
  return JSON.stringify([d.id, d.x, d.y, d.width, d.height, d.scale])
}
function screenFor(v: Item, screens: Display[]) {
  const b = isWindow(v) ? v.frame : { x: v.x, y: v.y, w: 1, h: 1 }
  let id = '',
    area = 0
  for (const d of screens) {
    const overlap =
      Math.max(0, Math.min(b.x + b.w, d.x + d.width) - Math.max(b.x, d.x)) *
      Math.max(0, Math.min(b.y + b.h, d.y + d.height) - Math.max(b.y, d.y))
    if (overlap > area) {
      area = overlap
      id = keyForDisplay(d)
    }
  }
  return id
}
function clean<T extends Item>(p: T): T {
  return (
    isWindow(p)
      ? {
          id: p.id,
          key: p.key,
          app: p.app,
          instance: p.instance,
          title: '',
          frame: { ...p.frame },
          maximized: !!p.maximized,
        }
      : { id: p.id, x: p.x, y: p.y }
  ) as T
}
export function samePosition(a: Item, b: Item) {
  if (isWindow(a) && isWindow(b)) {
    const x = a.frame,
      y = b.frame
    return !!a.maximized === !!b.maximized && x.x === y.x && x.y === y.y && x.w === y.w && x.h === y.h
  }
  return !isWindow(a) && !isWindow(b) && a.x === b.x && a.y === b.y
}
function capture<T extends Item>(items: T[], screens: Display[]): Section<T> {
  const unique = new Map(items.map((p) => [identity(p), p]))
  return {
    at: Date.now(),
    items: [...unique.values()].map((p) => ({ position: clean(p), display: screenFor(p, screens) })),
    pending: [],
  }
}
const index = <T extends Item>(rows: T[]) => new Map(rows.map((p) => [identity(p), p]))
const pendingCount = (r: Baseline) => (r.icons?.pending.length || 0) + (r.windows?.pending.length || 0)

export class DesktopRecovery {
  private data?: Baseline
  private revision = 0
  private tail = Promise.resolve()
  constructor(
    private port: RecoveryPort,
    private update: (summary: BackupSummary) => void = () => {},
  ) {}
  private serial<T>(operation: () => Promise<T>): Promise<T> {
    const task = this.tail.then(operation)
    this.tail = task.then(
      () => {},
      () => {},
    )
    return task
  }
  async idle() {
    await this.tail
  }
  private async load() {
    if (this.data) return this.data
    const snapshot = await this.port.read()
    if (!snapshot) return empty()
    const current = validate(JSON.parse(snapshot[1]))
    this.revision = snapshot[0]
    this.data = current
    this.update(summary(current))
    return current
  }
  private async commit(v: Baseline) {
    const text = JSON.stringify(validate(v))
    const rev = await this.port.save(text, this.revision)
    if (rev !== this.revision + 1) throw Error('原始桌面备份未能写入，已暂停系统排列。')
    this.revision = rev
    this.data = v
    this.update(summary(v))
  }
  initialize() {
    return this.serial(async () => {
      const value = await this.load()
      if (value.icons && value.windows) return
      const screens = await this.port.displays()
      if (!screens.length) throw Error('无法获取显示器信息，暂时无法备份。')
      const [icons, wins] = await Promise.all([
        value.icons ? null : this.port.icons().catch(() => null),
        value.windows ? null : this.port.windows().catch(() => null),
      ])
      if (!this.revision || icons || wins)
        await this.commit({
          ...value,
          icons: icons ? capture(icons, screens) : value.icons,
          windows: wins ? capture(wins, screens) : value.windows,
        })
    })
  }
  setAuto(auto: boolean) {
    return this.serial(async () => this.commit({ ...(await this.load()), auto }))
  }
  // Scope changes to matching objects. A new icon or newly opened window is backed up
  // at its first move. Later placements never replace the recorded starting position.
  private async protect<T extends Item>(
    section: 'icons' | 'windows',
    before: T[],
    target: T[],
    submit: (rows: T[]) => Promise<number>,
  ) {
    const old = await this.load()
    const screens = await this.port.displays()
    const live = index(before)
    const changes = [...index(target).values()].filter((p) => {
      const row = live.get(identity(p))
      return row && !samePosition(row, p)
    })
    if (!changes.length) return 0
    if (!screens.length) throw Error('无法确认显示器，已取消排列。')
    const group = (old[section] as Section<T> | null) ?? capture(before, screens)
    const items = [...group.items]
    const ids = new Map(items.map((e, i) => [identity(e.position), i]))
    const pending = new Set(group.pending)
    for (const item of changes) {
      const key = identity(item)
      const row = live.get(key)!
      let i = ids.get(key)
      if (i === undefined) {
        i = items.length
        items.push({ position: clean(row), display: screenFor(row, screens) })
        ids.set(key, i)
      }
      if (!items[i].display || !screens.some((d) => keyForDisplay(d) === items[i].display))
        throw Error('原始位置所在的显示器已变化，请恢复显示器设置后再试。')
      pending.add(i)
    }
    const next = { ...group, items, pending: [...pending] }
    const changed =
      !old[section] || items.length !== group.items.length || pending.size !== group.pending.length
    if (changed) await this.commit({ ...old, [section]: next })
    // Some native APIs can resize a window and then fail to move it. Only drop a
    // new recovery entry after we can see it is still at its pre-request position.
    // A timeout or a missing object keeps the durable entry available for retry.
    const previous = new Set(group.pending)
    let moved = 0
    try {
      moved = await submit(changes)
      return moved
    } finally {
      const partial = moved !== changes.length
      const verify = partial
        ? changes
        : changes.filter((item) => samePosition(item, items[ids.get(identity(item))!].position))
      if (verify.length) {
        await this.port.pause(partial ? 440 : 145)
        const current: Item[] | null = await (
          section === 'icons' ? this.port.icons() : this.port.windows()
        ).catch(() => null)
        if (current) {
          const verified = index<Item>(current)
          for (const item of verify) {
            const key = identity(item)
            const i = ids.get(key)!
            const observed = verified.get(key)
            if (
              observed &&
              (samePosition(observed, items[i].position) ||
                (partial && !previous.has(i) && samePosition(observed, live.get(key)!)))
            )
              pending.delete(i)
          }
          if (pending.size !== next.pending.length)
            await this.commit({ ...old, [section]: { ...next, pending: [...pending] } })
        }
      }
    }
  }
  move(before: WindowInfo[], targets: WindowInfo[]) {
    return this.serial(() => this.protect('windows', before, targets, (v) => this.port.move(v)))
  }
  place(before: IconPoint[], targets: IconPoint[]) {
    return this.serial(() => this.protect('icons', before, targets, (v) => this.port.place(v)))
  }
  private async recoverGroup<T extends Item>(
    section: 'icons' | 'windows',
    group: Section<T> | null,
    screens: Display[],
    read: () => Promise<T[]>,
    write: (v: T[]) => Promise<number>,
    issues: Set<RecoveryIssue>,
  ): Promise<Section<T> | null> {
    if (!group || !group.pending.length) return group
    const pending = new Set(group.pending)
    try {
      let current = index(await read())
      const eligible: number[] = []
      const screensNow = new Set(screens.map(keyForDisplay))
      for (const i of pending) {
        const { position, display } = group.items[i]
        const observed = current.get(identity(position))
        if (!observed) {
          issues.add('missing')
          continue
        }
        if (samePosition(observed, position)) {
          pending.delete(i)
          continue
        }
        if (!display || !screensNow.has(display)) {
          issues.add('screen')
          continue
        }
        eligible.push(i)
      }
      if (eligible.length) {
        const limit = section === 'icons' ? 12000 : 128
        for (let start = 0; start < eligible.length; start += limit) {
          const batch = eligible.slice(start, start + limit)
          try {
            await write(batch.map((i) => clean(group.items[i].position)))
          } catch {
            issues.add(section)
          }
        }
        // SetWindowPos is asynchronous. The shell may snap icons, or reject a move.
        // Re-read instead of treating a submitted OS request as a successful restore.
        for (const ms of [100, 230, 460, 750]) {
          await this.port.pause(ms)
          current = index(await read())
          const complete = eligible.every((i) => {
            const original = group.items[i].position
            const p = current.get(identity(original))
            return !!p && samePosition(p, original)
          })
          if (complete) break
        }
        for (const i of eligible) {
          const original = group.items[i].position
          const p = current.get(identity(original))
          if (p && samePosition(p, original)) pending.delete(i)
          else issues.add(!p ? 'missing' : 'mismatch')
        }
      }
    } catch {
      issues.add(section)
    }
    return { ...group, pending: [...pending] }
  }
  restore(auto = false) {
    return this.serial(async (): Promise<RecoveryReport | undefined> => {
      const data = await this.load()
      if (auto && (!data.auto || !pendingCount(data))) return
      const issues = new Set<RecoveryIssue>()
      const screens = pendingCount(data) ? await this.port.displays().catch(() => []) : []
      const icons = await this.recoverGroup(
        'icons',
        data.icons,
        screens,
        () => this.port.icons(),
        (p) => this.port.place(p),
        issues,
      )
      const windows = await this.recoverGroup(
        'windows',
        data.windows,
        screens,
        () => this.port.windows(),
        (w) => this.port.move(w),
        issues,
      )
      const report: RecoveryReport = {
        at: Date.now(),
        auto,
        icons: (data.icons?.pending.length || 0) - (icons?.pending.length || 0),
        windows: (data.windows?.pending.length || 0) - (windows?.pending.length || 0),
        remaining: (icons?.pending.length || 0) + (windows?.pending.length || 0),
        issues: [...issues],
      }
      if (!report.remaining) report.issues = []
      await this.commit({ ...data, icons, windows, last: report })
      return report
    })
  }
}
export function resultText(v: RecoveryReport) {
  const count = v.icons + v.windows
  const prefix = v.auto ? '退出时' : ''
  if (v.remaining) return prefix + '已核对 ' + count + ' 项，另有 ' + v.remaining + ' 项未还原'
  return count
    ? prefix + '已还原 ' + v.icons + ' 个图标、' + v.windows + ' 个窗口'
    : '已收起桌面层，系统布局无需更改'
}
export function issueText(list: RecoveryIssue[]) {
  const notes: Record<RecoveryIssue, string> = {
    screen: '恢复原显示器与缩放设置后重试',
    missing: '检查图标是否改名、窗口是否关闭或最小化',
    icons: '检查桌面访问权限和系统自动排列设置',
    windows: '检查窗口权限与全屏状态',
    mismatch: '系统未按原坐标放置，请检查自动排列、网格和尺寸限制',
  }
  return list
    .filter((i) => i !== 'mismatch' || !list.includes('icons'))
    .map((i) => notes[i])
    .join('。')
}
