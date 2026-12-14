import type { BunkerStats } from '../types'
import { sensorStatusText } from './alerts'

export type FaultBandKind = 'empty' | 'partial'

/** A period of sensor fault, drawn as a translucent red band on the history charts. */
export interface FaultBand {
  /** Left edge in epoch milliseconds. */
  x1: number
  /** Right edge in epoch milliseconds. */
  x2: number
  /** ts of the first faulty point. */
  from: string
  /** ts of the last faulty point. */
  to: string
  /** Fault code shared by the whole run. */
  status: number
  /** empty — no values at all; partial — the hour has values but the sensor failed part of it. */
  kind: FaultBandKind
}

/** Half of an hourly bucket: a point covers an hour centred on its timestamp. */
export const FAULT_BAND_HALF_MS = 30 * 60 * 1000

export const FAULT_BAND_FILL = '#ef4444'
export const FAULT_BAND_OPACITY: Record<FaultBandKind, number> = { empty: 0.22, partial: 0.08 }

type SeriesPoint = Pick<
  BunkerStats['series'][number],
  'ts' | 'sensor_status' | 'avg_level' | 'min_level' | 'max_level' | 'mass' | 'volume'
>

/** Fault code of a point, or null when the point is not faulty. */
function faultCode(point: SeriesPoint): number | null {
  const code = point.sensor_status
  return code != null && code >= 1 ? code : null
}

/** An hour is empty when every measured value is null. */
function pointKind(point: SeriesPoint): FaultBandKind {
  const empty =
    point.avg_level === null &&
    point.min_level === null &&
    point.max_level === null &&
    point.mass === null &&
    point.volume === null
  return empty ? 'empty' : 'partial'
}

const HOUR_MS = 2 * FAULT_BAND_HALF_MS

/**
 * Consecutive points with the same sensor fault code (>= 1) and the same kind form one band.
 * A run is interrupted by a code or kind change, a point without a fault, or a gap between
 * adjacent points longer than an hour. Partial bands span ±half an hour around their points.
 * Empty bands reach a neighbouring normal point so they cover the whole line gap; otherwise
 * they are clamped to ±half an hour and touch adjacent faulty bands without overlapping.
 * Pure — no JSX.
 */
export function faultBands(series: SeriesPoint[]): FaultBand[] {
  const bands: FaultBand[] = []
  let runStart: number | null = null
  let runCode = 0
  let runKind: FaultBandKind = 'empty'

  const close = (start: number, end: number) => {
    const from = series[start].ts
    const to = series[end].ts
    const fromMs = Date.parse(from)
    const toMs = Date.parse(to)

    let x1: number
    let x2: number

    if (runKind === 'partial') {
      x1 = fromMs - FAULT_BAND_HALF_MS
      x2 = toMs + FAULT_BAND_HALF_MS
    } else {
      const prev = start > 0 ? series[start - 1] : null
      const prevAdjacent = prev !== null && fromMs - Date.parse(prev.ts) <= HOUR_MS
      x1 =
        prev !== null && prevAdjacent && faultCode(prev) === null
          ? Date.parse(prev.ts)
          : fromMs - FAULT_BAND_HALF_MS

      const next = end + 1 < series.length ? series[end + 1] : null
      const nextAdjacent = next !== null && Date.parse(next.ts) - toMs <= HOUR_MS
      x2 =
        next !== null && nextAdjacent && faultCode(next) === null
          ? Date.parse(next.ts)
          : toMs + FAULT_BAND_HALF_MS
    }

    bands.push({ x1, x2, from, to, status: runCode, kind: runKind })
  }

  for (let i = 0; i < series.length; i++) {
    const code = faultCode(series[i])
    const kind = pointKind(series[i])

    if (runStart !== null) {
      const gap = Date.parse(series[i].ts) - Date.parse(series[i - 1].ts)
      if (code !== runCode || kind !== runKind || gap > HOUR_MS) {
        close(runStart, i - 1)
        runStart = null
      }
    }

    if (code !== null && runStart === null) {
      runStart = i
      runCode = code
      runKind = kind
    }
  }

  if (runStart !== null) {
    close(runStart, series.length - 1)
  }

  return bands
}

/** Operator-facing reason for a fault band, using the same texts as the sensor alert. */
export function faultReasonText(code: number): string {
  return `Сбой датчика: ${sensorStatusText(code)}`
}
