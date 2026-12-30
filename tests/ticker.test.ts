import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { displayTicker, visibleClock, visibleTicker } from '../src/ticker'
import { defaults } from '../src/themes'
import { hydrate } from '../src/transfer'

describe('desktop polling lifecycle', () => {
  let tab: EventTarget & { hidden: boolean }
  function switchTo(hidden: boolean) {
    tab.hidden = hidden
    tab.dispatchEvent(new Event('visibilitychange'))
  }
  beforeEach(() => {
    vi.useFakeTimers()
    tab = Object.assign(new EventTarget(), { hidden: false })
    vi.stubGlobal('document', tab)
    vi.stubGlobal('window', { setInterval, clearInterval })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it('stops display polling in the tray and resumes for a live desktop or visible editor', () => {
    const check = vi.fn()
    const displays = displayTicker(check)
    expect(vi.getTimerCount()).toBe(1)
    switchTo(true)
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(21000)
    expect(check).not.toHaveBeenCalled()
    displays.setLive(true)
    vi.advanceTimersByTime(14000)
    expect(check).toHaveBeenCalledTimes(2)
    switchTo(false)
    expect(check).toHaveBeenCalledTimes(3)
    expect(vi.getTimerCount()).toBe(1)
    displays.setLive(false)
    switchTo(true)
    expect(vi.getTimerCount()).toBe(0)
    switchTo(false)
    expect(check).toHaveBeenCalledTimes(4)
    displays.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('starts without a display timer on a silent login', () => {
    switchTo(true)
    const displays = displayTicker(vi.fn())
    expect(vi.getTimerCount()).toBe(0)
    displays.stop()
  })
  it('shares a single active timer and stops after the last panel leaves', () => {
    const task = vi.fn()
    const listen = visibleTicker(1000, task)
    const one = listen(),
      two = listen(),
      three = listen()
    expect(task).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(3000)
    expect(task).toHaveBeenCalledTimes(4)
    one()
    one()
    three()
    expect(vi.getTimerCount()).toBe(1)
    two()
    expect(vi.getTimerCount()).toBe(0)
    switchTo(false)
    expect(task).toHaveBeenCalledTimes(4)
  })
  it('stops while hidden and catches up once on visibility restoration', () => {
    const recorded: number[] = []
    const stop = visibleTicker(2500, () => recorded.push(Date.now()))()
    vi.advanceTimersByTime(5000)
    switchTo(true)
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(8 * 3600 * 1000)
    expect(recorded).toHaveLength(3)
    switchTo(false)
    expect(recorded).toHaveLength(4)
    expect(recorded[3]).toBe(Date.now())
    expect(vi.getTimerCount()).toBe(1)
    stop()
  })
  it('does not touch a hidden folder or metrics provider until first reveal', () => {
    switchTo(true)
    const task = vi.fn()
    const listen = visibleTicker(10000, task)
    const unsubscribe = listen()
    vi.advanceTimersByTime(300000)
    expect(task).not.toHaveBeenCalled()
    switchTo(false)
    expect(task).toHaveBeenCalledTimes(1)
    switchTo(true)
    unsubscribe()
    switchTo(false)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('does not accumulate timers across repeated tray cycles', () => {
    const task = vi.fn()
    const off = visibleTicker(1000, task)()
    for (let i = 0; i < 50; i++) {
      switchTo(true)
      expect(vi.getTimerCount()).toBe(0)
      switchTo(false)
      expect(vi.getTimerCount()).toBe(1)
    }
    expect(task).toHaveBeenCalledTimes(51)
    off()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('wall clock and efficiency preference', () => {
  let tab: EventTarget & { hidden: boolean }
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-01T12:00:45.000Z'))
    tab = Object.assign(new EventTarget(), { hidden: false })
    vi.stubGlobal('document', tab)
    vi.stubGlobal('window', { setTimeout, clearTimeout })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it('waits for minute boundaries until a client needs seconds', () => {
    const marks: number[] = []
    const subscribe = visibleClock((d) => marks.push(+d))
    const idle = subscribe(false)
    const calendar = subscribe(false)
    vi.advanceTimersByTime(14999)
    expect(marks).toHaveLength(1)
    vi.advanceTimersByTime(5)
    expect(new Date(marks[1]).toISOString()).toBe('2026-05-01T12:01:00.003Z')
    const focus = subscribe(true)
    const hover = subscribe(true)
    const n = marks.length
    vi.advanceTimersByTime(5000)
    expect(marks).toHaveLength(n + 5)
    focus()
    vi.advanceTimersByTime(2000)
    expect(marks).toHaveLength(n + 7)
    hover()
    const parked = marks.length
    vi.advanceTimersByTime(51000)
    expect(marks).toHaveLength(parked)
    vi.advanceTimersByTime(3000)
    expect(marks).toHaveLength(parked + 1)
    calendar()
    idle()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('recomputes from wall time after a hidden interval', () => {
    const marks: number[] = []
    const off = visibleClock((d) => marks.push(+d))(true)
    tab.hidden = true
    tab.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(3 * 3600 * 1000)
    expect(marks).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
    tab.hidden = false
    tab.dispatchEvent(new Event('visibilitychange'))
    expect(marks[1]).toBe(Date.now())
    vi.advanceTimersByTime(1020)
    expect(marks).toHaveLength(3)
    off()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('reconciles a clock jump without a visibility event or a second minute render', () => {
    const marks: number[] = []
    const subscribe = visibleClock((d) => marks.push(+d))
    const release = subscribe(false)
    const releaseExtra = subscribe(false)
    vi.setSystemTime(new Date('2026-05-01T13:00:45.000Z'))
    vi.advanceTimersByTime(2000)
    expect(marks).toHaveLength(2)
    expect(marks.at(-1)).toBe(Date.now())
    vi.advanceTimersByTime(11000)
    expect(marks).toHaveLength(2)
    vi.advanceTimersByTime(2004)
    expect(new Date(marks[2]).toISOString()).toBe('2026-05-01T13:01:00.003Z')
    expect(vi.getTimerCount()).toBe(1)
    releaseExtra()
    release()
    expect(vi.getTimerCount()).toBe(0)
  })
  it('handles a backward clock adjustment across midnight while visible', () => {
    const marks: Date[] = []
    const stop = visibleClock((d) => marks.push(d))(false)
    vi.setSystemTime(new Date('2026-04-30T23:59:09.000Z'))
    vi.advanceTimersByTime(2000)
    expect(marks[1]?.toISOString()).toBe('2026-04-30T23:59:11.000Z')
    vi.advanceTimersByTime(49003)
    expect(marks.map((d) => d.toISOString())).toEqual([
      '2026-05-01T12:00:45.000Z',
      '2026-04-30T23:59:11.000Z',
      '2026-05-01T00:00:00.003Z',
    ])
    stop()
  })
  it('updates immediately on resume while keeping a hidden clock asleep', () => {
    const marks: number[] = []
    const stop = visibleClock((d) => marks.push(+d))(false)
    vi.setSystemTime(new Date('2026-05-01T13:00:45Z'))
    tab.dispatchEvent(new Event('resume'))
    expect(marks).toEqual([Date.parse('2026-05-01T12:00:45Z'), Date.now()])
    tab.hidden = true
    tab.dispatchEvent(new Event('visibilitychange'))
    vi.setSystemTime(new Date('2026-05-02T13:00:45Z'))
    tab.dispatchEvent(new Event('resume'))
    expect(marks).toHaveLength(2)
    expect(vi.getTimerCount()).toBe(0)
    tab.hidden = false
    tab.dispatchEvent(new Event('visibilitychange'))
    expect(marks).toHaveLength(3)
    expect(marks.at(-1)).toBe(Date.now())
    stop()
    tab.dispatchEvent(new Event('resume'))
    expect(vi.getTimerCount()).toBe(0)
  })
  it('keeps one timer and one visible update per minute for a full hour', () => {
    const read = vi.fn()
    const subscribe = visibleClock(read)
    const all = Array.from({ length: 24 }, () => subscribe(false))
    vi.advanceTimersByTime(3600000)
    expect(read).toHaveBeenCalledTimes(61)
    expect(vi.getTimerCount()).toBe(1)
    all.forEach((stop) => stop())
    expect(vi.getTimerCount()).toBe(0)
  })
  it('rereads a local timezone change even within the same UTC minute', () => {
    const read = vi.fn()
    const offset = vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(0)
    const stop = visibleClock(read)(false)
    try {
      offset.mockReturnValue(-480)
      vi.advanceTimersByTime(2000)
      expect(read).toHaveBeenCalledTimes(2)
      vi.advanceTimersByTime(4000)
      expect(read).toHaveBeenCalledTimes(2)
    } finally {
      stop()
      offset.mockRestore()
    }
  })
  it('leaves existing layouts untouched and remembers the preference across reloads', () => {
    const state = defaults()
    expect(state.prefs.energySaver).toBe(true)
    const plain = JSON.parse(JSON.stringify(state))
    delete plain.prefs.energySaver
    const upgraded = hydrate(plain)
    expect(upgraded.prefs.energySaver).toBe(true)
    expect(upgraded.scenes.map((s) => s.id)).toEqual(state.scenes.map((s) => s.id))
    upgraded.prefs.energySaver = false
    expect(hydrate(upgraded).prefs.energySaver).toBe(false)
    expect(hydrate({ ...plain, prefs: { ...plain.prefs, energySaver: 'false' } }).prefs.energySaver).toBe(
      true,
    )
  })
})
