// Reuse the same geometry across the desktop, the editor and all thumbnails.
// A fixed seed keeps distant trees, water and stars stationary across a theme change.
function noise(seed: number) {
  let value = seed
  return () => (value = (value * 16807) % 2147483647) / 2147483647
}
const rnd = noise(2149)
const round = Math.round
export type Line = Array<[number, number]>
function level(points: Line, x: number) {
  const index = points.findIndex(([px]) => px >= x)
  if (index < 1) return points[index === 0 ? 0 : points.length - 1][1]
  const [a, b] = points[index - 1],
    [c, d] = points[index]
  return b + ((d - b) * (x - a)) / (c - a)
}
function ridge(points: Line, roughness: number, trees = 0) {
  let path = 'M-2 685'
  for (let x = -2; x <= 1202; x += 2) {
    const n =
      0.36 * Math.sin(x * 0.041) +
      0.18 * Math.sin(x * 0.165) +
      0.11 * Math.sin(x * 0.509) +
      (rnd() - 0.5) * 0.35
    const y = round(level(points, x) + roughness * n - (trees ? trees * rnd() ** 3 : 0))
    path += 'L' + x + ' ' + y
  }
  return path + 'V685Z'
}
function pines(points: Line, count: number, min: number, max: number) {
  let path = ''
  for (let i = 0; i < count; i++) {
    const x = round(rnd() * 1200),
      h = round(min + (max - min) * Math.pow(rnd(), 2.6))
    const y = round(level(points, x) + 4 + rnd() * 8)
    let d = 'M' + x + ' ' + (y - h)
    const left: string[] = [],
      right: string[] = []
    for (let j = 1; j < 9; j++) {
      const span = Math.max(1, round(h * (0.024 + 0.017 * j) * (0.73 + rnd() * 0.46)))
      const top = y - h + round((h * j) / 8),
        n = round(h * 0.038)
      left.push('L' + (x - span) + ' ' + top + 'l' + round(span * 0.48) + ' -' + n)
      right.unshift('L' + (x + round(span * 0.5)) + ' ' + (top - n) + 'L' + (x + span) + ' ' + top)
    }
    d += left.join('') + 'L' + x + ' ' + (y + 4) + right.join('') + 'Z'
    path += d
  }
  return path
}
const forestA: Line = [
  [0, 363],
  [145, 416],
  [325, 456],
  [477, 490],
  [652, 561],
  [798, 527],
  [1024, 444],
  [1200, 389],
]
const forestB: Line = [
  [0, 413],
  [212, 488],
  [464, 560],
  [687, 592],
  [911, 512],
  [1200, 424],
]
const front: Line = [
  [0, 491],
  [265, 588],
  [404, 666],
  [600, 739],
  [753, 698],
  [965, 601],
  [1200, 493],
]
const lakeside: Line = [
  [0, 329],
  [120, 355],
  [270, 407],
  [351, 438],
  [412, 456],
  [500, 468],
  [552, 546],
  [715, 541],
  [798, 467],
  [964, 422],
  [1081, 381],
  [1200, 353],
]
export const ranges = {
  lake: [
    ridge(
      [
        [0, 227],
        [140, 291],
        [251, 268],
        [310, 284],
        [401, 242],
        [476, 302],
        [512, 287],
        [602, 342],
        [663, 352],
        [769, 274],
        [795, 284],
        [886, 214],
        [961, 272],
        [1065, 218],
        [1200, 201],
      ],
      11,
    ),
    ridge(
      [
        [0, 230],
        [131, 273],
        [202, 260],
        [318, 314],
        [376, 295],
        [450, 352],
        [502, 344],
        [605, 391],
        [680, 362],
        [735, 356],
        [851, 298],
        [910, 315],
        [1103, 220],
        [1200, 244],
      ],
      12,
    ),
    ridge(
      [
        [0, 322],
        [122, 298],
        [204, 312],
        [324, 356],
        [397, 351],
        [491, 387],
        [642, 417],
        [713, 403],
        [869, 358],
        [948, 348],
        [1108, 264],
        [1200, 254],
      ],
      6,
      4,
    ),
    ridge(
      [
        [0, 281],
        [88, 307],
        [197, 341],
        [285, 355],
        [390, 402],
        [493, 426],
        [570, 440],
        [602, 470],
        [688, 438],
        [819, 404],
        [931, 380],
        [1066, 331],
        [1200, 314],
      ],
      5,
      6,
    ),
  ],
  grove: pines(lakeside, 440, 5, 31),
  hills: ridge(lakeside, 6, 4),
  mist: [
    ridge(
      [
        [0, 194],
        [133, 227],
        [282, 173],
        [415, 284],
        [572, 330],
        [650, 293],
        [731, 288],
        [856, 182],
        [923, 205],
        [1068, 127],
        [1200, 166],
      ],
      14,
    ),
    ridge(
      [
        [0, 258],
        [130, 248],
        [262, 284],
        [317, 265],
        [424, 328],
        [644, 405],
        [724, 378],
        [847, 311],
        [973, 240],
        [1032, 258],
        [1200, 195],
      ],
      9,
      9,
    ),
    ridge(
      [
        [0, 288],
        [207, 316],
        [327, 385],
        [416, 407],
        [590, 472],
        [726, 407],
        [832, 373],
        [979, 354],
        [1067, 334],
        [1200, 262],
      ],
      9,
      11,
    ),
    ridge(forestA, 8, 14),
    ridge(forestB, 5, 10),
    ridge(front, 8, 7),
  ],
  pines: [pines(forestA, 460, 6, 31), pines(forestB, 330, 14, 78), pines(front, 205, 28, 167)],
  ink: [
    ridge(
      [
        [0, 269],
        [154, 262],
        [244, 324],
        [346, 315],
        [428, 215],
        [464, 306],
        [521, 245],
        [606, 334],
        [668, 273],
        [759, 359],
        [881, 198],
        [949, 245],
        [1102, 183],
        [1200, 210],
      ],
      29,
    ),
    ridge(
      [
        [0, 254],
        [75, 219],
        [131, 260],
        [212, 339],
        [296, 289],
        [427, 364],
        [517, 392],
        [603, 440],
        [711, 350],
        [799, 342],
        [930, 278],
        [1018, 139],
        [1076, 201],
        [1200, 179],
      ],
      17,
      4,
    ),
    ridge(
      [
        [0, 308],
        [114, 294],
        [199, 350],
        [247, 329],
        [305, 345],
        [438, 421],
        [561, 478],
        [703, 443],
        [774, 385],
        [818, 387],
        [1010, 328],
        [1129, 276],
        [1200, 252],
      ],
      12,
      6,
    ),
  ],
  snow: ridge(
    [
      [0, 224],
      [282, 333],
      [346, 314],
      [402, 357],
      [556, 223],
      [598, 268],
      [665, 214],
      [801, 341],
      [872, 317],
      [939, 374],
      [1135, 305],
      [1200, 285],
    ],
    8,
  ),
}
function scatter(n: number, lower: number, upper: number, diameter = 1.15) {
  let d = ''
  for (let i = 0; i < n; i++) {
    const x = round(rnd() * 1200),
      y = round(lower + rnd() * (upper - lower)),
      r = (rnd() * 0.78 + 0.25) * diameter
    d += 'M' + x + ' ' + y + 'h' + r.toFixed(1) + 'v' + r.toFixed(1) + 'h-' + r.toFixed(1) + 'Z'
  }
  return d
}
export const stars = [scatter(810, 0, 534, 1.3), scatter(175, 0, 480, 2.1), scatter(50, 0, 325, 2.6)]
export const flashes = Array.from({ length: 16 }, () => [
  round(1200 * rnd()),
  round(300 * rnd()),
  +(rnd() * 0.85 + 0.3).toFixed(2),
])
export const reflection = [0, 1, 2].map((z) => {
  let d = ''
  for (let i = 0; i < 135; i++) {
    const dy = round(rnd() * 208),
      x = round(627 + (rnd() - 0.5) * (55 + dy * 1.52) * (z === 2 ? 3 : 1))
    d += 'M' + x + ' ' + (452 + dy) + 'h' + round(2 + rnd() * 27)
  }
  return d
})
export const city = [0, 1].map((row) => {
  let buildings = 'M0 398',
    lights = ''
  for (let x = 0; x < 1200;) {
    const w = 7 + round(25 * rnd()),
      y = round(367 - (rnd() * 0.86 + 0.13) * (55 + Math.abs(x - 600) * 0.29) * (row === 0 ? 1 : 0.6))
    buildings += 'L' + x + ' ' + y + 'h' + w + 'V396'
    if (rnd() < 0.25) buildings += 'M' + (x + 3) + ' ' + y + 'v-15h2v15Z M' + (x + w) + ' 396'
    for (let j = y + 8; j < 385; j += 7)
      for (let i = x + 3; i < x + w - 2; i += 6) if (rnd() > 0.78) lights += 'M' + i + ' ' + j + 'h3'
    x += w + 2
  }
  return { buildings: buildings + 'V405H0Z', lights }
})
export const pixels = [0, 1, 2].map((z) => {
  let d = 'M0 695'
  for (let x = 0; x < 1200; x += 10) {
    const y = round(
      3.2 * Math.sin(x / 105 + z) + 1.55 * Math.sin(x / 56) + (8 * Math.abs(x - 600)) / 600 + rnd() * 1.6,
    )
    d += 'V' + (420 + z * 65 - y * 10) + 'h10'
  }
  return d + 'V690Z'
})
export const blooms = Array.from({ length: 98 }, (_, i) => {
  const t = rnd(),
    left = i % 2 === 0
  const x = round(left ? t * 545 : 1200 - t * 442)
  const y = round((left ? 160 : 219) * (1 - t) + rnd() * (75 + 31 * (1 - t)) - 48)
  return { x, y, r: +(rnd() * 0.96 + 0.43).toFixed(2), a: round(rnd() * 140) }
})
export const petals = Array.from({ length: 49 }, () => ({
  x: round(rnd() * 1200),
  y: round(88 + rnd() * 542),
  angle: round(rnd() * 180),
  r: +(0.18 + rnd() * 0.63).toFixed(2),
}))
