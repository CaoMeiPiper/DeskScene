import { restrict, type Kind, type PetKind, type PetSettings, type Perch, type Wallpaper } from '../model'

export const breeds = ['cat', 'panda', 'bot'] as const
export const species: Record<PetKind, { name: string; label: string; line: string; favorite: Kind[] }> = {
  cat: {
    name: '小栖',
    label: '小猫',
    line: '眯眼蹭蹭，帮你数着今天的小成就。',
    favorite: ['tasks', 'files', 'note', 'calendar'],
  },
  panda: {
    name: '栗栗',
    label: '小熊猫',
    line: '喜欢抱着尾巴，陪你慢慢读完一页。',
    favorite: ['clock', 'calendar', 'note', 'activity'],
  },
  bot: {
    name: '点点',
    label: '机器人',
    line: '会跟着节拍摇摆，专注时收起天线。',
    favorite: ['pomodoro', 'player', 'stats', 'countdown'],
  },
}
export const isBreed = (value: unknown): value is PetKind => breeds.some((id) => id === value)
export type PetMood =
  | 'idle'
  | 'watch'
  | 'happy'
  | 'cheer'
  | 'dance'
  | 'sleep'
  | 'wake'
  | 'wave'
  | 'sniff'
  | 'read'
  | 'think'
  | 'scan'
  | 'stretch'
  | 'carry'
  | 'hop'
  | 'land'
  | 'play'
  | 'greet'
  | 'walk'
  | 'glide'
  | 'launch'
  | 'leap'
  | 'settle'
  | 'nuzzle'
  | 'five'
  | 'spark'
export const cues: Record<Kind, PetMood> = {
  files: 'sniff',
  clock: 'wave',
  calendar: 'read',
  tasks: 'cheer',
  note: 'think',
  countdown: 'greet',
  stats: 'scan',
  pomodoro: 'sleep',
  player: 'dance',
  activity: 'play',
  extension: 'watch',
}
export const charms: Record<Wallpaper, { name: string; hue: string; light: string; glint: string }> = {
  lake: { name: '落日金', hue: '#bb4928', light: '#ffb156', glint: '#fff097' },
  forest: { name: '新芽', hue: '#0a725d', light: '#6dbf76', glint: '#cefc77' },
  night: { name: '弯月', hue: '#50499a', light: '#a69af9', glint: '#fff096' },
  aurora: { name: '冰晶', hue: '#244caa', light: '#50b9f7', glint: '#a9fcff' },
  plain: { name: '纸飞机', hue: '#3d665b', light: '#aabe97', glint: '#fff4cf' },
  ink: { name: '墨竹', hue: '#813632', light: '#dd7361', glint: '#c9e3bf' },
  grid: { name: '闪电', hue: '#7138bb', light: '#ff63ca', glint: '#5bfff3' },
  pixel: { name: '像素心', hue: '#bf3e37', light: '#fc855c', glint: '#ffec7f' },
  dunes: { name: '草帽', hue: '#8c482d', light: '#ec9b52', glint: '#ffdc79' },
  sakura: { name: '花见', hue: '#ae3862', light: '#ff8fb4', glint: '#ffe0ed' },
  orbit: { name: '星环', hue: '#146765', light: '#53c5b7', glint: '#b7ffda' },
}
export const petDefaults = (members: PetKind[] = [...breeds]): PetSettings => ({
  enabled: members.length > 0,
  members: [...members],
  size: 112,
  mode: 'gentle',
  linked: true,
  roam: true,
  social: true,
  fixed: false,
  names: {},
  homes: {},
})
function fields(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
const validNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export function shortName(v: unknown) {
  return typeof v === 'string'
    ? Array.from(v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim())
        .slice(0, 12)
        .join('')
    : ''
}
export function cleanPerch(v: unknown, ids: string[]): Perch | undefined {
  if (!fields(v) || !validNumber(v.x) || !validNumber(v.y)) return
  const home: Perch = { x: restrict(v.x, 0, 1), y: restrict(v.y, 0, 1) }
  if (
    typeof v.tile === 'string' &&
    ids.includes(v.tile) &&
    (v.edge === 'top' || v.edge === 'left' || v.edge === 'right' || v.edge === 'bottom')
  ) {
    home.tile = v.tile
    home.edge = v.edge
  }
  return home
}
export function cleanPets(v: unknown, ids: string[]): PetSettings | undefined {
  if (!fields(v) || !Array.isArray(v.members)) return
  const p = petDefaults(breeds.filter((id) => Array.isArray(v.members) && v.members.includes(id)))
  p.enabled = v.enabled === true && !!p.members.length
  p.fixed = v.fixed === true
  p.linked = v.linked !== false
  p.roam = v.roam === undefined || v.roam === true
  p.social = v.social === undefined || v.social === true
  if (v.mode === 'calm' || v.mode === 'playful') p.mode = v.mode
  if (validNumber(v.size)) p.size = Math.round(restrict(v.size, 64, 160))
  for (const id of breeds) {
    const name = fields(v.names) && shortName(v.names[id])
    if (name) p.names[id] = name
    const per = fields(v.homes) && cleanPerch(v.homes[id], ids)
    if (per) p.homes[id] = per
  }
  return p
}
// Portable layout bindings are ordinal indices. A pet's nickname never leaves this workspace.
export function remapPets(p: PetSettings | undefined, before: string[], after: string[], personal = true) {
  const safe = cleanPets(p, before)
  if (!safe) return
  if (!personal) safe.names = {}
  for (const id of breeds) {
    const h = safe.homes[id]
    if (!h?.tile) continue
    const tile = after[before.indexOf(h.tile)]
    if (tile) h.tile = tile
    else {
      delete h.edge
      delete h.tile
    }
  }
  return safe
}
export const slots = (panels: unknown[]) => panels.map((_, i) => 'slot-' + i)
export function petName(id: PetKind, p?: PetSettings) {
  return p?.names[id] || species[id].name
}
