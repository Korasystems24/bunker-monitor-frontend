import { describe, expect, it } from 'vitest'
import { FAULT_BAND_HALF_MS, faultBands, faultReasonText } from '../faultBands'

type Point = {
  ts: string
  sensor_status?: number | null
  avg_level: number | null
  min_level: number | null
  max_level: number | null
  mass: number | null
  volume: number | null
}

const ts = (hour: number) => `2026-12-09T${String(hour).padStart(2, '0')}:00:00Z`
const ms = (hour: number) => Date.parse(ts(hour))
const H = FAULT_BAND_HALF_MS

/** Час с данными (норма или частичный сбой). */
const full = (hour: number, sensor_status: number | null = null): Point => ({
  ts: ts(hour),
  sensor_status,
  avg_level: 2,
  min_level: 1,
  max_level: 3,
  mass: 9,
  volume: 10,
})
/** Час без данных (все величины пустые) — сбой на весь час. */
const empty = (hour: number, sensor_status: number): Point => ({
  ts: ts(hour),
  sensor_status,
  avg_level: null,
  min_level: null,
  max_level: null,
  mass: null,
  volume: null,
})

const edges = (series: Point[]) =>
  faultBands(series).map((b) => ({ x1: b.x1, x2: b.x2, kind: b.kind, status: b.status }))

describe('faultBands', () => {
  it('half-width is half an hourly bucket', () => {
    expect(H).toBe(30 * 60 * 1000)
  })

  it('no faults — no bands', () => {
    expect(faultBands([full(1), full(2, 0), full(3)])).toEqual([])
    expect(faultBands([])).toEqual([])
  })

  it('empty faulty hours fill the line gap: from the last normal point to the next one', () => {
    expect(edges([full(1), empty(2, 98), empty(3, 98), full(4)])).toEqual([
      { x1: ms(1), x2: ms(4), kind: 'empty', status: 98 },
    ])
  })

  it('a partly faulty hour (values present) is a pale band of its own hour, ±half an hour', () => {
    expect(edges([full(1), full(2, 99), full(3)])).toEqual([
      { x1: ms(2) - H, x2: ms(2) + H, kind: 'partial', status: 99 },
    ])
  })

  it('empty run next to partly faulty hours: bands touch at the half-hour, no overlap', () => {
    // Как на стенде: 17 — пусто (98), 18 — частично (99), 19–20 — частично (98), 21 — норма.
    const bands = edges([
      full(16),
      empty(17, 98),
      full(18, 99),
      full(19, 98),
      full(20, 98),
      full(21),
    ])
    expect(bands).toEqual([
      { x1: ms(16), x2: ms(17) + H, kind: 'empty', status: 98 },
      { x1: ms(18) - H, x2: ms(18) + H, kind: 'partial', status: 99 },
      { x1: ms(19) - H, x2: ms(20) + H, kind: 'partial', status: 98 },
    ])
  })

  it('a code change inside an empty run splits it; the bands touch', () => {
    expect(edges([full(1), empty(2, 2), empty(3, 99), full(4)])).toEqual([
      { x1: ms(1), x2: ms(2) + H, kind: 'empty', status: 2 },
      { x1: ms(3) - H, x2: ms(4), kind: 'empty', status: 99 },
    ])
  })

  it('empty run at the edges of the series or next to a gap is clamped to ±half an hour', () => {
    expect(edges([empty(1, 98), full(2)])).toEqual([
      { x1: ms(1) - H, x2: ms(2), kind: 'empty', status: 98 },
    ])
    expect(edges([full(1), empty(2, 98)])).toEqual([
      { x1: ms(1), x2: ms(2) + H, kind: 'empty', status: 98 },
    ])
    // Нет бакета 3 — соседняя точка 4 не соседняя по времени.
    expect(edges([empty(2, 98), full(4)])).toEqual([
      { x1: ms(2) - H, x2: ms(2) + H, kind: 'empty', status: 98 },
    ])
  })

  it('a gap in the series (no bucket) ends the run', () => {
    const bands = faultBands([empty(1, 98), empty(4, 98)])
    expect(bands.map((b) => [b.from, b.to])).toEqual([
      [ts(1), ts(1)],
      [ts(4), ts(4)],
    ])
  })

  it('from/to are the first and last faulty points of the band', () => {
    const [band] = faultBands([full(1), empty(2, 98), empty(3, 98), full(4)])
    expect([band.from, band.to]).toEqual([ts(2), ts(3)])
  })
})

describe('faultReasonText', () => {
  it('uses the same operator texts as the sensor alert', () => {
    expect(faultReasonText(2)).toBe('Сбой датчика: нет связи с радаром (RS485)')
    expect(faultReasonText(98)).toMatch(/^Сбой датчика: MBR считает неверно/)
    expect(faultReasonText(99)).toMatch(/^Сбой датчика: нет данных от радара: все величины нулевые/)
    expect(faultReasonText(42)).toBe('Сбой датчика: нет данных от радара')
  })
})
