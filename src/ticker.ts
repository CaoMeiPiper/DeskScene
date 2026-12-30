// One timer per kind of work, even with multiple panels. A hidden webview
// stops polling entirely. Re-read wall time on return so timers don't drift.
export function visibleTicker(interval: number, tick: () => void) {
  let clients = 0
  let timer: number | undefined
  const stop = () => {
    if (timer !== undefined) window.clearInterval(timer)
    timer = undefined
  }
  const update = () => {
    stop()
    if (document.hidden || !clients) return
    timer = window.setInterval(tick, interval)
    tick()
  }
  return () => {
    if (++clients === 1) {
      document.addEventListener('visibilitychange', update)
      update()
    }
    let subscribed = true
    return () => {
      if (!subscribed) return
      subscribed = false
      if (--clients === 0) {
        stop()
        document.removeEventListener('visibilitychange', update)
      }
    }
  }
}

// One timer per visible webview. System time can change on resume even when
// WebView2 never reports a visibility change. Check wall time at low cost, but
// only publish a new date when the requested display unit or timezone changes.
export function visibleClock(read: (date: Date) => void) {
  let clients = 0
  let detailed = 0
  let timer: number | undefined
  let lastUnit: number | undefined
  let lastZone: number | undefined

  function tick() {
    timer = undefined
    if (document.hidden || !clients) return
    const date = new Date()
    const step = detailed ? 1000 : 60000
    const unit = Math.floor(date.getTime() / step)
    const zone = date.getTimezoneOffset()
    const remaining = step - (date.getTime() % step) + 3
    timer = window.setTimeout(tick, Math.min(2000, remaining))
    if (unit === lastUnit && zone === lastZone) return
    lastUnit = unit
    lastZone = zone
    read(date)
  }
  function reset() {
    if (timer !== undefined) window.clearTimeout(timer)
    lastUnit = undefined
    tick()
  }
  return (seconds: boolean) => {
    if (++clients === 1) {
      document.addEventListener('visibilitychange', reset)
      document.addEventListener('resume', reset)
    }
    if (seconds) detailed++
    if (clients === 1 || (seconds && detailed === 1)) reset()
    let active = true
    return () => {
      if (!active) return
      active = false
      clients--
      if (seconds) detailed--
      if (clients === 0) {
        document.removeEventListener('visibilitychange', reset)
        document.removeEventListener('resume', reset)
      }
      if (clients === 0 || (seconds && detailed === 0)) reset()
    }
  }
}

// A visible desktop still needs to detect monitor changes when its editor is
// hidden. Once both go away, drop the timer until one of them returns.
export function displayTicker(tick: () => void) {
  let timer: number | undefined
  let live = false
  function sync() {
    const active = live || !document.hidden
    if (!active && timer !== undefined) {
      window.clearInterval(timer)
      timer = undefined
    } else if (active && timer === undefined) {
      timer = window.setInterval(tick, 7000)
    }
  }
  function visibility() {
    sync()
    if (!document.hidden) tick()
  }
  document.addEventListener('visibilitychange', visibility)
  sync()
  return {
    setLive(value: boolean) {
      live = value
      sync()
    },
    stop() {
      document.removeEventListener('visibilitychange', visibility)
      if (timer !== undefined) window.clearInterval(timer)
      timer = undefined
    },
  }
}
