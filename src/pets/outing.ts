import { computed, onMounted, onBeforeUnmount, shallowRef, watch, type Ref } from 'vue'
import type { Box, PetKind, PetSettings } from '../model'
import { petRegions, type Seat } from './perches'
import { planTrip, atSpot, type TrailWorld } from './trails'
import { choreograph, snapshot, type Routine, type Snapshot } from './choreography'

type Stage = TrailWorld & {
  energySaver: boolean
  settings: PetSettings
  live: boolean
  bare: boolean
  busy: boolean
}
type Controls = {
  sleeping: Ref<boolean>
  quiet: Ref<boolean>
  hidden: Ref<boolean>
  held: Ref<boolean>
  occupied: () => boolean
  report: (boxes?: Box[]) => void
}

// Milliseconds before a spontaneous walk, as [minimum, jitter].
function restWindow(first: boolean, playful: boolean, saver: boolean): [number, number] {
  if (first) return playful ? [2500, 1050] : [5200, 2600]
  if (saver) return playful ? [17000, 13500] : [76000, 39000]
  return playful ? [7600, 7000] : [27000, 23000]
}

export function currentSeats(seats: Seat[], frame?: Snapshot) {
  if (!frame) return seats
  return seats.map((s) => {
    const pose = frame.poses[s.id]
    return pose && (pose.point.x !== s.x + s.w / 2 || pose.point.y !== s.y + s.h) ? atSpot(s, pose.point) : s
  })
}

// Windows clips the webview to its hit region. Cover only the current body
// and the next few milliseconds of its path, never the whole route.
export function movingRegions(seats: Seat[], frame: Snapshot, next: Snapshot) {
  const now = currentSeats(seats, frame),
    soon = currentSeats(seats, next)
  const regions = petRegions(
    now.map((s, i) => {
      const q = soon[i]
      if (s.mini || !frame.poses[s.id] || (seats[i] === s && s === q)) return s
      const dx = Math.abs(q.x - s.x),
        dy = Math.abs(q.y - s.y)
      // The native bridge expects i32 values even while waiting at a
      // fractional landing point, including a sideways courtesy step.
      return {
        ...s,
        x: Math.floor(Math.min(s.x, q.x)) - 2,
        y: Math.floor(Math.min(s.y, q.y)) - 2,
        w: s.w + Math.ceil(dx) + 5,
        h: s.h + Math.ceil(dy) + 5,
      }
    }),
  )
  const marks = [frame.ornament, next.ornament].filter((m) => m && m.opacity > 0)
  if (marks.length) {
    const x = Math.floor(Math.min(...marks.map((m) => m!.x - m!.size * 0.55))) - 2
    const y = Math.floor(Math.min(...marks.map((m) => m!.y - m!.size * 0.55))) - 2
    const right = Math.ceil(Math.max(...marks.map((m) => m!.x + m!.size * 0.55))) + 2
    const bottom = Math.ceil(Math.max(...marks.map((m) => m!.y + m!.size * 0.55))) + 2
    regions.push({ x, y, w: right - x, h: bottom - y })
  }
  return regions
}

export function useOuting(stage: Stage, c: Controls) {
  const frame = shallowRef<Snapshot>()
  const routine = shallowRef<Routine>()
  const ready = computed(
    () =>
      stage.live &&
      !stage.busy &&
      !stage.settings.fixed &&
      !c.quiet.value &&
      !c.hidden.value &&
      stage.settings.enabled &&
      stage.seats.some((s) => !s.mini),
  )
  const canGo = computed(() => ready.value && !c.sleeping.value && !c.held.value && !routine.value)
  let timer = 0,
    raf = 0,
    turn = 0,
    nextSolo = 3 + Math.floor(Math.random() * 3),
    elapsed = 0,
    last = 0,
    lastRegion = 0,
    delayUntil = 0
  let mounted = false,
    first = true,
    reporting = false
  function postpone(ms = 3600) {
    delayUntil = Math.max(delayUntil, performance.now() + ms)
  }
  function seats() {
    return currentSeats(stage.seats, frame.value)
  }
  function stop() {
    clearTimeout(timer)
    cancelAnimationFrame(raf)
    timer = raf = elapsed = last = lastRegion = 0
    routine.value = undefined
    frame.value = undefined
    if (reporting) c.report()
    reporting = false
  }
  function schedule(wait?: number) {
    clearTimeout(timer)
    if (!mounted || !canGo.value || !stage.settings.roam) return
    const [base, spread] = restWindow(first, stage.settings.mode === 'playful', stage.energySaver)
    timer = window.setTimeout(
      () => {
        if (!canGo.value || !stage.settings.roam) return
        const left = delayUntil - performance.now()
        if (left > 0 || c.occupied()) {
          schedule(Math.max(1600, left))
          return
        }
        if (!launch(undefined, true)) schedule(12000)
      },
      wait ?? base + Math.random() * spread,
    )
  }
  function paint(r: Routine) {
    const f = snapshot(r, elapsed)
    frame.value = f
    if (stage.bare && (!reporting || elapsed - lastRegion >= 32)) {
      reporting = true
      lastRegion = elapsed
      c.report(movingRegions(stage.seats, f, snapshot(r, elapsed + 48)))
    }
  }
  function tick(time: number) {
    raf = 0
    const r = routine.value
    if (!r || !ready.value || c.held.value) return
    // Finish the ballistic arc before sleeping, then remain on a ledge.
    if (c.sleeping.value && frame.value?.kind !== 'leap') return
    // Avoid redrawing the articulated SVG at 120/144 Hz. Elapsed time and
    // distance, not the number of paint callbacks, drive movement.
    // A small allowance for timestamp rounding keeps 60 Hz panels at 30 fps.
    // Use the same trajectory and wall time, including takeoff and landing.
    if (last && time - last < (stage.energySaver ? 31 : 12.5)) {
      raf = requestAnimationFrame(tick)
      return
    }
    elapsed += last ? Math.min(85, Math.max(0, time - last)) : 0
    last = time
    if (elapsed >= r.ms) {
      stop()
      schedule()
      return
    }
    paint(r)
    raf = requestAnimationFrame(tick)
  }
  function resume() {
    cancelAnimationFrame(raf)
    last = 0
    if (!routine.value) {
      schedule()
      return
    }
    if (!c.held.value) raf = requestAnimationFrame(tick)
  }
  function launch(preferred?: PetKind, automatic = false) {
    if (!canGo.value) return false
    // Even outgoing companions sometimes just explore a neighbouring ledge.
    // A requested preview always respects the selected interaction switch.
    const alone = automatic && turn >= nextSolo
    const trip = planTrip(stage, turn, stage.settings.social && !alone, preferred)
    if (!trip) return false
    stop()
    first = false
    turn++
    if (alone) nextSolo = turn + 2 + Math.floor(Math.random() * 3)
    routine.value = choreograph(trip)
    paint(routine.value)
    resume()
    return true
  }
  function interrupt() {
    stop()
    postpone(5000)
    schedule()
  }
  // Re-publishing a scene after a checkbox or a timer edit creates new
  // object identities. Only a geometric change invalidates a route.
  const geometry = computed(() =>
    JSON.stringify([
      stage.field.width,
      stage.field.height,
      stage.seats,
      stage.tiles,
      stage.reserved,
      stage.bare,
      stage.settings.roam,
      stage.settings.social,
      stage.settings.mode,
    ]),
  )
  watch(
    () => stage.energySaver,
    () => {
      if (!routine.value) schedule()
    },
  )
  watch([ready, geometry], () => {
    stop()
    if (ready.value) {
      first = true
      schedule()
    }
  })
  watch([c.sleeping, c.held], ([asleep, held], [wasAsleep]) => {
    clearTimeout(timer)
    if (held) {
      cancelAnimationFrame(raf)
      raf = 0
      return
    }
    if (asleep) {
      if (frame.value?.kind === 'leap') resume()
      return
    }
    if (wasAsleep && routine.value) {
      // Let the wake-up stretch play before the party moves again.
      timer = window.setTimeout(resume, 1460)
    } else resume()
  })
  onMounted(() => {
    mounted = true
    schedule()
  })
  onBeforeUnmount(() => {
    mounted = false
    stop()
  })
  return { frame, routine, seats, postpone, interrupt, launch, ready, canGo }
}
