import type { SensorFaultInterval } from '../../types'
import { FAULT_KIND_COLOR, describeFaults } from '../../lib/sensorFaults'

interface Props {
  faults: SensorFaultInterval[]
  /** Point above which the card is drawn, in chart coordinates. */
  anchor: { x: number; y: number }
  chartWidth: number
}

/**
 * Card of a fault from the lane: kind, exact local period with duration, and the action when
 * one is known. Sits above the lane, opens towards the middle of the chart so it stays inside.
 */
export function FaultCard({ faults, anchor, chartWidth }: Props) {
  const info = describeFaults(faults)
  const horizontal =
    anchor.x <= chartWidth / 2
      ? { left: Math.max(0, anchor.x - 16) }
      : { right: Math.max(0, chartWidth - anchor.x - 16) }
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-10 w-max max-w-[300px] rounded border border-surface-3 bg-surface-1 px-3 py-2 text-xs shadow-lg"
      style={{ ...horizontal, top: anchor.y, transform: 'translateY(calc(-100% - 8px))' }}
    >
      <div className="flex items-center gap-2 font-medium text-slate-100">
        <span
          aria-hidden
          className="inline-block h-1.5 w-3 shrink-0 rounded-[1px]"
          style={{ background: FAULT_KIND_COLOR[info.kind] }}
        />
        {info.title}
      </div>
      <div className="mt-0.5 tabular-nums text-slate-400">
        {info.period} · {info.duration}
      </div>
      {info.hint && (
        <div data-fault-hint className="mt-1 text-slate-300">
          {info.hint}
        </div>
      )}
    </div>
  )
}
