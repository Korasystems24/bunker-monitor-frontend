import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceArea,
  ResponsiveContainer,
  Customized,
} from 'recharts'
import type { BunkerStats, SensorFaultInterval } from '../../types'
import { UNITS } from '../../config'
import { formatDateTimeShort } from '../../lib/formatters'
import {
  FAULT_KIND_COLOR,
  FAULT_WASH_OPACITY,
  GAP_WASH_COLOR,
  GAP_WASH_OPACITY,
  faultsDuring,
  formatBucket,
} from '../../lib/sensorFaults'
import { formatTimeTick } from '../../lib/timeTicks'
import { ChartLegend, LineSwatch, NoDataBody, TooltipFrame } from './chartParts'
import { FaultCard } from './FaultCard'
import { FaultLane, LANE_SPACE } from './FaultLane'
import { useHistoryChart } from './useHistoryChart'

interface Props {
  stats: BunkerStats
}

interface TooltipEntry {
  name: string
  value: number | null
  color: string
  payload?: { bucketStart?: number }
}

const MASS_COLOR = '#a78bfa'
const VOLUME_COLOR = '#34d399'

const CHART_HEIGHT = 200

function legendLabel(name: string): string {
  return name === 'mass' ? `Масса, ${UNITS.mass}` : `Объём, ${UNITS.volume}`
}

function hasMassOrVolume(p: BunkerStats['series'][number]): boolean {
  return p.mass != null || p.volume != null
}

/** Tooltip of an hourly point: values, or «Нет данных» with the faults of that hour. */
export function MassVolumeTooltip({
  active,
  payload,
  label,
  faults = [],
  step = null,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string | number
  faults?: readonly SensorFaultInterval[]
  step?: number | null
}) {
  if (!active || !payload?.length || label == null) return null
  // The hour the point stands for (points are drawn at the middle of their hour).
  const t = payload[0].payload?.bucketStart ?? Number(label)
  const date = step == null ? formatDateTimeShort(new Date(t).toISOString()) : formatBucket(t, step)
  const values = payload.filter((p): p is TooltipEntry & { value: number } => p.value != null)
  if (values.length === 0) {
    return (
      <TooltipFrame date={date}>
        <NoDataBody faults={step == null ? [] : faultsDuring(faults, t, step)} />
      </TooltipFrame>
    )
  }
  return (
    <TooltipFrame date={date}>
      {values.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-slate-300">
          <LineSwatch color={p.color} />
          {p.name === 'mass' ? 'Масса' : 'Объём'}:{' '}
          <span className="font-semibold tabular-nums text-slate-100">
            {p.value.toFixed(p.name === 'mass' ? 3 : 2)}{' '}
            {p.name === 'mass' ? UNITS.mass : UNITS.volume}
          </span>
        </div>
      ))}
    </TooltipFrame>
  )
}

export function MassVolumeChart({ stats }: Props) {
  const { faults, step, data, washes, axis, faultKinds, activeFault, setActiveFault } =
    useHistoryChart(stats, hasMassOrVolume)
  const lane = faults.length > 0 ? LANE_SPACE : 0
  return (
    <div className="rounded-lg border border-surface-3 bg-surface-1 p-4">
      <h3 className="mb-4 text-sm font-semibold text-slate-300">
        Масса ({UNITS.mass}) и объём ({UNITS.volume})
      </h3>
      <div className="relative">
        <ResponsiveContainer width="100%" height={CHART_HEIGHT + lane}>
          <ComposedChart
            data={data}
            margin={{ top: 4, right: 48, left: 0, bottom: 0 }}
            onMouseLeave={() => setActiveFault(null)}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={[axis.minT, axis.maxT]}
              ticks={axis.ticks}
              tickFormatter={(v: number) => formatTimeTick(v, axis.maxT - axis.minT)}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              axisLine={{ stroke: '#475569' }}
              tickLine={false}
              tickMargin={2 + lane}
              height={30 + lane}
              minTickGap={60}
            />
            {/* Left Y axis — mass */}
            <YAxis
              yAxisId="mass"
              tickFormatter={(v: number) => v.toFixed(1)}
              tick={{ fill: MASS_COLOR, fontSize: 11 }}
              axisLine={{ stroke: '#475569' }}
              tickLine={false}
              width={40}
            />
            {/* Right Y axis — volume */}
            <YAxis
              yAxisId="volume"
              orientation="right"
              tickFormatter={(v: number) => v.toFixed(1)}
              tick={{ fill: VOLUME_COLOR, fontSize: 11 }}
              axisLine={{ stroke: '#475569' }}
              tickLine={false}
              width={44}
            />
            {washes.map((w) => (
              <ReferenceArea
                key={`${w.x1}-${w.x2}`}
                yAxisId="mass"
                x1={w.x1}
                x2={w.x2}
                fill={w.kind ? FAULT_KIND_COLOR[w.kind] : GAP_WASH_COLOR}
                fillOpacity={w.kind ? FAULT_WASH_OPACITY : GAP_WASH_OPACITY}
                stroke="none"
                ifOverflow="hidden"
              />
            ))}
            <Tooltip
              content={<MassVolumeTooltip faults={faults} step={step} />}
              filterNull={false}
            />
            <Legend content={<ChartLegend labelOf={legendLabel} faultKinds={faultKinds} />} />
            <Line
              yAxisId="mass"
              type="monotone"
              dataKey="mass"
              stroke={MASS_COLOR}
              strokeWidth={2}
              dot={false}
              name="mass"
              isAnimationActive={false}
            />
            <Line
              yAxisId="volume"
              type="monotone"
              dataKey="volume"
              stroke={VOLUME_COLOR}
              strokeWidth={2}
              dot={false}
              name="volume"
              isAnimationActive={false}
            />
            <Customized
              component={
                <FaultLane faults={faults} activeFault={activeFault} onActivate={setActiveFault} />
              }
            />
          </ComposedChart>
        </ResponsiveContainer>
        {activeFault && (
          <FaultCard
            faults={activeFault.faults}
            anchor={activeFault.anchor}
            chartWidth={activeFault.chartWidth}
          />
        )}
      </div>
    </div>
  )
}
