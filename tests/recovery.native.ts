// Compiled only with VITE_SMOKE=yes and VITE_RECOVERY_QA=yes.
// The controller owns test windows across restarts and removes its own disposable icons.
import { nextTick } from 'vue'
import { api, surface } from '../src/bridge'
import {
  workspace,
  loaded,
  loadError,
  scene,
  screen,
  installScene,
  flush,
  goto,
  activeLive,
  applyDesktop,
  stop,
  notice,
  applyWindows,
  applyIcons,
  originalDesktop,
  restoring,
  backupBusy,
  outstanding,
  prefs,
  hotkeyIssues,
  restoreVersion,
} from '../src/studio'
import { makeScene } from '../src/themes'
import { type IconPoint, type WindowInfo, type Placement } from '../src/model'
import { recoveryCases } from './recovery.cases'
let savedIcons: IconPoint[] = [],
  savedWindows: WindowInfo[] = []
type Context = { round: number; pid: number; icons: number; sx: number; sy: number }
let env: Context
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
const probe = (msg: string) => api.storage('probe', msg)
const check = (ok: unknown, label: string) => {
  if (!ok) throw Error(label)
}
const until = async (fn: () => unknown | Promise<unknown>, label: string, ms = 8500) => {
  const start = performance.now()
  while (!(await fn())) {
    if (document.querySelector('.systems .msgbar.fail')) throw Error('System panel rejected ' + label)
    if (performance.now() - start > ms) throw Error('Timeout ' + label)
    await wait(115)
  }
}
function button(label: string) {
  const b = [
    ...document.querySelectorAll<HTMLButtonElement>('.systems button, .query button, .prefs button'),
  ].find((el) => el.textContent?.trim() === label)
  if (!b) throw Error('button missing: ' + label)
  return b
}
async function click(label: string) {
  await nextTick()
  await until(() => !button(label).disabled, label)
  button(label).click()
  await nextTick()
}
const iconId = (v: IconPoint) => /\\Desktop\\DeskScene-QA-71461-[AB]\.txt$/i.test(v.id)
const owned = (a: IconPoint[]) => a.filter(iconId).sort((a, b) => a.id.localeCompare(b.id))
const positions = (a: IconPoint[]) => a.map((p) => p.x + ',' + p.y).join(' / ')
const equalIcons = (a: IconPoint[], b: IconPoint[]) =>
  a.length === b.length && a.every((v) => b.some((w) => v.id === w.id && v.x === w.x && v.y === w.y))
const ownedWins = async () =>
  (await api.windows(false))
    .filter(
      (w) =>
        w.app.toLowerCase() === 'dsorigin.exe' &&
        w.id.endsWith(':' + env.pid) &&
        /^DeskScene Restore QA [AB] 71461$/.test(w.title),
    )
    .sort((a, b) => a.title.localeCompare(b.title))
function sameWins(a: WindowInfo[], b: WindowInfo[]) {
  return (
    a.length === b.length &&
    a.every((v) =>
      b.some(
        (w) =>
          v.id === w.id &&
          v.key === w.key &&
          !!v.maximized === !!w.maximized &&
          w.frame.x === v.frame.x &&
          w.frame.y === v.frame.y &&
          w.frame.w === v.frame.w &&
          w.frame.h === v.frame.h,
      ),
    )
  )
}
const frames = (a: WindowInfo[]) =>
  a
    .map((w) => [w.frame.x, w.frame.y, w.frame.w, w.frame.h, w.maximized ? 'max' : 'normal'].join(','))
    .join(' / ')

const ownIcons = async () => owned(await api.icons())
function destinations(points: IconPoint[], mode: number) {
  const dx = env.sx > 39 && env.sx < 170 ? env.sx : 80,
    dy = env.sy > 39 && env.sy < 180 ? env.sy : 90
  const base = owned(points)
  check(base.length === 2, 'scope icon IDs')
  const targets: IconPoint[] = []
  for (const pt of base) {
    const choices: IconPoint[] = []
    for (let i = -18; i <= 18; i++)
      for (let j = -18; j <= 18; j++) {
        const x = pt.x + i * dx,
          y = pt.y + j * dy
        if (x < 80 || x > screen.value.width - 100 || y < 66 || y > screen.value.height - 115) continue
        const items = [...points, ...targets, ...savedIcons]
        if (items.some((p) => Math.abs(x - p.x) < dx * 1.43 && Math.abs(y - p.y) < dy * 1.43)) continue
        choices.push({ id: pt.id, x, y })
      }
    choices.sort((a, b) => (mode === 0 ? b.x - a.x || b.y - a.y : a.y - b.y || a.x - b.x))
    check(choices.length, 'visible unoccupied destination')
    targets.push(choices[0])
  }
  return targets
}
async function moveTemp(mode: number) {
  const all = await api.icons()
  const base = owned(all),
    next = destinations(all, mode)
  check(next.every(iconId) && next.length === 2, 'only QA targets')
  await applyIcons(next, all)
  await until(async () => {
    const v = await ownIcons()
    return v.length === 2 && v.every((p) => !base.some((b) => b.id === p.id && b.x === p.x && b.y === p.y))
  }, 'icon move')
  await wait(450)
  const result = await ownIcons()
  check(
    equalIcons(
      all.filter((v) => !iconId(v)),
      (await api.icons()).filter((v) => !iconId(v)),
    ),
    'non-QA icon moved',
  )
  check(equalIcons(workspace.value.iconUndo?.points || [], base), 'icon backup not original')
  await probe(
    'Explorer repositioned icons ' + positions(base) + ' -> ' + positions(result) + ' (only QA icons)',
  )
  return result
}

async function showOverlay() {
  await applyDesktop(true)
  await until(() => notice.value?.msg === 'QA desktop mounted', 'desktop mount', 14000)
  check(activeLive.value === scene.value.id, 'live active')
  await wait(450)
}

const toggle = () => document.querySelector<HTMLInputElement>('.originals input[type=checkbox]')!
async function setAuto(value: boolean) {
  goto('preferences')
  await nextTick()
  await until(() => toggle() && !toggle().disabled, 'toggle controls')
  if (toggle().checked !== value) toggle().click()
  await until(
    () => !backupBusy.value && originalDesktop.value?.auto === value && toggle().checked === value,
    'toggle persistence',
  )
  await probe('preference auto=' + value)
}
async function original() {
  const raw = await api.storage<[number, string]>('original')
  const v = JSON.parse(raw[1]) as {
    firstAt: number
    icons: { items: { position: IconPoint }[]; pending: number[] }
    windows: { items: { position: WindowInfo }[]; pending: number[] }
  }
  check(v.icons && v.windows && !!v.firstAt, 'both backups')
  check(
    v.windows.items.every((item) => item.position.title === ''),
    'title privacy',
  )
  const ws = v.windows.items.map((item) => item.position).filter((w) => w.id.endsWith(':' + env.pid))
  check(ws.length === 2 && ws.every((w) => w.instance && w.instance !== '0'), 'two process tokens')
  const icons = owned(v.icons.items.map((item) => item.position))
  check(icons.length === 2, 'two reserved icons')
  const normal = ws.find((w) => !w.maximized),
    zoom = ws.find((w) => w.maximized)
  check(normal?.frame.x === 77 && zoom?.frame.x === 475, 'first geometry')
  check(
    v.icons.pending.every((i) => iconId(v.icons.items[i].position)) &&
      v.windows.pending.every((i) => ws.some((w) => w.id === v.windows.items[i].position.id)),
    'targets limited to fixtures',
  )
  return { at: v.firstAt, icons, wins: ws }
}
async function arranged(mode: number) {
  const wins = await ownedWins()
  check(wins.length === 2, 'fixtures')
  const plan: Placement[] = wins.map((w, i) => ({
    app: w.app,
    key: w.key,
    targetId: w.id,
    ordinal: i,
    slot: { x: i === 0 ? 0.02 : 0.52, y: mode === 0 ? 0.09 : 0.22, w: 0.45, h: mode === 0 ? 0.68 : 0.55 },
    exact: true,
    monitor: 'main',
    maximized: false,
  }))
  check((await applyWindows(plan, false)) === 2, 'place two windows')
  await until(async () => {
    const now = await ownedWins()
    return (
      now.length === 2 &&
      now.every((w) => !w.maximized && w.frame.y === (mode === 0 ? 65 : 158)) &&
      now[0].frame.x === 20 &&
      now[1].frame.x === 532
    )
  }, 'split windows')
  const undo = JSON.stringify(workspace.value.windowUndo)
  check((await applyWindows(plan, false)) === 0, 'identical layout skipped')
  check(undo === JSON.stringify(workspace.value.windowUndo), 'preserved window undo')
  await probe('window placement ' + frames(await ownedWins()) + ', repeat skipped and undo retained')
  await moveTemp(mode)
  await flush()
  check(outstanding.value === 4, 'pending scope=' + outstanding.value)
  const v = await original()
  check(equalIcons(v.icons, savedIcons) && sameWins(v.wins, savedWindows), 'first positions do not drift')
}
async function verifyRestored(auto: boolean) {
  await until(
    async () =>
      !restoring.value &&
      !activeLive.value &&
      !outstanding.value &&
      equalIcons(await ownIcons(), savedIcons) &&
      sameWins(await ownedWins(), savedWindows),
    'verified desktop',
  )
  const r = originalDesktop.value!.last
  check(
    r?.auto === auto && r.windows === 2 && r.icons === 2 && r.remaining === 0,
    'independent restored counters',
  )
  await probe(
    'verified auto=' +
      auto +
      ' original icons=' +
      positions(await ownIcons()) +
      ' windows=' +
      frames(await ownedWins()) +
      ' remaining=0',
  )
}
function selectRail() {
  const el = document.querySelector<HTMLButtonElement>('.original-link')
  check(el && !el.disabled, 'rail restore')
  el!.click()
}
async function exitButton() {
  await nextTick()
  const el = document.querySelector<HTMLButtonElement>('[title="退出 DeskScene"]')
  check(el, 'exit button')
  el!.click()
}
async function smoke() {
  await until(() => loaded.value || loadError.value, 'load')
  check(loaded.value, 'startup')
  env = await api.storage<Context>('recovery-fixture')
  check(
    env.pid > 1 && env.round >= 0 && env.round <= 5 && env.icons === 2,
    'dedicated Windows QA controller required',
  )
  await until(() => !!originalDesktop.value && !backupBusy.value, 'first backup')
  const originalData = await original()
  savedIcons = originalData.icons
  savedWindows = originalData.wins
  const wins = await ownedWins(),
    icons = await api.icons()
  check(wins.length === 2 && owned(icons).length === 2, 'temporary fixtures')
  check(!hotkeyIssues.value.length, 'no QA hotkeys')
  await probe(
    'round=' +
      env.round +
      ' backup-at=' +
      originalData.at +
      ' auto=' +
      originalDesktop.value!.auto +
      ' pending=' +
      outstanding.value +
      ' actual windows=' +
      frames(wins) +
      ' icons=' +
      positions(owned(icons)),
  )
  if (env.round === 0) {
    check(!originalDesktop.value!.auto && !outstanding.value, 'default off')
    check(equalIcons(owned(icons), savedIcons) && sameWins(wins, savedWindows), 'first baseline')
    for (const [name, f] of Object.entries(recoveryCases)) {
      try {
        await f()
      } catch {
        throw Error('deterministic case ' + name)
      }
    }
    await probe('recovery model checks=' + Object.keys(recoveryCases).length + ' passed')
    installScene(makeScene('friends', 'Original desktop QA'))
    await showOverlay()
    await stop()
    await wait(300)
    check(
      !activeLive.value && sameWins(wins, await ownedWins()) && equalIcons(icons, await api.icons()),
      'stop without native actions',
    )
    await showOverlay()
    await probe('default layer only, no original changes')
    await exitButton()
  } else if (env.round === 1) {
    check(!originalDesktop.value!.auto && !outstanding.value, 'still off')
    await arranged(0)
    await arranged(1)
    for (let i = 0; i < 15; i++) {
      scene.value.name = 'QA ' + i
      await flush()
    }
    const history = await api.storage<[number, number, number][]>('history')
    check(history.length === 12, 'history limit')
    const changing = restoreVersion(history[3][0])
    await until(() => !!document.querySelector('.query button[type=submit]'), 'workspace prompt')
    ;(document.querySelector('.query button[type=submit]') as HTMLButtonElement).click()
    await changing
    check(
      outstanding.value === 4 && (await original()).at === originalData.at,
      'independent from version history',
    )
    await showOverlay()
    await probe('15 saves, history rollback and two successive rearrangements, exit default off')
    await exitButton()
  } else if (env.round === 2) {
    check(
      outstanding.value === 4 && !sameWins(wins, savedWindows) && !equalIcons(owned(icons), savedIcons),
      'off left the manual positions alone',
    )
    await showOverlay()
    const railY = () => document.querySelector('.original-link')!.getBoundingClientRect().top
    const buttonY = railY()
    selectRail()
    await verifyRestored(false)
    await nextTick()
    check(railY() === buttonY, 'restore control stayed in place')
    await probe('restore button stable at y=' + buttonY)
    await setAuto(true)
    await probe('one click verified, persisted opt-in')
    await wait(1300)
    await exitButton()
  } else if (env.round === 3) {
    check(originalDesktop.value?.auto && outstanding.value === 0, 'persisted auto')
    await arranged(0)
    await showOverlay()
    goto('preferences')
    await nextTick()
    await probe('preferences exit with changes')
    await click('保存并退出')
  } else if (env.round === 4) {
    await verifyRestored(true)
    await arranged(0)
    await showOverlay()
    check(prefs.value.keep, 'tray configured')
    await api.storage('recovery-fixture', 'close')
    await until(async () => !(await api.storage<boolean>('recovery-fixture', 'visible')), 'resident hides')
    check(
      outstanding.value === 4 &&
        !!activeLive.value &&
        !sameWins(savedWindows, await ownedWins()) &&
        !equalIcons(savedIcons, await ownIcons()),
      'closing to tray left positions',
    )
    await probe('resident close kept overlay and manual layout, sending tray quit')
    await api.storage('recovery-fixture', 'quit')
  } else {
    await verifyRestored(true)
    await setAuto(false)
    await arranged(0)
    await showOverlay()
    goto('preferences')
    await click('一键恢复原始桌面')
    await verifyRestored(false)
    await arranged(0)
    await showOverlay()
    await api.storage('recovery-fixture', 'original')
    await verifyRestored(false)
    await probe('preferences and tray manual restoration, safe with automatic restore disabled')
    check(!originalDesktop.value?.auto, 'disabled')
    await arranged(1)
    goto('preferences')
    await probe('fixture minimize B')
    await until(async () => (await ownedWins()).length === 1, 'one minimized window')
    await click('一键恢复原始桌面')
    await until(() => !restoring.value && outstanding.value === 1, 'exactly one deferred')
    const result = originalDesktop.value!.last!
    check(
      result?.icons === 2 &&
        result.windows === 1 &&
        result.remaining === 1 &&
        result.issues.includes('missing'),
      'partial counts',
    )
    check(equalIcons(await ownIcons(), savedIcons), 'partial icons verified')
    check(
      document.querySelector('.originals .unresolved')?.textContent?.includes('最小化'),
      'guidance visible',
    )
    await probe('fixture unminimize B')
    await until(async () => (await ownedWins()).length === 2, 'unminimized')
    await click('一键恢复原始桌面')
    await until(() => !restoring.value && outstanding.value === 0, 'retry complete')
    const retried = originalDesktop.value!.last!
    check(
      retried?.icons === 0 &&
        retried.windows === 1 &&
        !retried.remaining &&
        sameWins(await ownedWins(), savedWindows),
      'retried only the missing window',
    )
    await probe('partial recovery 3 of 4, unminimized window restored by retry, remaining=0')
    check(equalIcons(icons, await api.icons()), 'all icon positions unchanged')
    await probe('PASS')
    await exitButton()
  }
}
export async function runRecovery() {
  if (surface) {
    try {
      await until(
        () =>
          document.querySelectorAll('.surface .box-panel').length === 6 &&
          document.querySelectorAll('.surface .companion').length === 3,
        'live friends',
      )
      await probe('visible six panels and three companions')
      await api.patch({ type: 'notify', patch: { message: 'QA desktop mounted' } })
    } catch (e) {
      await probe('FAIL overlay ' + String(e))
    }
    return
  }
  try {
    await smoke()
  } catch (e) {
    await probe('FAIL ' + String(e) + ' ' + (e instanceof Error ? e.stack?.slice(0, 210) : ''))
    await api.app('exit')
  }
}
