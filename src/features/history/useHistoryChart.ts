import { useMemo, useState } from 'react'
import type { BunkerStats } from '../../types'
import {
  bucketStep,
  chartPoints,
  faultWashes,
  presentFaultKinds,
  withSeriesGaps,
  type ChartPoint,
} from '../../lib/sensorFaults'
import { timeTicks } from '../../lib/timeTicks'
import type { ActiveFault } from './FaultLane'

type SeriesPoint = BunkerStats['series'][number]

/**
 * Data of a history chart: points at the middle of their buckets (the line breaks over buckets
 * without data and reaches the edges of a gap), shaded gaps, the time axis, fault kinds for the
 * legend and the fault under the pointer. `hasData` must be a stable function: it tells whether
 * the chart has a value at a point.
 */
export function useHistoryChart(stats: BunkerStats, hasData: (point: SeriesPoint) => boolean) {
  const faults = useMemo(() => stats.faults ?? [], [stats.faults])
  const step = useMemo(() => bucketStep(stats.series), [stats.series])
  const buckets = useMemo(() => withSeriesGaps(stats.series), [stats.series])
  const data = useMemo<ChartPoint[]>(
    () =>
      step == null
        ? buckets.map((p) => ({ ...p, t: Date.parse(p.ts), bucketStart: Date.parse(p.ts) }))
        : chartPoints(buckets, step, hasData),
    [buckets, step, hasData],
  )
  const washes = useMemo(
    () =>
      step == null
        ? []
        : faultWashes(
            buckets.map((p) => ({ t: Date.parse(p.ts), hasData: hasData(p) })),
            faults,
            step,
          ),
    [buckets, faults, step, hasData],
  )
  const axis = useMemo(() => {
    const minT = data.length > 0 ? data[0].t : NaN
    const lastT = data.length > 0 ? data[data.length - 1].t : NaN
    // A fault still going on may end after the last point: the axis reaches it.
    const maxT = faults.reduce((max, f) => Math.max(max, Date.parse(f.end)), lastT)
    return { minT, maxT, ticks: timeTicks(minT, maxT) }
  }, [data, faults])
  const faultKinds = useMemo(() => presentFaultKinds(faults), [faults])
  const [activeFault, setActiveFault] = useState<ActiveFault | null>(null)
  return { faults, step, data, washes, axis, faultKinds, activeFault, setActiveFault }
}
