import { computed, ref, onMounted, onBeforeUnmount, watch, type Ref } from 'vue'
import type { Panel, PetKind, PetSettings } from '../model'
import { useClock } from '../runtime'
import { breeds, type PetMood } from './companions'
import { responder, type Seat, type Ledge } from './perches'

type Actors = { energySaver: boolean; settings: PetSettings; panels: Panel[]; seats: Seat[]; tiles: Ledge[] }
const duration: Partial<Record<PetMood, number>> = {
  happy: 1020,
  cheer: 1240,
  read: 1730,
  think: 1500,
  scan: 1420,
  dance: 2870,
  wake: 1400,
  land: 350,
  stretch: 1900,
  watch: 860,
}
function snapshot(p: Panel) {
  return {
    id: p.id,
    kind: p.kind,
    fold: p.collapsed,
    count: p.tasks.length,
    done: p.tasks.filter((t) => t.done).length,
    text: p.text,
    target: p.target,
    files: p.pins.join('|'),
    source: p.source,
    activity: p.activityEnd,
    timezone: p.timezone,
    duration: p.minutes,
  }
}
export function usePetBehavior(
  props: Actors,
  quiet: Ref<boolean>,
  positions: () => Seat[],
  onTrip: () => boolean,
) {
  const date = useClock((at) => props.panels.some((p) => p.kind === 'pomodoro' && p.end > at.getTime()))
  const effects = ref<Partial<Record<PetKind, PetMood>>>({})
  const clocks = new Map<PetKind, number>()
  // One short cue for the whole group instead of several perpetual SVG loops.
  const idleCue = ref<PetKind>()
  let glance = 0,
    glanceEnd = 0,
    blinkTurn = 0
  function clearGlance() {
    clearTimeout(glance)
    clearTimeout(glanceEnd)
    idleCue.value = undefined
  }
  function nextGlance() {
    clearGlance()
    if (quiet.value || document.hidden || sleeping.value) return
    const wait = props.settings.mode === 'playful' ? 5300 : props.energySaver ? 17300 : 10500
    glance = window.setTimeout(
      () => {
        const animals = props.seats.filter((s) => !s.mini)
        const s = animals[blinkTurn % Math.max(1, animals.length)]
        if (s && !sleeping.value && !onTrip() && !effects.value[s.id] && !document.hidden) {
          blinkTurn++
          idleCue.value = s.id
          glanceEnd = window.setTimeout(nextGlance, 660)
        } else nextGlance()
      },
      wait + Math.random() * 5700,
    )
  }
  let thought = 0,
    rest = 0,
    reply = 0,
    turn = 0
  const sleeping = computed(
    () =>
      props.settings.linked &&
      props.panels.some((p) => p.kind === 'pomodoro' && p.end > date.value.getTime()),
  )
  function clear(id: PetKind) {
    clearTimeout(clocks.get(id))
    clocks.delete(id)
    delete effects.value[id]
  }
  function act(id: PetKind, mood: PetMood, ms = duration[mood] || 1360) {
    clear(id)
    effects.value[id] = mood
    clocks.set(
      id,
      window.setTimeout(() => clear(id), ms),
    )
  }
  function reset() {
    clearTimeout(reply)
    clearTimeout(thought)
    for (const id of breeds) clear(id)
  }
  function cue(key: string, mood: PetMood) {
    if (!props.settings.linked || sleeping.value || document.hidden) return
    const tile = props.tiles.find((b) => b.id === key)
    if (!tile) return
    const id = responder(positions(), tile)
    if (!id) return
    act(id, mood)
    if (props.settings.social && mood === 'cheer' && props.settings.mode === 'playful') {
      clearTimeout(reply)
      reply = window.setTimeout(() => {
        if (!sleeping.value) for (const s of props.seats) if (s.id !== id) act(s.id, 'wave')
      }, 265)
    }
  }
  function pet(id: PetKind) {
    if (sleeping.value) return
    const mood = effects.value[id] === 'happy' ? 'play' : 'happy'
    act(id, mood)
    if (props.settings.social && props.settings.mode === 'playful' && props.seats.length > 1) {
      clearTimeout(reply)
      reply = window.setTimeout(() => {
        const other = props.seats.find((s) => s.id !== id)
        if (other && !sleeping.value) act(other.id, 'greet')
      }, 460)
    }
  }
  watch(sleeping, (sleep) => {
    reset()
    if (!sleep && props.settings.linked && !document.hidden) for (const s of props.seats) act(s.id, 'wake')
  })
  watch([() => props.settings.linked, () => props.settings.social], reset)
  watch(
    () => props.panels.map(snapshot),
    (next, old) => {
      if (!props.settings.linked || sleeping.value) return
      const prev = new Map(old.map((p) => [p.id, p]))
      for (const p of next) {
        const b = prev.get(p.id)
        if (!b) continue
        if (p.fold !== b.fold) {
          cue(p.id, p.fold ? 'hop' : 'wave')
          continue
        }
        if (p.kind === 'tasks' && p.done > b.done) cue(p.id, 'cheer')
        else if (p.kind === 'tasks' && p.count > b.count) cue(p.id, 'watch')
        else if (p.kind === 'files' && (p.files !== b.files || p.source !== b.source)) cue(p.id, 'sniff')
        else if (p.kind === 'clock' && p.timezone !== b.timezone) cue(p.id, 'wave')
        else if (p.kind === 'activity' && p.activity !== b.activity) cue(p.id, 'play')
        else if (p.kind === 'countdown' && p.target !== b.target) cue(p.id, 'greet')
        else if (p.kind === 'pomodoro' && p.duration !== b.duration) cue(p.id, 'watch')
        else if (p.text !== b.text) {
          clearTimeout(thought)
          thought = window.setTimeout(() => cue(p.id, p.kind === 'extension' ? 'watch' : 'think'), 640)
        }
      }
    },
  )
  function schedule() {
    clearTimeout(rest)
    const fast = props.settings.mode === 'playful'
    if (quiet.value || document.hidden) return
    rest = window.setTimeout(
      () => {
        const s = props.seats[turn++ % Math.max(1, props.seats.length)]
        if (s && !onTrip() && !sleeping.value && !effects.value[s.id]) {
          const choices: PetMood[] = fast
            ? ['play', 'stretch', 'wave', 'sniff', 'watch']
            : ['stretch', 'watch', 'read']
          act(s.id, choices[Math.floor(Math.random() * choices.length)])
        }
        schedule()
      },
      (fast ? 8500 : props.energySaver ? 52000 : 31000) + Math.floor(Math.random() * (fast ? 9000 : 39000)),
    )
  }
  watch([() => props.settings.mode, () => props.energySaver, quiet], schedule)
  watch([() => props.settings.mode, () => props.energySaver, quiet, sleeping], nextGlance)
  function visibility() {
    if (document.hidden) reset()
    nextGlance()
    schedule()
  }
  onMounted(() => {
    nextGlance()
    schedule()
    document.addEventListener('visibilitychange', visibility)
  })
  onBeforeUnmount(() => {
    reset()
    clearGlance()
    clearTimeout(rest)
    document.removeEventListener('visibilitychange', visibility)
  })
  return { sleeping, idleCue, effects, pet, cue, act, clear }
}
