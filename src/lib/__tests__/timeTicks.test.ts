import { describe, expect, it } from 'vitest'
import { formatTimeTick, timeTicks } from '../timeTicks'

const HOUR = 3600 * 1000
const DAY = 24 * HOUR

function localMidnightAfter(msValue: number): number {
  const d = new Date(msValue)
  d.setHours(24, 0, 0, 0)
  return d.getTime()
}

describe('timeTicks', () => {
  it('day span: ticks every 3 hours on whole local hours divisible by 3, inside the range', () => {
    const min = Date.parse('2026-12-14T01:20:00Z')
    const max = min + 24 * HOUR
    const ticks = timeTicks(min, max)
    expect(ticks.length).toBeGreaterThanOrEqual(7)
    for (const t of ticks) {
      const d = new Date(t)
      expect(d.getMinutes()).toBe(0)
      expect(d.getHours() % 3).toBe(0)
      expect(t).toBeGreaterThanOrEqual(min)
      expect(t).toBeLessThanOrEqual(max)
    }
    ticks.slice(1).forEach((t, i) => expect(t - ticks[i]).toBe(3 * HOUR))
  })

  it('week span: ticks every day at local midnight', () => {
    const min = Date.parse('2026-12-08T05:00:00Z')
    const max = min + 7 * DAY
    const ticks = timeTicks(min, max)
    expect(ticks[0]).toBe(localMidnightAfter(min))
    expect(ticks.length).toBeGreaterThanOrEqual(6)
    for (const t of ticks) expect(new Date(t).getHours()).toBe(0)
  })

  it('month span: ticks every 3 days at local midnight', () => {
    const min = Date.parse('2026-11-15T05:00:00Z')
    const max = min + 30 * DAY
    const ticks = timeTicks(min, max)
    expect(ticks.length).toBeGreaterThanOrEqual(9)
    expect(ticks.length).toBeLessThanOrEqual(11)
    for (const t of ticks) expect(new Date(t).getHours()).toBe(0)
    ticks.slice(1).forEach((t, i) => expect(Math.round((t - ticks[i]) / DAY)).toBe(3))
  })

  it('empty or degenerate range — no ticks', () => {
    expect(timeTicks(NaN, NaN)).toEqual([])
    expect(timeTicks(5, 5)).toEqual([5])
  })
})

describe('formatTimeTick', () => {
  const t = new Date(2026, 11, 9, 6, 0).getTime() // локальное 09.12 06:00

  it('short span — hours and minutes', () => {
    expect(formatTimeTick(t, DAY)).toBe('06:00')
  })

  it('long span — date only', () => {
    expect(formatTimeTick(t, 7 * DAY)).toBe('09.12')
  })
})
