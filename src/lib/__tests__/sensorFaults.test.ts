import { describe, expect, it } from 'vitest'
import {
  FAULT_KIND_COLOR,
  bucketStep,
  chartPoints,
  formatBucket,
  faultHint,
  faultKind,
  faultTitle,
  faultWashes,
  faultsDuring,
  formatDuration,
  formatFaultPeriod,
  LANE_HIT_MIN_WIDTH,
  laneHitAreas,
  laneSegments,
  type LaneSegment,
  withSeriesGaps,
} from '../sensorFaults'
import type { SensorFaultInterval } from '../../types'

const HOUR = 3600 * 1000
const MIN = 60 * 1000
const T0 = Date.parse('2026-12-09T00:00:00Z')
const at = (hours: number) => T0 + hours * HOUR
const iso = (ms: number) => new Date(ms).toISOString()

function fault(startMs: number, endMs: number, code: number): SensorFaultInterval {
  return { start: iso(startMs), end: iso(endMs), sensor_status: code, samples: 10 }
}

function point(hours: number, value: number | null) {
  return {
    ts: iso(at(hours)),
    avg_level: value,
    min_level: value,
    max_level: value,
    mass: value,
    volume: value,
    sensor_status: null,
  }
}

describe('fault kinds and texts', () => {
  it('groups codes into kinds: link (1–3), MBR (98), zeros (99), other', () => {
    expect([1, 2, 3].map(faultKind)).toEqual(['link', 'link', 'link'])
    expect(faultKind(98)).toBe('mbr')
    expect(faultKind(99)).toBe('zeros')
    expect(faultKind(42)).toBe('other')
  })

  it('every kind has its own colour', () => {
    const colours = Object.values(FAULT_KIND_COLOR)
    expect(new Set(colours).size).toBe(colours.length)
  })

  it('titles are operator texts', () => {
    expect(faultTitle(2)).toBe('Нет связи с радаром (RS485)')
    expect(faultTitle(98)).toBe('MBR считает неверно')
    expect(faultTitle(99)).toBe('Нулевые данные от радара')
    expect(faultTitle(42)).toBe('Сбой датчика (код 42)')
  })

  it('every known code says what to do; an unknown code does not', () => {
    // No exchange with MBR: MBR is not running or hung.
    expect(faultHint(1)).toBe(
      'Проверьте, что MBR запущен (нужна 10.2.6); если запущен — перезапустите его',
    )
    // RS485 break: only a reboot of the PC has ever ended it, restarting OPC never did.
    expect(faultHint(2)).toBe(
      'Если связь не вернулась сама, перезагрузите ПК с OPC и MBR (перезапуск OPC не помогает)',
    )
    // Both: the reboot treats RS485 and restarts MBR.
    expect(faultHint(3)).toBe(
      'Если связь не вернулась сама, перезагрузите ПК с OPC и MBR и проверьте, что запустился MBR 10.2.6',
    )
    expect(faultHint(98)).toMatch(/10\.2\.6/)
    expect(faultHint(99)).toMatch(/OPC и MBR/)
    expect(faultHint(42)).toBeNull()
  })
})

describe('formatDuration', () => {
  it('rounds to minutes and switches units', () => {
    expect(formatDuration(0)).toBe('меньше минуты')
    expect(formatDuration(20 * 1000)).toBe('меньше минуты')
    expect(formatDuration(4 * MIN + 30 * 1000)).toBe('5 мин')
    expect(formatDuration(59 * MIN)).toBe('59 мин')
    expect(formatDuration(60 * MIN)).toBe('1 ч')
    expect(formatDuration(19 * HOUR + 7 * MIN)).toBe('19 ч 7 мин')
    expect(formatDuration(26 * HOUR)).toBe('1 сут 2 ч')
    expect(formatDuration(48 * HOUR)).toBe('2 сут')
  })
})

describe('formatFaultPeriod', () => {
  it('same local day — one date, two times', () => {
    const start = new Date(2026, 11, 9, 16, 14).getTime()
    const end = new Date(2026, 11, 9, 16, 18).getTime()
    expect(formatFaultPeriod(start, end)).toBe('09.12 16:14–16:18')
  })

  it('within one minute — a single time', () => {
    const start = new Date(2026, 11, 14, 22, 54, 21).getTime()
    const end = new Date(2026, 11, 14, 22, 54, 36).getTime()
    expect(formatFaultPeriod(start, end)).toBe('14.12 22:54')
  })

  it('different days — both dates', () => {
    const start = new Date(2026, 10, 29, 21, 37).getTime()
    const end = new Date(2026, 10, 30, 16, 44).getTime()
    expect(formatFaultPeriod(start, end)).toBe('29.11 21:37 – 30.11 16:44')
  })
})

describe('bucketStep and withSeriesGaps', () => {
  it('step is the smallest spacing between neighbouring points', () => {
    expect(bucketStep([point(0, 1), point(1, 1), point(3, 1)])).toBe(HOUR)
    expect(bucketStep([point(0, 1), point(6, 1), point(12, 1)])).toBe(6 * HOUR)
    expect(bucketStep([point(0, 1)])).toBeNull()
  })

  it('missing buckets become empty points, so the line breaks instead of jumping the gap', () => {
    const filled = withSeriesGaps([point(0, 1), point(1, 2), point(4, 3)])
    expect(filled.map((p) => p.ts)).toEqual([0, 1, 2, 3, 4].map((h) => iso(at(h))))
    expect(filled[2].avg_level).toBeNull()
    expect(filled[3].mass).toBeNull()
    expect(filled[4].avg_level).toBe(3)
  })

  it('a regular series is returned as is', () => {
    const series = [point(0, 1), point(6, 2), point(12, 3)]
    expect(withSeriesGaps(series)).toEqual(series)
  })
})

describe('faultWashes', () => {
  // t — start of an hourly bucket.
  const pts = (flags: boolean[]) => flags.map((hasData, h) => ({ t: at(h), hasData }))

  it('a gap without a fault is a neutral shade over the buckets without data', () => {
    expect(faultWashes(pts([true, false, false, true]), [], HOUR)).toEqual([
      { x1: at(1), x2: at(3), kind: null },
    ])
  })

  it('a gap covered by a fault takes its kind; buckets with data are never shaded', () => {
    const washes = faultWashes(
      pts([true, true, false, false, true, true]),
      [fault(at(1) + 37 * MIN, at(4) + 10 * MIN, 2)],
      HOUR,
    )
    expect(washes).toEqual([{ x1: at(2), x2: at(4), kind: 'link' }])
  })

  it('two faults inside one gap split it at the start of the second', () => {
    const washes = faultWashes(
      pts([true, false, false, false, true]),
      [fault(at(1), at(2) + 44 * MIN, 2), fault(at(2) + 47 * MIN, at(3) + 47 * MIN, 99)],
      HOUR,
    )
    expect(washes).toEqual([
      { x1: at(1), x2: at(2) + 47 * MIN, kind: 'link' },
      { x1: at(2) + 47 * MIN, x2: at(4), kind: 'zeros' },
    ])
  })

  it('a short fault inside an hour with data draws no shade', () => {
    expect(
      faultWashes(pts([true, true, true]), [fault(at(1) + 14 * MIN, at(1) + 18 * MIN, 99)], HOUR),
    ).toEqual([])
  })

  it('gaps at the edges of the series cover their buckets', () => {
    expect(faultWashes(pts([false, true, false]), [], HOUR)).toEqual([
      { x1: at(0), x2: at(1), kind: null },
      { x1: at(2), x2: at(3), kind: null },
    ])
  })
})

describe('chartPoints', () => {
  const hasLevel = (p: { avg_level: number | null }) => p.avg_level != null

  it('a bucket is drawn at its middle; the line starts at the edge of the first bucket', () => {
    const pts = chartPoints([point(0, 1), point(1, 2), point(2, 3)], HOUR, hasLevel)
    expect(pts.map((p) => p.t)).toEqual([at(0), at(0.5), at(1.5), at(2.5)])
    expect(pts.map((p) => p.bucketStart)).toEqual([at(0), at(0), at(1), at(2)])
  })

  it('next to a gap the line reaches the bucket edge, and the empty bucket gets edge points', () => {
    const pts = chartPoints([point(0, 1), point(1, null), point(2, 3)], HOUR, hasLevel)
    expect(pts.map((p) => p.t)).toEqual([
      at(0),
      at(0.5),
      at(1),
      at(1) + 1,
      at(1.5),
      at(2) - 1,
      at(2),
      at(2.5),
    ])
    expect(pts.map((p) => p.avg_level)).toEqual([1, 1, 1, null, null, null, 3, 3])
    // The carried ends stand for their own bucket.
    expect(pts[2].bucketStart).toBe(at(0))
    expect(pts[6].bucketStart).toBe(at(2))
  })

  it('the last bucket is not carried forward', () => {
    const pts = chartPoints([point(0, 1), point(1, 2)], HOUR, hasLevel)
    expect(pts[pts.length - 1].t).toBe(at(1.5))
  })
})

describe('formatBucket', () => {
  it('shows the hour of a point as a local range', () => {
    expect(formatBucket(new Date(2026, 11, 14, 21, 0).getTime(), HOUR)).toBe('14.12 21:00–22:00')
    expect(formatBucket(new Date(2026, 11, 14, 23, 0).getTime(), HOUR)).toBe('14.12 23:00–00:00')
  })
})

describe('faultsDuring', () => {
  it('returns faults overlapping the bucket [from, from + step)', () => {
    const a = fault(at(1) + 50 * MIN, at(2) + 5 * MIN, 98)
    const b = fault(at(3), at(4), 99)
    expect(faultsDuring([a, b], at(2), HOUR)).toEqual([a])
    expect(faultsDuring([a, b], at(5), HOUR)).toEqual([])
  })
})

describe('laneSegments', () => {
  // 1 px на минуту, область графика — от 100 до 400 px.
  const scale = (ms: number) => 100 + (ms - T0) / MIN
  const left = 100
  const right = 400

  it('maps exact fault times to pixels', () => {
    const [seg] = laneSegments([fault(T0 + 10 * MIN, T0 + 70 * MIN, 2)], scale, left, right)
    expect(seg.x).toBe(110)
    expect(seg.width).toBe(60)
    expect(seg.kind).toBe('link')
  })

  it('a very short fault still gets a visible minimum width', () => {
    const [seg] = laneSegments([fault(T0 + 30 * MIN, T0 + 30 * MIN, 99)], scale, left, right)
    expect(seg.width).toBe(3)
  })

  it('touching segments of different kinds keep a 2px gap between them', () => {
    const segs = laneSegments(
      [fault(T0 + 10 * MIN, T0 + 60 * MIN, 2), fault(T0 + 60 * MIN, T0 + 120 * MIN, 99)],
      scale,
      left,
      right,
    )
    expect(segs[1].x - (segs[0].x + segs[0].width)).toBeGreaterThanOrEqual(2)
  })

  it('segments are clipped to the plot area; ones outside it are dropped', () => {
    const segs = laneSegments(
      [fault(T0 - 120 * MIN, T0 + 20 * MIN, 98), fault(T0 + 500 * MIN, T0 + 600 * MIN, 98)],
      scale,
      left,
      right,
    )
    expect(segs).toHaveLength(1)
    expect(segs[0].x).toBe(100)
    expect(segs[0].width).toBe(20)
  })
})

describe('laneHitAreas', () => {
  const seg = (x: number, width: number): LaneSegment => ({ x, width, kind: 'link', faults: [] })
  const span = (a: { x: number; width: number }) => [a.x, a.x + a.width]

  it('a lone narrow segment gets a target of the minimum width around it', () => {
    const [hit] = laneHitAreas([seg(100, 3)])
    expect(LANE_HIT_MIN_WIDTH).toBe(10)
    expect(span(hit)).toEqual([96.5, 106.5])
  })

  it('a wide segment is its own target', () => {
    expect(span(laneHitAreas([seg(100, 40)])[0])).toEqual([100, 140])
  })

  it('close neighbours split the gap in the middle: no overlap, each covers its own mark', () => {
    const hits = laneHitAreas([seg(100, 3), seg(105, 3), seg(110, 1)])
    // Marks: [100, 103], [105, 108], [110, 111] — gaps meet at 104 and 109.
    expect(hits.map(span)).toEqual([
      [96.5, 104],
      [104, 109],
      [109, 115.5],
    ])
  })

  it('neighbours further apart than the minimum keep the full minimum width', () => {
    const hits = laneHitAreas([seg(100, 3), seg(130, 3)])
    expect(hits.map(span)).toEqual([
      [96.5, 106.5],
      [126.5, 136.5],
    ])
  })
})
