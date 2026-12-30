import { computed, ref, onUnmounted, watch } from 'vue'
import { api, native } from './bridge'
import { formatBytes, leftDays, type Stats, type Panel } from './model'
import { visibleClock, visibleTicker } from './ticker'
export const now = ref(new Date())
const clock = visibleClock((date) => (now.value = date))
export function useClock(precise: (at: Date) => boolean = () => true) {
  watch(
    () => precise(now.value),
    (seconds, _previous, onCleanup) => {
      onCleanup(clock(seconds))
    },
    { immediate: true },
  )
  return now
}
const metrics = ref<Stats | null>(null)
let sampling = false
const observe = visibleTicker(2500, async () => {
  if (sampling) return
  sampling = true
  try {
    metrics.value = await api.stats()
  } catch {
    metrics.value = null
  } finally {
    sampling = false
  }
})
export function useStats() {
  if (native) onUnmounted(observe())
  return metrics
}
export const displayDate = (
  date: Date,
  timezone: string,
  options: Intl.DateTimeFormatOptions,
  locale = 'zh-CN',
) => {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: timezone || undefined }).format(date)
  } catch {
    return new Intl.DateTimeFormat(locale, options).format(date)
  }
}
export const two = (n: number) => String(n).padStart(2, '0')
export const timerString = (n: number) =>
  two(Math.floor(Math.max(n, 0) / 60)) + ':' + two(Math.max(n, 0) % 60)
export function countdown(p: Panel, now: Date) {
  return p.end ? Math.max(0, Math.ceil((p.end - now.getTime()) / 1000)) : p.seconds
}
export function tokens(p: Panel, date: Date, s: Stats | null) {
  const time = displayDate(date, p.timezone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const week = displayDate(date, p.timezone, { weekday: 'long' })
  const [year, month, day] = displayDate(
    date,
    p.timezone,
    { year: 'numeric', month: '2-digit', day: '2-digit' },
    'sv-SE',
  ).split('-')
  const v: Record<string, string> = {
    text: p.text,
    time,
    weekday: week,
    date: displayDate(date, p.timezone, { year: 'numeric', month: 'short', day: 'numeric' }),
    year,
    month,
    day,
    hour: time.split(':')[0],
    minute: time.split(':')[1] || '',
    cpu: s ? s.cpu + '%' : '—',
    memory: s ? s.memory + '%' : '—',
    down: s ? formatBytes(s.down, true) : '—',
    up: s ? formatBytes(s.up, true) : '—',
    remaining: String(leftDays(p.target, date)),
  }
  return (line: string) => line.replace(/\{\{([a-z]+)\}\}/g, (_, k) => v[k] ?? '')
}
export function useCalendar() {
  const offset = ref(0)
  const days = computed(() => {
    const d = now.value,
      month = new Date(d.getFullYear(), d.getMonth() + offset.value, 1)
    const first = (month.getDay() + 6) % 7
    const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return {
      label: displayDate(month, '', { year: 'numeric', month: 'long' }),
      cells: Array.from({ length: Math.ceil((n + first) / 7) * 7 }, (_, i) => {
        const day = i - first + 1
        return { label: day > 0 && day <= n ? day : '', active: offset.value === 0 && day === d.getDate() }
      }),
    }
  })
  return { offset, days }
}
