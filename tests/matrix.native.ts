// Windows WebView2 regression entry point, only for the smoke build.
import { nextTick } from 'vue'
import { api, surface } from '../src/bridge'
import {
  workspace,
  current,
  scene,
  panels,
  loaded,
  loadError,
  screen,
  notice,
  installScene,
  chooseScene,
  focus,
  gotoPreview,
  goto,
  pack,
  undo,
  patch,
  add,
  flush,
  applyDesktop,
  activeLive,
  stop,
  select,
  saveStatus,
} from '../src/studio'
import { templates, themes, makeScene, finishFor, builtins, finishNames } from '../src/themes'
import { clone, kindNames, type Kind } from '../src/model'
import { petDefaults } from '../src/pets/companions'
import { share, importScene, hydrate } from '../src/transfer'
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const probe = (s: string) => api.storage('probe', s)
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)]
function first(sel: string) {
  const x = all(sel)[0]
  if (!x) throw Error('Missing ' + sel)
  return x
}
function check(ok: unknown, label: string) {
  if (!ok) throw Error(label)
  if (notice.value?.error) throw Error('UI ' + notice.value.msg + ' at ' + label)
}
async function until(fn: () => unknown, label: string, ms = 5500) {
  const start = performance.now()
  while (!fn()) {
    if (performance.now() - start > ms)
      throw Error('Timeout ' + label + ' ' + (loadError.value || notice.value?.msg || ''))
    await pause(25)
  }
}
const click = async (sel: string) => {
  first(sel).click()
  await nextTick()
}
const cast = () => first('.companions').dataset
const mood = (id: string) => first('[data-pet=' + id + '] .friend-art').dataset.mood
const rectTest = (group: string) => {
  const canvas = first('.desktop-canvas')
  check(canvas.offsetWidth > 0 && canvas.offsetHeight > 0, group + ' visible canvas')
  for (const el of all('.desktop-canvas .box-panel, .desktop-canvas .companion')) {
    const id = el.dataset.panel || el.dataset.pet
    check(
      el.offsetWidth > 0 &&
        el.offsetHeight > 0 &&
        el.offsetLeft >= -1 &&
        el.offsetTop >= -1 &&
        el.offsetLeft + el.offsetWidth <= canvas.offsetWidth + 1 &&
        el.offsetTop + el.offsetHeight <= canvas.offsetHeight + 1,
      group +
        ' offscreen ' +
        id +
        ' ' +
        [
          el.offsetLeft,
          el.offsetTop,
          el.offsetWidth,
          el.offsetHeight,
          canvas.offsetWidth,
          canvas.offsetHeight,
        ].join(','),
    )
  }
}
async function cross() {
  check(templates.length === 14 && themes.length === 11, 'expected catalog')
  const home = scene.value.id
  let count = 0
  for (const tpl of templates) {
    const s = makeScene(tpl.id)
    const layout = s.layouts.main
    if (!layout.pets) layout.pets = petDefaults()
    layout.pets.roam = false
    installScene(s)
    await nextTick()
    await pause(100)
    for (const t of themes) {
      scene.value.theme = clone(t)
      await nextTick()
      await pause(45)
      const mark = tpl.id + '/' + t.id
      const canvas = first('.desktop-canvas')
      check(
        canvas.classList.contains('art-' + t.art) && canvas.classList.contains('finish-' + finishFor(t)),
        mark + ' art',
      )
      check(getComputedStyle(canvas).getPropertyValue('--blur').trim() === t.blur + 'px', mark + ' blur')
      check(all('.desktop-canvas .box-panel').length === layout.panels.length, mark + ' panel count')
      for (const p of layout.panels)
        check(all('[data-panel="' + p.id + '"].type-' + p.kind).length === 1, mark + ' ' + p.kind)
      check(all('.companions .companion').length === 3, mark + ' pets')
      check(all('.companions [data-charm="' + t.art + '"]').length === 3, mark + ' costumes')
      check(
        all('.companions .paint-pixel [shape-rendering=crispEdges]').length === (t.art === 'pixel' ? 3 : 0),
        mark + ' pixel',
      )
      const ids = all('.companions [id]').map((el) => el.id)
      check(ids.length === new Set(ids).size, mark + ' duplicate SVG IDs')
      rectTest(mark)
      count++
    }
    const imported = importScene(share(scene.value))
    check(
      imported.layouts.main.panels.length === layout.panels.length &&
        imported.layouts.main.pets?.members.length === 3,
      tpl.id + ' share',
    )
    await probe('matrix ' + tpl.id + ' themes=11 companions=3 widgets=' + layout.panels.length + ' share=ok')
  }
  check(count === 154, 'matrix')
  await probe('matrix total=' + count)
  chooseScene(home)
  await nextTick()
}
async function customization() {
  installScene(makeScene('friends'))
  goto('themes')
  await nextTick()
  const picks = all('.pick-theme')
  check(picks.length === themes.length, 'theme picker')
  for (const [i, t] of themes.entries()) {
    picks[i].click()
    await nextTick()
    check(
      scene.value.theme.id === t.id && picks[i].getAttribute('aria-pressed') === 'true',
      'theme click ' + t.id,
    )
  }
  const finishes = all('.finishes button')
  check(finishes.length === 4, 'finish controls')
  for (const idx of [1, 2, 3, 0]) {
    finishes[idx].click()
    await nextTick()
    const key = Object.keys(finishNames)[idx]
    check(
      scene.value.theme.finish === key && scene.value.theme.blur === [themes.at(-1)!.blur, 32, 24, 0][idx],
      'finish click ' + key,
    )
  }
  goto('design')
  await nextTick()
  for (const mode of ['grid', 'sides', 'rows', 'column', 'cascade', 'masonry'] as const) {
    const old = JSON.stringify(panels.value)
    pack(mode)
    await nextTick()
    const packed = JSON.stringify(panels.value)
    check(packed !== old, 'arrange ' + mode)
    rectTest(mode)
    undo()
    await nextTick()
    check(JSON.stringify(panels.value) === old, 'undo ' + mode)
    undo(true)
    await nextTick()
    check(JSON.stringify(panels.value) === packed, 'redo ' + mode)
    undo()
    await nextTick()
  }
  await probe('picker=11 finish=4 arrange=6 undo+redo=6')
  installScene(makeScene('blank'))
  for (const kind of Object.keys(kindNames) as Kind[]) {
    const p = add(kind, {}, kind === 'extension' ? builtins[0] : undefined)!
    await nextTick()
    check(first('.type-' + kind).dataset.panel === p.id, 'add ' + kind)
  }
  pack('grid')
  await nextTick()
  rectTest('all widgets')
  check(panels.value.length === 11, '11 widget types')
  const note = panels.value.find((p) => p.kind === 'note')!
  const field = first('.type-note textarea') as HTMLTextAreaElement
  field.value = 'matrix_private_note'
  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new FocusEvent('blur'))
  await nextTick()
  await until(() => note.text === 'matrix_private_note', 'note')
  patch(note, { locked: true, collapsed: true })
  await nextTick()
  check(all('.type-note.locked.fold').length === 1, 'note locked folded')
  const text = JSON.stringify(share(scene.value))
  check(
    !text.includes('matrix_private_note') && importScene(JSON.parse(text)).layouts.main.panels.length === 11,
    'private note',
  )
  let rejected = false
  try {
    importScene({ format: 'deskscene', version: 1, layouts: [{ panels: Array(49).fill({ kind: 'note' }) }] })
  } catch {
    rejected = true
  }
  check(rejected, 'oversized import')
  await flush()
  const stored = hydrate(JSON.parse(await api.storage<string>('read')))
  check(
    saveStatus.value === 'saved' &&
      stored.scenes.find((s) => s.id === scene.value.id)?.layouts.main.panels.find((p) => p.kind === 'note')
        ?.text === 'matrix_private_note',
    'stored note',
  )
  await probe('widgets=11 fold+lock note persisted share private import limit passed')
}
async function friends() {
  const play = makeScene('friends')
  const pref = play.layouts.main.pets!
  pref.mode = 'playful'
  pref.roam = false
  pref.names.cat = 'QA kitten'
  installScene(play)
  await nextTick()
  goto('pets')
  await nextTick()
  check(all('.pet-model').length === 3, 'pet room')
  const toggle = '.stroll-setting input'
  await click(toggle)
  check(current.value?.pets?.roam === true, 'roam on')
  await click(toggle)
  check(current.value?.pets?.roam === false, 'roam off')
  await flush()
  const local = hydrate(JSON.parse(await api.storage<string>('read'))).scenes.find(
    (s) => s.id === scene.value.id,
  )!
  check(
    local.layouts.main.pets?.names.cat === 'QA kitten' &&
      !local.layouts.main.pets.roam &&
      !JSON.stringify(share(local)).includes('QA kitten'),
    'nickname privacy + settings',
  )
  select('')
  gotoPreview()
  await nextTick()
  await pause(550)
  check(focus.value && all('.companions .companion').length === 3, 'live cast')
  await click('[data-pet=cat] .pet-touch')
  await until(() => mood('cat') === 'happy', 'cat pat')
  await click('[data-pet=cat] .pet-touch')
  await until(() => mood('cat') === 'play', 'play after pat')
  await until(() => all('.companion [data-mood=greet]').length === 1, 'response')
  const input = first('.add-todo input') as HTMLInputElement
  input.value = 'QA goal'
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  ;(first('.add-todo') as HTMLFormElement).requestSubmit()
  await nextTick()
  await until(() => mood('cat') === 'watch', 'task created')
  await click('.todo input')
  await until(() => mood('cat') === 'cheer', 'task reward')
  await until(() => all('.companion [data-mood=wave]').length === 2, 'cheer chorus')
  check(first('.donebar').getAttribute('aria-valuenow') === '1', 'task progress')
  await click('.type-clock time')
  await until(() => mood('panda') === 'wave', 'clock')
  await click('.type-calendar [title="下一个月"]')
  await until(() => mood('panda') === 'read', 'calendar')
  await click('.type-pomodoro .play')
  await until(() => all('.companion [data-mood=sleep]').length === 3, 'sleep')
  await click('[data-pet=cat] .pet-touch')
  check(
    all('.sleep-pat').length === 1 && all('.companion [data-mood=sleep]').length === 3,
    'undisturbed sleep',
  )
  await click('.type-pomodoro .play')
  await until(() => all('.companion [data-mood=wake]').length === 3, 'wake')
  await probe('pet settings privacy, pat + reply, todo + chorus, clock, calendar, focus sleep + wake passed')
  await pause(1300)
  const position = (id: string) => {
    const p = first('[data-pet=' + id + ']').getBoundingClientRect()
    return [p.left, p.top, p.width, p.height]
  }
  for (const [id, game] of [
    ['cat', 'nuzzle'],
    ['panda', 'five'],
    ['bot', 'spark'],
  ]) {
    const initial = position(id)
    await until(() => !!all('.outing-button:not(:disabled)').length, 'outing button')
    await click('.outing-button')
    await until(() => cast().guest === id, id + ' turn')
    check(cast().game === game, id + ' greeting ' + cast().game)
    const seen = new Set<string>()
    let elapsed = 0,
      jump = false,
      mark = false,
      duo = false,
      returning = false,
      maxDX = 0,
      ascent = 0,
      frames = 0
    const start = performance.now()
    while (cast().trip && elapsed < 30000) {
      const state = cast(),
        xy = position(id)
      seen.add(state.trip!)
      jump ||= state.trip === 'leap'
      maxDX = Math.max(maxDX, Math.abs(xy[0] - initial[0]))
      ascent = Math.max(ascent, initial[1] - xy[1])
      mark ||= all('.meeting-mark[data-kind=' + game + ']').length === 1
      duo ||= all('[data-motion=' + game + ']').length === 2
      returning ||= state.returning === 'true'
      frames++
      await pause(30)
      elapsed = performance.now() - start
    }
    await pause(300)
    const end = position(id)
    const stable = initial.every((v, i) => Math.abs(v - end[i]) <= 1)
    await probe(
      'trip ' +
        id +
        ' ' +
        game +
        ' samples=' +
        frames +
        ' dx=' +
        Math.round(maxDX) +
        ' ascent=' +
        Math.round(ascent) +
        ' mark=' +
        mark +
        ' pair=' +
        duo +
        ' return=' +
        returning +
        ' home=' +
        stable +
        ' seen=' +
        [...seen].join(','),
    )
    check(
      jump &&
        seen.has('meet') &&
        mark &&
        duo &&
        returning &&
        stable &&
        maxDX > 90 &&
        ascent > 8 &&
        !cast().trip,
      id + ' full route',
    )
  }
  await flush()
  const saved = hydrate(JSON.parse(await api.storage<string>('read')))
  const pets = saved.scenes.find((s) => s.id === scene.value.id)!.layouts.main.pets!
  check(Object.keys(pets.homes).length === 0, 'no roaming writes')
  await click('.outing-button')
  await until(() => cast().trip === 'leap', 'focus in leap', 9000)
  await click('.type-pomodoro .play')
  await until(() => cast().trip !== 'leap', 'land before sleep')
  await until(() => all('.companion [data-mood=sleep]').length === 3, 'focus landing sleep')
  const paused = position('cat')
  await pause(800)
  check(
    position('cat').every((v, i) => Math.abs(v - paused[i]) < 1),
    'paused on ledge',
  )
  await click('.type-pomodoro .play')
  await until(() => !cast().trip, 'resume home', 25000)
  await probe('no transient home writes, in-flight focus landed + paused + resumed')
  goto('design')
  await nextTick()
  const prop = current.value!.pets!
  prop.fixed = true
  gotoPreview()
  await nextTick()
  await pause(260)
  check(!all('.outing-button').length, 'fixed motion stops')
  prop.fixed = false
  scene.value.theme.motion = false
  await nextTick()
  await pause(260)
  check(!all('.outing-button').length, 'theme motion stops')
  scene.value.theme.motion = true
  goto('design')
  await nextTick()
  await probe('lock and motion-off prevent outings')
}
async function glass() {
  goto('design')
  const sample = makeScene('friends', 'Glass preview')
  sample.layouts.main.pets!.roam = false
  installScene(sample)
  workspace.value.prefs.energySaver = true
  await nextTick()
  gotoPreview()
  await nextTick()
  const cards = () => all('.zoom .box-panel')
  const cached = () => all('.zoom .glass-sampled')
  const picture = () => getComputedStyle(cards()[0]).backgroundImage
  const live = () => getComputedStyle(first('.zoom .glass-body')).backdropFilter
  await until(() => cached().length === 6, 'six cached panels')
  check(live() === 'none' && picture().startsWith('url("data:image/png;'), 'glass image')
  for (const item of cards()) {
    const css = getComputedStyle(item)
    check(css.backgroundImage === picture(), 'reused picture')
    check(
      Math.abs(parseFloat(css.backgroundPositionX) + parseFloat(item.style.left)) < 1 &&
        Math.abs(parseFloat(css.backgroundPositionY) + parseFloat(item.style.top)) < 1,
      'map alignment',
    )
  }
  const original = picture()
  if (import.meta.env.VITE_GLASS_QA === 'yes') {
    const style = document.createElement('style')
    document.head.appendChild(style)
    for (const t of ['aurora', 'forest', 'night']) {
      scene.value.theme = clone(themes.find((theme) => theme.art === t)!)
      await nextTick()
      await until(() => cached().length === 6, 'glass preview ' + t)
      style.textContent =
        '.zoom .glass-sampled {background-image:none !important}.zoom .glass-sampled .glass-body{backdrop-filter:var(--frost)!important}'
      await pause(1200)
      await probe('live ' + t + ' ' + live())
      await pause(11500)
      style.textContent = ''
      await probe('sample ' + t + ' ' + live())
      await pause(11500)
    }
    style.remove()
    await probe('PASS')
    return
  }
  workspace.value.prefs.energySaver = false
  await nextTick()
  await until(() => cached().length === 0 && live().includes('blur('), 'live glass when off')
  workspace.value.prefs.energySaver = true
  await until(() => cached().length === 6, 'glass on')
  const a = current.value!.panels[0],
    b = current.value!.panels[1]
  const saved = { x: b.x, y: b.y }
  b.x = a.x
  b.y = a.y
  await nextTick()
  check(cached().length <= 4 && live().includes('blur('), 'overlap fallback')
  Object.assign(b, saved)
  await until(() => cached().length === 6, 'unstacked cards')
  check(picture() === original, 'reuse after move')
  let count = 0
  for (const t of themes) {
    scene.value.theme = clone(t)
    await nextTick()
    if (t.blur > 0) {
      await until(() => cached().length === 6, 'cached ' + t.id)
      check(live() === 'none' && picture().startsWith('url("data:image/png;'), 'image ' + t.id)
      count++
    } else check(cached().length === 0, 'matte ' + t.id)
  }
  scene.value.theme = clone(themes[0])
  await nextTick()
  scene.value.theme = clone(themes[1])
  await nextTick()
  scene.value.theme = clone(themes[2])
  await nextTick()
  await until(() => cached().length === 6, 'most recent wallpaper')
  const latest = picture()
  await pause(450)
  check(picture() === latest && latest !== original, 'stale wallpaper discarded')
  goto('design')
  await nextTick()
  await probe(
    'glass themes=' +
      themes.length +
      ' samples=' +
      count +
      ' alignment, fallback, off/on and rapid switch passed',
  )
}
async function clockRecovery() {
  // Only this test document gets synthetic dates. Keep Date.now(), performance
  // timing and the OS clock unmodified so the detection delay is measured live.
  const OriginalDate = window.Date
  const text = () => first('.clock-row .bigtime').textContent
  let instant = new OriginalDate(2026, 11, 30, 9, 4, 11).getTime()
  const delays: number[] = []
  try {
    window.Date = new Proxy(OriginalDate, {
      construct(target, args, constructor) {
        return Reflect.construct(target, args.length ? args : [instant], constructor)
      },
    })
    document.dispatchEvent(new Event('resume'))
    await nextTick()
    check(text() === '09:04', 'resume refresh without a visibility change')
    for (const [hour, expected] of [
      [10, '10:04'],
      [8, '08:04'],
    ] as const) {
      instant = new OriginalDate(2026, 11, 30, hour, 4, 11).getTime()
      const start = performance.now()
      await until(() => text() === expected, 'visible clock correction ' + expected, 3500)
      delays.push(Math.round(performance.now() - start))
    }
  } finally {
    window.Date = OriginalDate
    document.dispatchEvent(new Event('resume'))
    await nextTick()
  }
  await probe('clock correction resume=ok ahead=' + delays[0] + ' back=' + delays[1] + ' os-unchanged')
}

async function efficiency() {
  goto('design')
  installScene(makeScene('friends', 'Efficiency QA'))
  await nextTick()
  const readout = () => all('.clock-row .seconds-display span')
  const enter = (kind: string) =>
    first('.clock-row').dispatchEvent(new PointerEvent(kind, { pointerType: 'mouse' }))
  check(workspace.value.prefs.energySaver, 'efficiency default')
  enter('pointerleave')
  await nextTick()
  check(readout().length === 0, 'minute clock at rest')
  enter('pointerenter')
  await nextTick()
  check(readout().length === 1, 'clock on hover')
  const old = readout()[0].textContent
  await until(() => readout()[0].textContent !== old, 'moving second hand', 2600)
  enter('pointerleave')
  await nextTick()
  check(!readout().length, 'back to minutes')
  await clockRecovery()
  goto('preferences')
  await nextTick()
  const toggle = () =>
    all('label.line-field')
      .find((e) => e.textContent?.includes('节能模式'))!
      .querySelector('input')!
  check(toggle().checked, 'switch on')
  toggle().click()
  await nextTick()
  await flush()
  check(!hydrate(JSON.parse(await api.storage<string>('read'))).prefs.energySaver, 'save efficiency off')
  goto('design')
  await nextTick()
  check(readout().length === 1, 'disabled mode keeps seconds')
  goto('preferences')
  await nextTick()
  toggle().click()
  await nextTick()
  await flush()
  check(hydrate(JSON.parse(await api.storage<string>('read'))).prefs.energySaver, 'save efficiency on')
  goto('design')
  await nextTick()
  const timer = () => first('.w-pomodoro .timer-cluster').textContent
  await click('.w-pomodoro .play')
  const before = timer()
  await until(() => timer() !== before, 'focus timer tick', 2600)
  await click('.w-pomodoro [title="重置"]')
  await probe('energy default, seconds hover, off/on persisted, timer tick passed')
  if (!navigator.userAgent.includes('Windows')) return
  await api.storage('recovery-fixture', 'minimize')
  await until(() => document.hidden, 'minimize pauses workbench', 4500)
  await api.app('show')
  await until(() => !document.hidden, 'restore minimized', 4500)
  for (let i = 0; i < 3; i++) {
    if (i % 2 === 0) await api.app('hide')
    else await api.storage('recovery-fixture', 'close')
    await until(() => document.hidden, 'close to tray')
    await api.app('show')
    await until(() => !document.hidden, 'restore from tray')
    check(all('.companion').length === 3, 'all pets on return')
  }
  await probe('visibility minimize and 3 hide/show cycles passed')
}
async function testDesktop() {
  if (surface) {
    await until(() => all('.surface .companion').length === 3, 'desktop cast', 12000)
    check(all('.surface .box-panel').length === 6, '6 on desktop')
    rectTest('desktop cast')
    await probe('desktop companions=3 widgets=6')
    await api.patch({ type: 'notify', patch: { message: 'matrix rendered' } })
    return
  }
  await until(() => loaded.value, 'boot', 12000)
  await probe(
    'Windows WebView2 display=' +
      screen.value.width +
      'x' +
      screen.value.height +
      ' scenes=' +
      workspace.value.scenes.length,
  )
  if (import.meta.env.VITE_GLASS_QA === 'yes') {
    await glass()
    return
  }
  const parts = [cross, customization, friends, efficiency, glass]
  let failed = 0
  for (const part of parts) {
    try {
      await part()
    } catch (e) {
      failed++
      await probe(
        'FAIL ' + part.name + ' ' + String(e) + ' ' + (e instanceof Error ? e.stack?.slice(0, 185) : ''),
      )
      goto('design')
      notice.value = null
      await nextTick()
    }
  }
  installScene(makeScene('terraces'))
  await nextTick()
  await applyDesktop(true)
  await until(() => notice.value?.msg === 'matrix rendered', 'matrix desktop update', 14000)
  check(activeLive.value === scene.value.id, 'desktop isolated')
  await stop()
  await flush()
  check(failed === 0, 'failed groups=' + failed)
  await probe('PASS')
}
export async function run() {
  try {
    await testDesktop()
  } catch (e) {
    await probe('FAIL ' + String(e) + ' ' + (e instanceof Error ? e.stack?.slice(0, 210) : ''))
  }
  if (!surface) await api.app('exit')
}
