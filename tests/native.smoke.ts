// Local smoke builds only. No permission prompts. Default and matrix runs never
// write native desktop positions. Only recovery.native uses disposable fixtures.
import { api, surface } from '../src/bridge'
import {
  loaded,
  loadError,
  scene,
  workspace,
  screen,
  select,
  selected,
  add,
  patch,
  undo,
  panels,
  applyDesktop,
  flush,
  stop,
  notice,
  goto,
  chooseScene,
  activeLive,
} from '../src/studio'
import { hydrate } from '../src/transfer'
import { organizedScene } from '../src/organizer'
import { sortedEntries } from '../src/model'
import { drag } from '../src/geometry'
import { nextTick } from 'vue'
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const check = (ok: unknown, label: string) => {
  if (!ok) throw Error(label)
}
const probe = (label: string) => api.storage('probe', label)
async function waitFor(f: () => unknown, label: string) {
  for (let i = 0; i < 80; i++) {
    if (f()) return
    await pause(80)
  }
  throw Error(label + ' ' + (loadError.value || notice.value?.msg || ''))
}
export async function run() {
  if (import.meta.env.VITE_STARTUP_QA === 'yes') {
    const startup = await import('./startup.native')
    return startup.run()
  }
  if (import.meta.env.VITE_PERF_QA === 'yes') {
    const perf = await import('./performance.native')
    return perf.run()
  }
  if (import.meta.env.VITE_MATRIX_QA === 'yes') {
    const suite = await import('./matrix.native')
    return suite.run()
  }
  if (import.meta.env.VITE_RECOVERY_QA === 'yes') {
    const { runRecovery } = await import('./recovery.native')
    return runRecovery()
  }
  try {
    await probe('mounted')
    if (surface) {
      await waitFor(() => document.querySelectorAll('.surface .box-panel').length === 4, 'desktop panels')
      await waitFor(() => document.querySelectorAll('.surface .entry').length, 'desktop apps')
      const el = document.querySelector<HTMLElement>('.surface .box-panel')!
      await probe('desktop rendered ' + [innerWidth, innerHeight, el.offsetWidth, el.offsetHeight].join('x'))
      // Exercise the native message boundary with the computed end of a drag.
      // Pointer capture and cancellation are tested separately in surface.e2e.ts.
      const tile = document.querySelector<HTMLElement>('.surface .type-clock')!
      const left = tile.offsetLeft,
        top = tile.offsetTop
      const size = { width: innerWidth, height: innerHeight }
      const clock = {
        x: left / innerWidth,
        y: top / innerHeight,
        w: tile.offsetWidth / innerWidth,
        h: tile.offsetHeight / innerHeight,
      }
      const moved = drag(clock, -64, 32, 'move', size, 0, [])
      await api.patch({ type: 'patch', panel: tile.dataset.panel!, patch: moved })
      await waitFor(
        () => Math.abs(tile.offsetLeft - (left - 64)) <= 1 && Math.abs(tile.offsetTop - (top + 32)) <= 1,
        'desktop position echo',
      )
      await probe(
        'desktop position round trip passed ' + [left, top, tile.offsetLeft, tile.offsetTop].join(', '),
      )
      const input = el.querySelector<HTMLButtonElement>('[title="收起"]')!
      input.click()
      await waitFor(() => document.querySelector('.fold'), 'desktop action')
      await probe('interaction sent')
      await waitFor(() => document.querySelector('.type-note'), 'editor to desktop')
      await api.patch({ type: 'notify', patch: { message: 'refresh received' } })
      return
    }
    await waitFor(() => loaded.value, 'startup')
    await probe(
      'boot ' + [screen.value.width, screen.value.height, workspace.value.scenes.length].join(' x '),
    )
    await waitFor(() => document.querySelector('.entry'), 'app pins')
    await waitFor(() => document.querySelector('.entry img'), 'native icons')
    await probe('local icons loaded')
    const { folder, wall } = await api.storage<{ folder: string; wall: string }>('fixture')
    const files = await api.files(folder, [])
    check(files.count === 7, 'hidden filtering')
    const organized = organizedScene({
      source: folder,
      title: 'Smoke',
      theme: scene.value.theme,
      monitor: 'main',
      sort: 'name',
      wallpaper: false,
      portrait: false,
    })
    const byGroup = organized.layouts.main.panels.map((p) => sortedEntries(files.items, p).length)
    check(byGroup.join(',') === '1,1,1,1,1,2', 'file classifications ' + byGroup)
    const code = await api.file<string>(folder, 'test.RS', 'pin')
    const smaller = await api.files('pins', [code])
    check(smaller.items[0]?.kind === 'code', 'new shortcut')
    const image = await api.file<string>(folder, 'tiny.png', 'preview')
    check(image.startsWith('data:image/png;base64,') && image === (await api.image(wall)), 'SQLite image')
    await probe('folder mapping, rules, references and images passed')
    const value = add('note')!
    patch(value, { text: 'desk-smoke-note' })
    await nextTick()
    check(document.querySelector('textarea')?.value === 'desk-smoke-note', 'notes')
    undo()
    check(!selected.value?.text, 'undo')
    undo()
    check(panels.value.length === 4, 'undo add')
    select('')
    const home = scene.value.id
    chooseScene(workspace.value.scenes[1].id)
    const n = add('note')!
    patch(n, { text: 'isolated' })
    chooseScene(home)
    await flush()
    const saved = hydrate(JSON.parse(await api.storage<string>('read')))
    check(
      saved.active === home && saved.scenes[1].layouts.main.panels.at(-1)?.text === 'isolated',
      'SQLite round trip',
    )
    const history = await api.storage<[number, number, number][]>('history')
    const original = await api.storage<string>('revision', '', history[history.length - 1][0])
    check(!original.includes('isolated'), 'history lookup')
    await probe('undo, revision and SQLite passed')
    for (const page of ['themes', 'library', 'system', 'preferences', 'design'] as const) {
      goto(page)
      await nextTick()
      check(document.querySelector('.workspace')?.textContent?.length, 'page ' + page)
      await pause(90)
      if (notice.value?.error) throw Error(notice.value.msg)
    }
    const stats = await api.stats()
    check(stats.total > 0, 'memory')
    await probe('navigation and metrics passed')
    const { x: beforeX, y: beforeY } = panels.value.find((p) => p.kind === 'clock')!
    await applyDesktop(true)
    await waitFor(() => panels.value[0].collapsed, 'desktop to editor patch')
    const { x, y } = panels.value.find((p) => p.kind === 'clock')!
    check(x < beforeX && y > beforeY, 'desktop position commit')
    await flush()
    const persisted = hydrate(JSON.parse(await api.storage<string>('read')))
    const latest = persisted.scenes.find((s) => s.id === home)!.layouts.main.panels
    const savedClock = latest.find((p) => p.kind === 'clock')!
    check(savedClock.x === x && savedClock.y === y, 'persisted position')
    await probe('desktop and SQLite positions matched ' + [x, y].join(', '))
    add('note')
    await waitFor(() => notice.value?.msg === 'refresh received', 'desktop refresh')
    await probe('two-way updates passed')
    check(activeLive.value === home, 'live binding')
    await stop()
    check(!activeLive.value, 'stop surface')
    await flush()
    await probe('PASS')
  } catch (e) {
    await probe('FAIL ' + String(e) + ' ' + (e instanceof Error ? e.stack?.slice(0, 280) : ''))
  }
  if (!surface) await api.app('exit')
}
