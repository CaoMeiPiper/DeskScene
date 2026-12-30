import type { Prefs } from './model'

export function hotkeyText(style: Prefs['shortcutStyle'], action: string, mac = false) {
  if (style === 'function') {
    const key = action === 'D' ? '10' : action === 'H' ? '11' : action
    return 'Ctrl + Shift + F' + key
  }
  return 'Ctrl + ' + (mac ? 'Option' : 'Alt') + ' + ' + action
}

export function humanizeChord(chord: string, mac = false) {
  return chord
    .split('+')
    .map((key) => (key === 'Alt' && mac ? 'Option' : key.replace(/^(?:Key|Digit)(?=\w$)/, '')))
    .join(' + ')
}
