import {
  LineChart,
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

const LEVEL_META = {
  min_level: { label: 'Минимум', color: '#60a5fa' },
  avg_level: { label: 'Среднее', color: '#34d399' },
  max_level: { label: 'Максимум', color: '#fb923c' },
} as const

const ORDER = ['max_level', 'avg_level', 'min_level']

const CHART_HEIGHT = 220

function levelLabel(name: string): string {
  return LEVEL_META[name as keyof typeof LEVEL_META]?.label ?? name
}

function hasLevel(p: BunkerStats['series'][number]): boolean {
  return p.max_level != null || p.avg_level != null || p.min_level != null
}

/**
 * Tooltip of an hourly point: values, or «Нет данных» with the faults of that hour. Faults
 * themselves are shown by the lane under the plot, with their exact times.
 */
export function LevelTooltip({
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
  const values = payload
    .filter((p): p is TooltipEntry & { value: number } => p.value != null)
    .sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name))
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
          {levelLabel(p.name)}:{' '}
          <span className="font-semibold tabular-nums text-slate-100">
            {p.value.toFixed(2)} {UNITS.level}
          </span>
        </div>
      ))}
    </TooltipFrame>
  )
}

export function LevelChart({ stats }: Props) {
  const { faults, step, data, washes, axis, faultKinds, activeFault, setActiveFault } =
    useHistoryChart(stats, hasLevel)
  const lane = faults.length > 0 ? LANE_SPACE : 0
  return (
    <div className="rounded-lg border border-surface-3 bg-surface-1 p-4">
      <h3 className="mb-4 text-sm font-semibold text-slate-300">Уровень руды, {UNITS.level}</h3>
      <div className="relative">
        <ResponsiveContainer width="100%" height={CHART_HEIGHT + lane}>
          <LineChart
            data={data}
            margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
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
            <YAxis
              tickFormatter={(v: number) => v.toFixed(1)}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              axisLine={{ stroke: '#475569' }}
              tickLine={false}
              width={36}
            />
            {washes.map((w) => (
              <ReferenceArea
                key={`${w.x1}-${w.x2}`}
                x1={w.x1}
                x2={w.x2}
                fill={w.kind ? FAULT_KIND_COLOR[w.kind] : GAP_WASH_COLOR}
                fillOpacity={w.kind ? FAULT_WASH_OPACITY : GAP_WASH_OPACITY}
                stroke="none"
                ifOverflow="hidden"
              />
            ))}
            <Tooltip content={<LevelTooltip faults={faults} step={step} />} filterNull={false} />
            <Legend content={<ChartLegend labelOf={levelLabel} faultKinds={faultKinds} />} />
            <Line
              type="monotone"
              dataKey="max_level"
              stroke={LEVEL_META.max_level.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="avg_level"
              stroke={LEVEL_META.avg_level.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="min_level"
              stroke={LEVEL_META.min_level.color}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Customized
              component={
                <FaultLane faults={faults} activeFault={activeFault} onActivate={setActiveFault} />
              }
            />
          </LineChart>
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
