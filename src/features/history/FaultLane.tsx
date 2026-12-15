import type { SensorFaultInterval } from '../../types'
import {
  FAULT_KIND_COLOR,
  describeFaults,
  laneHitAreas,
  laneSegments,
} from '../../lib/sensorFaults'

/** Space between the bottom of the plot and the lane. */
export const LANE_OFFSET = 4
export const LANE_HEIGHT = 6
/** How much lower the time labels go to make room for the lane. */
export const LANE_SPACE = 8

/** The fault under the pointer or keyboard focus, with the point to show its card at. */
export interface ActiveFault {
  faults: SensorFaultInterval[]
  anchor: { x: number; y: number }
  chartWidth: number
}

interface Props {
  // Injected by Recharts <Customized>.
  xAxisMap?: Record<string, { scale?: (value: number) => number }>
  offset?: { left: number; top: number; width: number; height: number }
  width?: number
  // Own.
  faults: SensorFaultInterval[]
  activeFault: ActiveFault | null
  onActivate: (active: ActiveFault | null) => void
}

const HIT_PAD_Y = 5

/**
 * Fault lane under the plot: one segment per fault at exact times, coloured by kind — a state
 * timeline in the manner of Grafana. Segments take hover and keyboard focus; the card is drawn
 * by the chart (HTML over the SVG).
 */
export function FaultLane({ xAxisMap, offset, width, faults, activeFault, onActivate }: Props) {
  const scale = xAxisMap ? Object.values(xAxisMap)[0]?.scale : undefined
  if (!scale || !offset || faults.length === 0) return null

  const left = offset.left
  const right = offset.left + offset.width
  const y = offset.top + offset.height + LANE_OFFSET
  const segments = laneSegments(faults, scale, left, right)
  // Pointer targets wider than a thin mark, but split between close neighbours.
  const hits = laneHitAreas(segments)
  const activeStart = activeFault?.faults[0]?.start

  return (
    <g>
      <rect x={left} y={y} width={offset.width} height={LANE_HEIGHT} rx={1} fill="#1c2230" />
      <g role="list" aria-label="Сбои датчика">
        {segments.map((seg, i) => {
          const info = describeFaults(seg.faults)
          const hit = hits[i]
          const activate = () =>
            onActivate({
              faults: seg.faults,
              anchor: { x: seg.x + seg.width / 2, y },
              chartWidth: width ?? right,
            })
          const deactivate = () => onActivate(null)
          return (
            <g
              key={seg.faults[0].start}
              role="listitem"
              tabIndex={0}
              aria-label={`${info.title}: ${info.period}, ${info.duration}`}
              style={{ outline: 'none' }}
              onMouseEnter={activate}
              onMouseLeave={deactivate}
              onFocus={activate}
              onBlur={deactivate}
            >
              <rect
                data-fault-mark
                data-kind={seg.kind}
                x={seg.x}
                y={y}
                width={seg.width}
                height={LANE_HEIGHT}
                rx={1}
                fill={FAULT_KIND_COLOR[seg.kind]}
              />
              {activeStart === seg.faults[0].start && (
                <rect
                  x={seg.x - 2}
                  y={y - 2}
                  width={seg.width + 4}
                  height={LANE_HEIGHT + 4}
                  rx={2}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth={1}
                  pointerEvents="none"
                />
              )}
              <rect
                data-fault-hit
                x={hit.x}
                y={y - HIT_PAD_Y}
                width={hit.width}
                height={LANE_HEIGHT + 2 * HIT_PAD_Y}
                fill="transparent"
              />
            </g>
          )
        })}
      </g>
    </g>
  )
}
