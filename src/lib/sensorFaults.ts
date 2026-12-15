import type { BunkerStats, SensorFaultInterval } from '../types'

/**
 * Sensor faults on the history charts. Pure logic, no JSX.
 *
 * Exact fault intervals come from the backend (`/stats` → `faults`). They are drawn as a thin
 * lane under the plot (one segment per fault, coloured by kind, exact times). Inside the plot
 * only real gaps of the line are shaded, so a fault never covers values that were measured.
 */

/** Kind of a fault: what went wrong, as the operator acts on it. */
export type FaultKind = 'link' | 'mbr' | 'zeros' | 'other'

/** Order of kinds in the legend. */
export const FAULT_KIND_ORDER: readonly FaultKind[] = ['link', 'mbr', 'zeros', 'other']

/**
 * Colours of fault kinds. Checked with the dataviz palette validator on the card surface
 * #161b22 (dark): between themselves ΔE ≥ 24 (normal vision), ≥ 12 (colour-blind); against the
 * chart lines ≥ 19.5 / ≥ 14.9; contrast with the surface ≥ 3:1. `other` is a neutral grey.
 */
export const FAULT_KIND_COLOR: Record<FaultKind, string> = {
  link: '#dc3c3d',
  mbr: '#c026d3',
  zeros: '#0a8d83',
  other: '#8b949e',
}

/** Short names of kinds for the legend. */
export const FAULT_KIND_LABEL: Record<FaultKind, string> = {
  link: 'Нет связи',
  mbr: 'MBR считает неверно',
  zeros: 'Нулевые данные',
  other: 'Другой сбой',
}

/** Shade of a gap in the line that no known fault explains (no telemetry at all). */
export const GAP_WASH_COLOR = '#94a3b8'
export const GAP_WASH_OPACITY = 0.06
/** Shade of a gap explained by a fault, in the colour of its kind. */
export const FAULT_WASH_OPACITY = 0.14

const FAULT_TITLE: Record<number, string> = {
  1: 'Нет обмена с MBR',
  2: 'Нет связи с радаром (RS485)',
  3: 'Нет связи с радаром и MBR',
  98: 'MBR считает неверно',
  99: 'Нулевые данные от радара',
}

/**
 * What the operator does about a fault. Link faults follow the edge history
 * (notes/sensor-glitches-2026-12-01.md, §Е): an RS485 break has only ever ended with a reboot of
 * the PC, never with a restart of OPC; «no exchange» means MBR is not running or hung.
 */
const FAULT_HINT: Record<number, string> = {
  1: 'Проверьте, что MBR запущен (нужна 10.2.6); если запущен — перезапустите его',
  2: 'Если связь не вернулась сама, перезагрузите ПК с OPC и MBR (перезапуск OPC не помогает)',
  3: 'Если связь не вернулась сама, перезагрузите ПК с OPC и MBR и проверьте, что запустился MBR 10.2.6',
  98: 'Проверьте версию MBR (нужна 10.2.6) и перезапустите его',
  99: 'Проверьте OPC и MBR',
}

/** Action for a group of one kind with different codes: only link faults have several codes. */
const KIND_HINT: Partial<Record<FaultKind, string>> = {
  link: FAULT_HINT[3],
}

export function faultKind(code: number): FaultKind {
  if (code >= 1 && code <= 3) return 'link'
  if (code === 98) return 'mbr'
  if (code === 99) return 'zeros'
  return 'other'
}

/** Operator-facing name of a fault code. */
export function faultTitle(code: number): string {
  return FAULT_TITLE[code] ?? `Сбой датчика (код ${code})`
}

/** What to do about the fault, when there is a known action; otherwise null. */
export function faultHint(code: number): string | null {
  return FAULT_HINT[code] ?? null
}

/** Kinds present among the faults, in legend order. */
export function presentFaultKinds(faults: readonly SensorFaultInterval[]): FaultKind[] {
  const present = new Set(faults.map((f) => faultKind(f.sensor_status)))
  return FAULT_KIND_ORDER.filter((kind) => present.has(kind))
}

const MINUTE_MS = 60 * 1000

/** Duration in words: minutes up to an hour, hours and minutes up to a day, then days and hours. */
export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS)
  if (minutes < 1) return 'меньше минуты'
  if (minutes < 60) return `${minutes} мин`
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return rest > 0 ? `${hours} ч ${rest} мин` : `${hours} ч`
  }
  const totalHours = Math.round(minutes / 60)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return hours > 0 ? `${days} сут ${hours} ч` : `${days} сут`
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function localDate(date: Date): string {
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}`
}

function localClock(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/**
 * Local period: «09.12 16:14–16:18» within a day, «29.11 21:37 – 30.11 16:44» across days,
 * «09.12 16:14» within one minute.
 */
export function formatFaultPeriod(startMs: number, endMs: number): string {
  const start = new Date(startMs)
  const end = new Date(endMs)
  if (start.toDateString() === end.toDateString() && localClock(start) === localClock(end)) {
    return `${localDate(start)} ${localClock(start)}`
  }
  if (start.toDateString() === end.toDateString()) {
    return `${localDate(start)} ${localClock(start)}–${localClock(end)}`
  }
  return `${localDate(start)} ${localClock(start)} – ${localDate(end)} ${localClock(end)}`
}

/** Local bucket of a chart point: «14.12 21:00–22:00». */
export function formatBucket(startMs: number, stepMs: number): string {
  const start = new Date(startMs)
  return `${localDate(start)} ${localClock(start)}–${localClock(new Date(startMs + stepMs))}`
}

/** «1 сбой», «3 сбоя», «5 сбоев». */
export function faultCountText(n: number): string {
  const mod10 = n % 10
  const mod100 = n % 100
  let word = 'сбоев'
  if (mod10 === 1 && mod100 !== 11) word = 'сбой'
  else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) word = 'сбоя'
  return `${n} ${word}`
}

/** Title, period and duration of one fault or of a group of faults of one kind. */
export function describeFaults(faults: readonly SensorFaultInterval[]): {
  kind: FaultKind
  title: string
  hint: string | null
  period: string
  duration: string
} {
  const first = faults[0]
  const last = faults[faults.length - 1]
  const code = first.sensor_status
  const sameCode = faults.every((f) => f.sensor_status === code)
  const kind = faultKind(code)
  const total = faults.reduce((sum, f) => sum + (Date.parse(f.end) - Date.parse(f.start)), 0)
  return {
    kind,
    title: sameCode ? faultTitle(code) : FAULT_KIND_LABEL[kind],
    hint: sameCode ? faultHint(code) : (KIND_HINT[kind] ?? null),
    period: formatFaultPeriod(Date.parse(first.start), Date.parse(last.end)),
    duration:
      faults.length > 1
        ? `${faultCountText(faults.length)}, всего ${formatDuration(total)}`
        : formatDuration(total),
  }
}

type SeriesPoint = BunkerStats['series'][number]

/** Bucket of the series: the smallest distance between neighbouring points; null below 2 points. */
export function bucketStep(series: readonly { ts: string }[]): number | null {
  let step: number | null = null
  for (let i = 1; i < series.length; i++) {
    const d = Date.parse(series[i].ts) - Date.parse(series[i - 1].ts)
    if (d > 0 && (step == null || d < step)) step = d
  }
  return step
}

/**
 * Inserts empty points for missing buckets, so that the line breaks over a period without data
 * instead of joining its ends with a straight segment (historians do the same).
 */
export function withSeriesGaps(series: SeriesPoint[]): SeriesPoint[] {
  const step = bucketStep(series)
  if (step == null) return series
  const out: SeriesPoint[] = []
  for (let i = 0; i < series.length; i++) {
    if (i > 0) {
      const prev = Date.parse(series[i - 1].ts)
      const next = Date.parse(series[i].ts)
      for (let t = prev + step; t < next - step / 2; t += step) {
        out.push({
          ts: new Date(t).toISOString(),
          avg_level: null,
          min_level: null,
          max_level: null,
          mass: null,
          volume: null,
          sensor_status: null,
        })
      }
    }
    out.push(series[i])
  }
  return out.length === series.length ? series : out
}

/** A shaded gap of the line in the plot: the buckets without data. */
export interface FaultWash {
  x1: number
  x2: number
  /** Kind of the fault that explains the gap; null — no known fault (no telemetry at all). */
  kind: FaultKind | null
}

function overlaps(f: SensorFaultInterval, from: number, to: number): boolean {
  return Date.parse(f.start) < to && Date.parse(f.end) >= from
}

/**
 * Gaps of the line: runs of buckets without data, from the start of the first to the end of the
 * last (`t` — start of a bucket). The line is carried to these edges (see chartPoints), so the
 * shade begins exactly where the line stops. A gap takes the colour of the fault covering it;
 * several faults split it at the start of each next kind.
 */
export function faultWashes(
  buckets: readonly { t: number; hasData: boolean }[],
  faults: readonly SensorFaultInterval[],
  step: number,
): FaultWash[] {
  const sorted = [...faults].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const washes: FaultWash[] = []
  let i = 0
  while (i < buckets.length) {
    if (buckets[i].hasData) {
      i++
      continue
    }
    let j = i
    while (j + 1 < buckets.length && !buckets[j + 1].hasData) j++
    const x1 = buckets[i].t
    const x2 = buckets[j].t + step
    const covering = sorted.filter((f) => overlaps(f, x1, x2))
    if (covering.length === 0) {
      washes.push({ x1, x2, kind: null })
    } else {
      let from = x1
      let kind = faultKind(covering[0].sensor_status)
      for (const f of covering.slice(1)) {
        const next = faultKind(f.sensor_status)
        if (next === kind) continue
        const split = Math.min(Math.max(Date.parse(f.start), x1), x2)
        if (split > from) {
          washes.push({ x1: from, x2: split, kind })
          from = split
        }
        kind = next
      }
      washes.push({ x1: from, x2, kind })
    }
    i = j + 1
  }
  return washes
}

/** A point of a chart line: `t` — where it is drawn, `bucketStart` — the hour it stands for. */
export type ChartPoint = SeriesPoint & { t: number; bucketStart: number }

/** Offset of the edge points of an empty bucket, so the tooltip switches right at its edge. */
const EDGE_MS = 1

/**
 * Points of the chart lines. A bucket is drawn at its middle: an hourly average belongs to the
 * whole hour. Next to a gap the line is carried flat to the edge of its bucket, and an empty
 * bucket gets points at its edges: the line stops exactly where the gap shade starts, and the
 * tooltip says «Нет данных» exactly over the shade. The line also starts at the edge of the
 * first bucket; the last one is not carried forward (it is the current, unfinished hour).
 */
export function chartPoints(
  series: readonly SeriesPoint[],
  step: number,
  hasData: (point: SeriesPoint) => boolean,
): ChartPoint[] {
  const out: ChartPoint[] = []
  for (let i = 0; i < series.length; i++) {
    const p = series[i]
    const start = Date.parse(p.ts)
    const at = (t: number): ChartPoint => ({ ...p, t, bucketStart: start })
    const prev = i > 0 ? hasData(series[i - 1]) : null
    const next = i + 1 < series.length ? hasData(series[i + 1]) : null
    if (hasData(p)) {
      if (prev !== true) out.push(at(start))
      out.push(at(start + step / 2))
      if (next === false) out.push(at(start + step))
    } else {
      if (prev === true) out.push(at(start + EDGE_MS))
      out.push(at(start + step / 2))
      if (next === true) out.push(at(start + step - EDGE_MS))
    }
  }
  return out
}

/** Faults that overlap the bucket [from, from + step). */
export function faultsDuring(
  faults: readonly SensorFaultInterval[],
  from: number,
  step: number,
): SensorFaultInterval[] {
  return faults.filter((f) => overlaps(f, from, from + step))
}

/** A segment of the fault lane in pixels; neighbouring faults of one kind may share it. */
export interface LaneSegment {
  x: number
  width: number
  kind: FaultKind
  faults: SensorFaultInterval[]
}

/** Shorter faults are widened to this, so that a few minutes stay visible on a month. */
export const LANE_MIN_WIDTH = 3
/** Gap of the surface colour between touching segments of different kinds. */
export const LANE_GAP = 2

/**
 * Lane segments for faults at exact times, clipped to the plot [left, right]. Faults of one kind
 * that would touch on screen merge into one segment; different kinds keep a 2px gap.
 */
export function laneSegments(
  faults: readonly SensorFaultInterval[],
  scale: (ms: number) => number,
  left: number,
  right: number,
): LaneSegment[] {
  const sorted = [...faults].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const segments: LaneSegment[] = []
  for (const fault of sorted) {
    let x1 = scale(Date.parse(fault.start))
    let x2 = scale(Date.parse(fault.end))
    if (!Number.isFinite(x1) || !Number.isFinite(x2) || x2 < left || x1 > right) continue
    x1 = Math.max(x1, left)
    x2 = Math.min(x2, right)
    if (x2 - x1 < LANE_MIN_WIDTH) {
      const centre = (x1 + x2) / 2
      x1 = Math.min(Math.max(centre - LANE_MIN_WIDTH / 2, left), right - LANE_MIN_WIDTH)
      x2 = x1 + LANE_MIN_WIDTH
    }
    const kind = faultKind(fault.sensor_status)
    const prev = segments[segments.length - 1]
    if (prev) {
      const prevEnd = prev.x + prev.width
      if (x1 - prevEnd < LANE_GAP) {
        if (prev.kind === kind) {
          prev.width = Math.max(prevEnd, x2) - prev.x
          prev.faults.push(fault)
          continue
        }
        if (x1 - LANE_GAP - prev.x >= 1) {
          prev.width = x1 - LANE_GAP - prev.x
        } else {
          x1 = prevEnd + LANE_GAP
          x2 = Math.max(x2, x1 + 1)
        }
      }
    }
    segments.push({ x: x1, width: x2 - x1, kind, faults: [fault] })
  }
  return segments
}

/** Least width of the pointer target of a lane segment, so that a 3px mark is easy to hover. */
export const LANE_HIT_MIN_WIDTH = 10

/**
 * Pointer targets of lane segments (sorted, not overlapping, as laneSegments gives them): at least
 * LANE_HIT_MIN_WIDTH around a segment, but never past the middle of the gap to a neighbour — so a
 * segment never takes the pointer over the mark of another one.
 */
export function laneHitAreas(segments: readonly LaneSegment[]): { x: number; width: number }[] {
  return segments.map((seg, i) => {
    const end = seg.x + seg.width
    const centre = seg.x + seg.width / 2
    const half = Math.max(seg.width, LANE_HIT_MIN_WIDTH) / 2
    const prev = segments[i - 1]
    const next = segments[i + 1]
    const minX = prev ? (prev.x + prev.width + seg.x) / 2 : -Infinity
    const maxX = next ? (end + next.x) / 2 : Infinity
    const x1 = Math.min(seg.x, Math.max(centre - half, minX))
    const x2 = Math.max(end, Math.min(centre + half, maxX))
    return { x: x1, width: x2 - x1 }
  })
}
