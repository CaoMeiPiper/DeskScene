// These checks run under both Vitest and the isolated Windows WebView2 QA build.
import { DesktopRecovery, type RecoveryPort, type BackupSummary } from '../src/recovery'
import { virtualDisplay, clone, type WindowInfo, type IconPoint } from '../src/model'
const check = (p: unknown) => {
  if (!p) throw Error('recovery invariant')
}
const equal = (a: unknown, b: unknown) => check(JSON.stringify(a) === JSON.stringify(b))
async function rejected(f: () => Promise<unknown>) {
  let did = false
  try {
    await f()
  } catch {
    did = true
  }
  check(did)
}
const a = (): IconPoint => ({ id: 'A', x: 40, y: 40 })
const b = (): IconPoint => ({ id: 'B', x: 80, y: 130 })
const win = (): WindowInfo => ({
  id: 'test:44',
  key: 'unknown',
  app: 'QA',
  title: 'Private draft text',
  instance: '678901',
  frame: { x: 70, y: 55, w: 424, h: 254 },
  maximized: true,
})
function fixture() {
  const model = {
    db: null as null | [number, string],
    icons: [a(), b()],
    wins: [win()],
    screens: [{ ...virtualDisplay }],
    locked: false,
    refuse: false,
    denyIcons: false,
    denyWindows: false,
    failStorage: false,
    events: [] as string[],
  }
  const port: RecoveryPort = {
    read: async () => model.db,
    save: async (text, rev) => {
      if (model.failStorage || rev !== (model.db?.[0] || 0)) throw Error('unavailable')
      model.events.push('save')
      model.db = [rev + 1, text]
      return rev + 1
    },
    icons: async () => {
      if (model.denyIcons) throw Error('denied')
      return clone(model.icons)
    },
    windows: async () => {
      if (model.denyWindows) throw Error('denied')
      return clone(model.wins)
    },
    displays: async () => clone(model.screens),
    place: async (list) => {
      model.events.push('place:' + list.map((v) => v.id).join(','))
      if (model.refuse) return 0
      if (!model.locked)
        for (const p of list)
          Object.assign(
            model.icons.find((q) => q.id === p.id)!,
            p,
          )
      return list.length
    },
    move: async (list) => {
      model.events.push('move:' + list.length)
      if (model.refuse) return 0
      if (!model.locked)
        for (const w of list)
          Object.assign(
            model.wins.find((q) => q.id === w.id)!,
            w,
          )
      return list.length
    },
    pause: async () => {},
  }
  let state: BackupSummary | undefined
  const start = () =>
    new DesktopRecovery(port, (v) => {
      state = v
    })
  const session = start()
  const shift = (x = 340) => session.place(clone(model.icons), [{ ...a(), x }])
  const shiftWindow = () =>
    session.move(clone(model.wins), [{ ...win(), frame: { ...win().frame, x: 225 }, maximized: false }])
  return { model, port, session, start, shift, shiftWindow, state: () => state! }
}
export const recoveryCases: Record<string, () => Promise<void>> = {
  async 'first snapshot omits titles and defaults to off'() {
    const { model, session, state } = fixture()
    await session.initialize()
    check(
      !state().auto &&
        state().icons === 2 &&
        state().windows === 1 &&
        !model.db![1].includes('Private draft text'),
    )
  },
  async 'restore only affected objects after repeated moves'() {
    const { model, session, shift } = fixture()
    await session.initialize()
    model.icons[1].x = 276
    await shift()
    await shift(430)
    await session.restore()
    equal(model.icons, [a(), { ...b(), x: 276 }])
    check(model.events.filter((e) => e.startsWith('place')).every((v) => v === 'place:A'))
  },
  async 'initial positions survive quit and repeated launch'() {
    const { model, session, start, shift, shiftWindow } = fixture()
    await session.initialize()
    await shift()
    await shiftWindow()
    check(!(await session.restore(true)))
    const second = start()
    await second.initialize()
    const report = await second.restore()
    check(report?.icons === 1 && report.windows === 1 && !report.remaining)
    equal(model.icons[0], a())
    equal(model.wins[0].frame, win().frame)
    check(model.wins[0].maximized)
  },
  async 'opt-in survives restart but off is reversible'() {
    const { model, session, start, shift } = fixture()
    await session.initialize()
    await session.setAuto(true)
    await shift()
    const reloaded = start()
    await reloaded.initialize()
    check((await reloaded.restore(true))?.auto)
    equal(model.icons[0], a())
    await reloaded.setAuto(false)
    check(!JSON.parse(model.db![1]).auto)
  },
  async 'new items use the first pre-move position'() {
    const { model, session, shiftWindow, shift } = fixture()
    model.wins = []
    model.icons = []
    await session.initialize()
    model.wins = [win()]
    model.icons = [a()]
    await shiftWindow()
    await shift()
    await shift(460)
    await session.restore()
    equal(model.icons, [a()])
    equal(model.wins[0].frame, win().frame)
  },
  async 'commit scope before any native move'() {
    const { model, session, shift } = fixture()
    await session.initialize()
    await shift()
    equal(model.events, ['save', 'save', 'place:A'])
  },
  async 'disk failure prevents moving either type'() {
    const { model, session, shift, shiftWindow } = fixture()
    await session.initialize()
    model.failStorage = true
    await rejected(() => shift())
    await rejected(shiftWindow)
    equal(model.events, ['save'])
  },
  async 'zero native moves leave no new pending entries'() {
    const { model, session, shift, shiftWindow, state } = fixture()
    await session.initialize()
    model.refuse = true
    await shift()
    await shiftWindow()
    check(!state().pendingWindows && !state().pendingIcons)
  },
  async 'no-op positions are not submitted or claimed'() {
    const { model, session, state } = fixture()
    await session.initialize()
    check((await session.place(clone(model.icons), [a(), b()])) === 0)
    check((await session.move(clone(model.wins), [win()])) === 0)
    equal(model.events, ['save'])
    check(!state().pendingIcons && !state().pendingWindows)
  },
  async 'partial acceptance releases only untouched items'() {
    const { model, session, port, state } = fixture()
    await session.initialize()
    const place = port.place
    model.icons[1].x = 179
    port.place = (rows) => place(rows.slice(0, 1))
    await session.place(clone(model.icons), [
      { ...a(), x: 236 },
      { ...b(), x: 387 },
    ])
    check(state().pendingIcons === 1)
    model.icons[1].x = 619
    port.place = place
    await session.restore()
    equal(model.icons, [a(), { ...b(), x: 619 }])
  },
  async 'throw after moving one item keeps its recovery position'() {
    const { model, session, port, state } = fixture()
    await session.initialize()
    const place = port.place
    port.place = async (rows) => {
      await place(rows.slice(0, 1))
      throw Error('partial')
    }
    await rejected(() =>
      session.place(clone(model.icons), [
        { ...a(), x: 313 },
        { ...b(), x: 273 },
      ]),
    )
    check(state().pendingIcons === 1)
    port.place = place
    await session.restore()
    equal(model.icons, [a(), b()])
  },
  async 'failed repeat move does not release previous changes'() {
    const { session, model, shift, state } = fixture()
    await session.initialize()
    await shift()
    model.refuse = true
    await shift(451)
    check(state().pendingIcons === 1)
    model.refuse = false
    await session.restore()
    equal(model.icons, [a(), b()])
  },
  async 'transport failure without readback retains the durable record'() {
    const { session, model, shift, port, state } = fixture()
    await session.initialize()
    const place = port.place
    port.place = async (rows) => {
      await place(rows)
      model.denyIcons = true
      throw Error('timeout')
    }
    await rejected(() => shift())
    check(state().pendingIcons === 1)
    port.place = place
    model.denyIcons = false
    await session.restore()
    equal(model.icons, [a(), b()])
  },
  async 'partial restoration keeps pending data and permits retry'() {
    const { model, session, shift, shiftWindow } = fixture()
    await session.initialize()
    await shift()
    await shiftWindow()
    model.denyIcons = true
    const r = await session.restore()
    check(r?.remaining === 1 && r.windows === 1 && r.issues.includes('icons'))
    model.denyIcons = false
    check((await session.restore())?.remaining === 0)
  },
  async 'ID reuse by a new process cannot receive the old frame'() {
    const { model, session, shiftWindow } = fixture()
    await session.initialize()
    await shiftWindow()
    model.wins[0].instance = '789012'
    model.events = []
    const r = await session.restore()
    check(
      r?.remaining === 1 && r.issues.includes('missing') && !model.events.some((e) => e.startsWith('move')),
    )
  },
  async 'missing icons and minimized windows keep their positions for retry'() {
    const { model, session, shift, shiftWindow } = fixture()
    await session.initialize()
    await shift()
    await shiftWindow()
    const prev = clone(model.icons),
      w = clone(model.wins)
    model.icons = [b()]
    model.wins = []
    check((await session.restore())?.remaining === 2)
    model.icons = prev
    model.wins = w
    check((await session.restore())?.remaining === 0)
  },
  async 'monitor change defers restore'() {
    const { model, session, shift } = fixture()
    await session.initialize()
    await shift()
    model.screens[0].scale += 0.5
    const r = await session.restore()
    check(r?.remaining === 1 && r.issues.includes('screen') && model.icons[0].x === 340)
    model.screens[0].scale -= 0.5
    await session.restore()
    equal(model.icons[0], a())
  },
  async 'native acceptance without movement is not success'() {
    const { model, session, shift } = fixture()
    await session.initialize()
    await shift()
    model.locked = true
    const r = await session.restore()
    check(r?.remaining === 1 && r.issues.includes('mismatch'))
  },
  async 'automatic capture retries permission failures without overwriting earlier data'() {
    const { model, session, shiftWindow, shift, state } = fixture()
    model.denyIcons = true
    await session.initialize()
    check(state().icons === null && state().windows === 1)
    await shiftWindow()
    model.denyIcons = false
    await session.initialize()
    await shift()
    await session.restore()
    equal(model.icons[0], a())
    equal(model.wins[0].frame, win().frame)
  },
  async 'last-step undo reaching origin releases the item'() {
    const { model, session, shift, state } = fixture()
    await session.initialize()
    await shift()
    await shift(40)
    check(state().pendingIcons === 0)
    model.icons[0].x = 635
    await session.restore()
    check(model.icons[0].x === 635)
  },
  async 'invalid data and stale editors cannot overwrite a good backup'() {
    const { model, session, shift, start } = fixture()
    await session.initialize()
    const other = start()
    await other.initialize()
    await other.setAuto(true)
    await rejected(() => shift())
    check(!model.events.includes('place:A'))
    model.db = [18, '{"version":2}']
    await rejected(() => start().initialize())
    equal(model.db, [18, '{"version":2}'])
  },
  async 'double restore and overlapping calls are idempotent'() {
    const { model, session, shift, shiftWindow } = fixture()
    await session.initialize()
    await Promise.all([shift(), shiftWindow(), session.setAuto(true)])
    const calls = await Promise.all([session.restore(), session.restore(true)])
    check(calls[0]?.icons === 1 && calls[0].windows === 1 && calls[1] === undefined)
    equal(model.icons[0], a())
    equal(model.wins[0].frame, win().frame)
  },
  async 'readback waits for slow shell responses'() {
    const { model, port, session, shift } = fixture()
    await session.initialize()
    await shift()
    model.locked = true
    let n = 0
    port.pause = async () => {
      if (++n === 3) model.icons[0] = a()
    }
    check((await session.restore())?.remaining === 0 && n === 3)
  },
  async 'malformed pending indexes never reach the OS'() {
    const { model, session, start } = fixture()
    await session.initialize()
    const d = JSON.parse(model.db![1])
    d.icons.pending = [999]
    model.db = [4, JSON.stringify(d)]
    await rejected(() => start().restore())
    equal(model.events, ['save'])
  },
}
