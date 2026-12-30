import { describe, expect, it } from 'vitest'
import { cover, overlapping, sampleSize } from '../src/frost'

describe('wallpaper sampling', () => {
  it('keeps samples small without distorting widescreen and portrait displays', () => {
    for (const [width, height] of [
      [1024, 720],
      [2160, 3840],
      [7680, 4320],
      [12000, 900],
      [300, 700],
    ]) {
      for (const sigma of [1, 4, 24, 32, 60]) {
        const s = sampleSize({ width, height }, sigma)
        expect(s.width).toBeLessThanOrEqual(768)
        expect(s.height).toBeLessThanOrEqual(768)
        expect(s.width * s.height).toBeLessThanOrEqual(197500)
        expect(Math.abs(s.width / width - s.height / height)).toBeLessThan(1 / width + 1 / height)
      }
    }
    expect(sampleSize({ width: 1024, height: 720 }, 32)).toEqual({ width: 192, height: 135 })
  })
  it('crops local images symmetrically like object-fit cover', () => {
    const size = { width: 160, height: 90 }
    expect(cover({ width: 90, height: 90 }, size)).toEqual({ x: 0, y: -35, w: 160, h: 160 })
    expect(cover({ width: 500, height: 90 }, size)).toEqual({ x: -170, y: 0, w: 500, h: 90 })
  })
  it('keeps live glass for overlapping cards but not for touching edges', () => {
    const box = (id: string, x: number, y = 0) => ({ id, rect: { x, y, w: 100, h: 50 } })
    const cards = [box('a', 0), box('b', 100), box('c', 0, 50)]
    expect(overlapping(cards).size).toBe(0)
    expect([...overlapping([...cards, box('d', 105, 30)])].sort()).toEqual(['b', 'd'])
    expect(overlapping([...cards, box('e', 20, 10)]).size).toBe(4)
  })
})
