import type { ReactNode } from 'react'
import type { SensorFaultInterval } from '../../types'
import {
  FAULT_KIND_COLOR,
  FAULT_KIND_LABEL,
  faultKind,
  faultTitle,
  type FaultKind,
} from '../../lib/sensorFaults'

/** Colour key of a fault kind: a short bar, like the segments of the fault lane. */
export function FaultSwatch({ kind }: { kind: FaultKind }) {
  return (
    <span
      aria-hidden
      className="inline-block h-1.5 w-3 shrink-0 rounded-[1px]"
      style={{ background: FAULT_KIND_COLOR[kind] }}
    />
  )
}

/** Colour key of a series: a short line. */
export function LineSwatch({ color }: { color: string }) {
  return (
    <svg aria-hidden width="14" height="2" className="shrink-0">
      <line x1="0" y1="1" x2="14" y2="1" stroke={color} strokeWidth="2" />
    </svg>
  )
}

interface LegendEntry {
  value?: unknown
  color?: string
}

/**
 * Legend of a history chart: the lines, then — only when the period has faults — «Сбои:» and
 * the kinds present, keyed like the segments of the fault lane under the plot. Text stays
 * neutral; colour sits on the keys.
 */
export function ChartLegend({
  payload,
  labelOf,
  faultKinds,
}: {
  payload?: readonly LegendEntry[]
  labelOf: (value: string) => string
  faultKinds: readonly FaultKind[]
}) {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 text-[11px] text-slate-400">
      {payload?.map((entry) => (
        <li key={String(entry.value)} className="flex items-center gap-1.5">
          <LineSwatch color={entry.color ?? '#94a3b8'} />
          {labelOf(String(entry.value))}
        </li>
      ))}
      {faultKinds.length > 0 && (
        <>
          <li aria-hidden className="h-3 w-px bg-surface-3" />
          <li className="text-slate-500">Сбои:</li>
        </>
      )}
      {faultKinds.map((kind) => (
        <li key={kind} className="flex items-center gap-1.5">
          <FaultSwatch kind={kind} />
          {FAULT_KIND_LABEL[kind]}
        </li>
      ))}
    </ul>
  )
}

/** Frame of a chart tooltip with the time of the bucket on top. */
export function TooltipFrame({ date, children }: { date: string; children: ReactNode }) {
  return (
    <div className="rounded border border-surface-3 bg-surface-1 px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 text-slate-400">{date}</div>
      {children}
    </div>
  )
}

/** Hour without values: says so and names the faults of that hour, if any. */
export function NoDataBody({ faults }: { faults: readonly SensorFaultInterval[] }) {
  const codes = [...new Set(faults.map((f) => f.sensor_status))]
  return (
    <>
      <div className="text-slate-200">Нет данных</div>
      {codes.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {codes.map((code) => (
            <li key={code} className="flex items-center gap-2 text-slate-300">
              <FaultSwatch kind={faultKind(code)} />
              {faultTitle(code)}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
