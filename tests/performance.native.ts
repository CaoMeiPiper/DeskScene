// Instrument only the separate smoke build. No global keys or OS placements.
import { nextTick } from 'vue'
import { api, surface } from '../src/bridge'
import {
  loaded,
  loadError,
  addScene,
  current,
  scene,
  applyDesktop,
  launchWorkspace,
  stop,
  flush,
  activeLive,
  notice,
  prefs,
} from '../src/studio'

const delay = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
const note = (s: string) => api.storage('probe', String(Date.now()) + ' ' + s)
function check(ok: unknown, name: string) {
  if (!ok) throw Error(name)
}
async function until(test: () => unknown, name: string, timeout = 12000) {
  const end = Date.now() + timeout
  while (!test() && Date.now() < end) await delay(75)
  check(test(), name)
}
const counts = () =>
  [
    document.querySelectorAll('.box-panel').length,
    document.querySelectorAll('.companion').length,
    document.hidden ? 1 : 0,
    document.getAnimations().filter((a) => a.playState === 'running').length,
  ].join(' ')
const channel = new BroadcastChannel('deskscene-native-perf')
const phase = async (name: string, seconds: number) => {
  await note('start ' + name + ' ' + counts())
  channel.postMessage(name)
  await delay(seconds * 1000)
  await note('stop ' + name + ' ' + counts())
}
async function observe() {
  await until(() => document.querySelectorAll('.surface .box-panel').length === 6, 'six panels')
  await until(() => document.querySelectorAll('.surface .companion').length === 3, 'three pets')
  const cast = document.querySelector<HTMLElement>('.surface .companions')!
  let arcs = 0,
    legs = 0,
    visits = 0,
    rests = 0,
    trip = false,
    last = ''
  const observer = new MutationObserver(() => {
    const kind = cast.dataset.trip || ''
    if (kind === 'leap' && last !== kind) arcs++
    if (kind === 'walk' && last !== kind) legs++
    if (kind && !trip) {
      visits++
      trip = true
      void note('outing-start ' + visits)
    }
    if (!kind && trip) {
      rests++
      trip = false
      void note('outing-end ' + rests)
    }
    last = kind
  })
  observer.observe(cast, { attributes: true, attributeFilter: ['data-trip'] })
  const record = () => [visits, rests, arcs, legs].join(' ')
  channel.onmessage = async (e) => {
    if (e.data === 'check') {
      const pet = document.querySelector<HTMLButtonElement>('[data-pet=cat] .pet-touch')
      if (!pet) {
        await note('FAIL offline cat')
        return
      }
      pet.click()
      await nextTick()
      const mood = document.querySelector('[data-pet=cat] .friend-art')?.getAttribute('data-mood')
      await note('feedback ' + mood + ' ' + record())
      await api.patch({ type: 'notify', patch: { message: 'perf-ping' } })
    } else {
      await delay(650)
      await note('surface ' + String(e.data) + ' ' + counts() + ' trips ' + record())
    }
  }
  await note('mounted ' + counts())
  await delay(1500)
  const material = document.querySelector<HTMLElement>('.surface .glass-body')!
  const samples = document.querySelectorAll('.surface .glass-sampled').length
  await note('glass ' + samples + ' / 6 · ' + getComputedStyle(material).backdropFilter)
}
async function profile() {
  await until(() => loaded.value || loadError.value, 'boot')
  check(loaded.value && prefs.value.keep, 'storage')
  const quiet =
    import.meta.env.VITE_STRESS_QA === 'yes' && (await api.storage<boolean>('recovery-fixture', 'login'))
  if (quiet) {
    await delay(1250)
    check(
      !activeLive.value && document.hidden && !(await api.storage('recovery-fixture', 'visible')),
      'unexpected login reveal',
    )
    await phase('login-tray', 80)
    check(
      !activeLive.value && document.hidden && !(await api.storage('recovery-fixture', 'visible')),
      'login did not stay hidden',
    )
  }
  addScene('prism', '浮光看板')
  addScene('terraces', '林间踏石')
  addScene('friends', '伙伴时光')
  await delay(1250)
  const pets = current.value.pets!
  check(
    pets && pets.enabled && pets.roam && pets.members.length === 3 && current.value.panels.length === 6,
    'fixture',
  )
  check(scene.value.icons === 'off' && !scene.value.windows.length, 'no native positions')
  await flush()
  if (import.meta.env.VITE_STRESS_QA === 'yes') {
    if (quiet) {
      prefs.value.restore = true
      prefs.value.launchScene = scene.value.id
      await launchWorkspace()
      check(
        document.hidden && !(await api.storage('recovery-fixture', 'visible')),
        'unexpected silent overlay reveal',
      )
    } else {
      await applyDesktop(true)
      await api.app('hide')
    }
    check(activeLive.value, 'desktop for soak')
    await phase('long-roaming', 300)
    channel.postMessage('check')
    await until(() => notice.value?.msg === 'perf-ping', 'patch after five minutes')
    await stop()
    await phase('long-tray-before', 65)
    for (let i = 1; i <= 10; i++) {
      const start = Date.now()
      await api.app('show')
      await until(
        () => !document.hidden && document.querySelectorAll('.companion').length === 3,
        'resume during soak',
      )
      await note('visible ' + i + ' ' + (Date.now() - start) + ' ' + counts())
      await delay(850)
      await applyDesktop(true)
      check(activeLive.value, 'reopen desktop')
      await api.app('hide')
      await delay(4500)
      await stop()
      await phase('cycle-' + i, 11)
    }
    await phase('long-tray-after', 80)
    await api.app('show')
    await until(() => !document.hidden && document.querySelectorAll('.companion').length === 3, 'end soak')
    await note('PASS ' + counts())
    return
  }
  if (import.meta.env.VITE_IDLE_QA === 'yes') {
    for (const [index, pause] of [75, 25, 25].entries()) {
      await applyDesktop(true)
      check(activeLive.value, 'start desktop')
      await api.app('hide')
      await delay(8500)
      await stop()
      await phase('tray-pets-' + (index + 1), pause)
      await api.app('show')
      await until(
        () => !document.hidden && document.querySelectorAll('.companion').length === 3,
        'resume pets',
      )
      check(await api.storage('recovery-fixture', 'visible'), 'show pets')
      await delay(1500)
      await note('resumed ' + (index + 1) + ' ' + counts())
    }
    await note('PASS ' + counts())
    return
  }
  await phase('editor', 29)
  await applyDesktop(true)
  check(activeLive.value, 'overlay')
  await api.app('hide')
  await phase('roaming', 98)
  pets.roam = false
  await flush()
  await delay(2250)
  await phase('resting', 36)
  channel.postMessage('check')
  await until(() => notice.value?.msg === 'perf-ping', 'hidden patch')
  await note('ping-ok')
  pets.enabled = false
  await flush()
  await delay(2200)
  await phase('widgets', 32)
  await stop()
  await phase('tray', 42)
  await api.app('show')
  await until(() => !document.hidden && document.querySelectorAll('.box-panel').length === 6, 'resume')
  check(await api.storage('recovery-fixture', 'visible'), 'shown')
  pets.enabled = true
  pets.roam = true
  await nextTick()
  await delay(950)
  await note('reopened ' + counts())
  await api.storage('recovery-fixture', 'close')
  await delay(2250)
  check(!(await api.storage('recovery-fixture', 'visible')), 'close to tray')
  await note('closed ' + counts())
  await api.app('show')
  await until(
    () => !document.hidden && document.querySelectorAll('.companion').length === 3,
    'restore 3 pets',
  )
  await note('PASS ' + counts())
}
export async function run() {
  try {
    if (surface) {
      await observe()
      return
    }
    await profile()
  } catch (error) {
    await note('FAIL ' + String(error))
  } finally {
    if (!surface) await api.app('exit')
  }
}
