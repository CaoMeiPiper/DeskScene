// Windows only. The smoke target uses a volatile per-process test key that
// is never consulted by Windows at login. No user login item is opened.
import { nextTick } from 'vue'
import { api, surface } from '../src/bridge'
import {
  activeLive,
  addScene,
  applyDesktop,
  chooseScene,
  deleteScene,
  promptState,
  flush,
  goto,
  launchWorkspace,
  loaded,
  loadError,
  prefs,
  scene,
  stop,
  workspace,
} from '../src/studio'
import { hydrate } from '../src/transfer'

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const probe = (s: string) => api.storage('probe', s)
const visible = () => api.storage<boolean>('recovery-fixture', 'visible')
function check(ok: unknown, detail: string) {
  if (!ok) throw Error(detail)
}
async function until(f: () => boolean, detail: string) {
  const t = performance.now()
  while (!f()) {
    if (loadError.value || performance.now() - t > 11000) throw Error(detail + ' ' + loadError.value)
    await delay(100)
  }
}
const field = (s: string) =>
  document.querySelector<HTMLInputElement>('.startup input[aria-label="' + s + '"]')!
async function exercise() {
  const login = await api.storage<boolean>('recovery-fixture', 'login')
  await until(() => loaded.value, 'workspace did not load')
  await delay(1200)
  check((await visible()) === !login, 'wrong initial visibility')
  check(document.hidden === login, 'wrong initial webview state')
  check(!activeLive.value && !prefs.value.restore && prefs.value.loginQuiet, 'unexpected startup defaults')
  await probe(login ? 'quiet login hidden' : 'manual launch visible')
  if (login) await api.app('show')
  await until(() => !document.hidden, 'show failed')
  check(await visible(), 'main hidden after show')
  goto('preferences')
  await nextTick()
  const toggle = () => field('开机自动启动')
  const quiet = () => field('静默启动')
  await until(() => !!toggle() && !toggle().disabled, 'read login item')
  check(!toggle().checked && quiet().disabled && (await api.login()) === 'off', 'initial registration')
  toggle().click()
  await until(() => toggle().checked && !toggle().disabled && !quiet().disabled, 'register')
  check((await api.login()) === 'on' && (await api.login('enable')) === 'on', 'idempotent enable')
  quiet().click()
  await nextTick()
  check(!prefs.value.loginQuiet, 'disable quiet')
  await flush()
  check(!hydrate(JSON.parse(await api.storage<string>('read'))).prefs.loginQuiet, 'quiet persistence')
  quiet().click()
  field('启动时显示桌面组件').click()
  await nextTick()
  const choice = document.querySelector<HTMLSelectElement>('.startup select')!
  const target = workspace.value.scenes[1].id
  check(choice.options.length === workspace.value.scenes.length + 1 && choice.value === '', 'scene list')
  choice.value = target
  choice.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  await flush()
  const saved = hydrate(JSON.parse(await api.storage<string>('read')))
  check(
    saved.prefs.loginQuiet && saved.prefs.launchScene === target && saved.prefs.restore,
    'startup settings not saved',
  )
  check(!activeLive.value && scene.value.id !== target, 'settings applied prematurely')
  const summary = () => document.querySelector('[data-launch-summary]')?.textContent
  check(summary()?.includes(workspace.value.scenes[1].name) && summary()?.includes('托盘'), 'summary target')
  await probe('isolated enable and persistence passed')
  await delay(9500)
  await api.login('disable')
  window.dispatchEvent(new Event('focus'))
  await until(() => !toggle().checked && !toggle().disabled && quiet().disabled, 'focus refresh')
  check(summary()?.includes('手动'), 'manual summary')
  toggle().click()
  await until(() => toggle().checked && !toggle().disabled, 're-enable')
  toggle().click()
  await until(() => !toggle().checked && !toggle().disabled, 'disable')
  check((await api.login()) === 'off' && (await api.login('disable')) === 'off', 'idempotent disable')
  check(await api.storage<boolean>('recovery-fixture', 'login-conflict'), 'conflict protection')
  await probe('isolated off, refresh, conflict protection passed')
  await api.app('hide')
  await until(() => document.hidden, 'quiet overlay setup')
  await launchWorkspace()
  check(activeLive.value === target && scene.value.id === target && !(await visible()), 'quiet startup scene')
  await delay(1900)
  await stop()
  prefs.value.restore = false
  await launchWorkspace()
  check(!activeLive.value, 'disabled launch should not publish')
  await api.app('show')
  await until(() => !document.hidden, 'manual reveal')
  check(await visible(), 'manual reveal after quiet')
  await probe('selected scene, off and manual reopen passed')
}
// A controller can supply rounds 30 to 35 against one isolated database.
// Each pass is a fresh Windows process. No run writes the OS login record.
async function coldStart(pass: number) {
  const login = await api.storage<boolean>('recovery-fixture', 'login')
  await until(() => loaded.value, 'load saved workspace')
  await delay(1300)
  const first = () => workspace.value.scenes[0].id
  const friends = () => workspace.value.scenes.find((s) => s.name === '起航 · Cold')!.id
  const later = () => workspace.value.scenes[2].id
  check((await api.login()) === 'off', 'registry outside saved state')
  check(login === [31, 32, 33, 34].includes(pass), 'wrong launch mode')
  const hidden = [31, 34].includes(pass)
  check(document.hidden === hidden && (await visible()) === !hidden, 'cold start visibility ' + pass)
  if (pass === 30) {
    check(
      !activeLive.value &&
        prefs.value.loginQuiet &&
        !prefs.value.restore &&
        prefs.value.keep &&
        !prefs.value.hideEditor,
      'initial values',
    )
    addScene('friends', '起航 · Cold')
    chooseScene(first(), false)
    prefs.value.restore = true
    prefs.value.launchScene = friends()
    prefs.value.hideEditor = true
    check(!activeLive.value, 'setting a default did not apply the scene')
    await probe('cold fresh manual, pinned scene stored')
  } else if (pass === 31) {
    await until(() => activeLive.value === friends(), 'quiet pinned scene')
    check(
      scene.value.id === friends() && prefs.value.loginQuiet && prefs.value.hideEditor,
      'friends recovered',
    )
    await probe('cold pinned scene hidden, duplicate login permitted')
    // The test controller launches a second --login process while this one is hidden.
    await delay(3200)
    check(!(await visible()) && document.hidden, 'duplicate login stole focus')
    await probe('cold duplicate kept hidden, manual launch permitted')
    await until(() => !document.hidden, 'explicit second launch failed to reveal')
    check(await visible(), 'explicit second launch not visible')
    await stop()
    prefs.value.loginQuiet = false
    chooseScene(first(), false)
    await probe('cold second launch manual visible')
  } else if (pass === 32) {
    await until(() => activeLive.value === friends(), 'nonquiet pinned scene')
    check(scene.value.id === friends() && !prefs.value.loginQuiet && (await visible()), 'nonquiet launch')
    await stop()
    prefs.value.launchScene = ''
    chooseScene(later(), false)
    prefs.value.keep = false
    await probe('cold login visible, last scene stored, close quits')
  } else if (pass === 33) {
    await until(() => activeLive.value === later(), 'last scene restored')
    check(
      !prefs.value.keep &&
        !prefs.value.loginQuiet &&
        prefs.value.launchScene === '' &&
        prefs.value.hideEditor,
      'stored close and last settings',
    )
    await stop()
    await applyDesktop()
    await until(() => document.hidden, 'hide after manual apply')
    check(activeLive.value === later() && !(await visible()), 'hide on apply should preserve overlay')
    await api.app('show')
    await until(() => !document.hidden, 'manual re-open')
    await stop()
    prefs.value.keep = true
    prefs.value.loginQuiet = true
    prefs.value.restore = false
    prefs.value.launchScene = friends()
    await probe('cold last scene and auto-hide recovered')
  } else if (pass === 34) {
    check(
      prefs.value.keep && !prefs.value.restore && !activeLive.value && prefs.value.loginQuiet,
      'resident only',
    )
    await api.app('show')
    await until(() => !document.hidden, 'unhide resident')
    chooseScene(friends(), false)
    const removal = deleteScene()
    check(!!promptState.value, 'delete confirmation')
    promptState.value!.complete('yes')
    await removal
    check(prefs.value.launchScene === '' && scene.value.id === first(), 'fallback after deletion')
    await probe('cold tray only, deletion cleared target')
  } else if (pass === 35) {
    check(
      !prefs.value.restore &&
        prefs.value.loginQuiet &&
        !activeLive.value &&
        !prefs.value.launchScene &&
        scene.value.id === first(),
      'manual launch after cleanup',
    )
    check(!workspace.value.scenes.some((s) => s.name === '起航 · Cold'), 'removed scene came back')
    await probe('cold manually opened, no scene or registry residue')
  } else throw Error('unexpected cold test pass')
  await flush()
  await delay(500)
  await probe('PASS cold ' + pass)
  if (pass === 32) {
    await api.storage('recovery-fixture', 'close')
    await delay(4200)
    throw Error('disabled keep failed to quit')
  }
}
export async function run() {
  if (surface) {
    try {
      await api.login()
      await probe('FAIL desktop surface should not manage login')
    } catch {
      await probe('surface denied')
    }
    return
  }
  try {
    const fixture = await api.storage<{ round: number }>('recovery-fixture')
    if (fixture.round >= 30) await coldStart(fixture.round)
    else {
      await exercise()
      await probe('PASS')
    }
  } catch (e) {
    await probe('FAIL ' + String(e))
  } finally {
    await api.login('disable').catch(() => {})
    await api.app('exit')
  }
}
