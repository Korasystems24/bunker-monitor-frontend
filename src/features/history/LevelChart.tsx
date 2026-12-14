import { useMemo, useState } from 'react'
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
} from 'recharts'
import type { BunkerStats } from '../../types'
import { UNITS } from '../../config'
import { formatDateTimeShort } from '../../lib/formatters'
import {
  FAULT_BAND_FILL,
  FAULT_BAND_OPACITY,
  faultBands,
  faultReasonText,
} from '../../lib/faultBands'
import type { FaultBand } from '../../lib/faultBands'
import { FaultBandsLegend } from './FaultBandsLegend'

interface Props {
  stats: BunkerStats
}

interface TooltipEntry {
  name: string
  value: number | null
  color: string
  payload?: { sensor_status?: number | null }
}

export function LevelTooltip({
  active,
  payload,
  label,
  bandStatus,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string | number
  bandStatus?: number | null
}) {
  if (!active || !payload?.length) return null
  const pointCode = payload[0]?.payload?.sensor_status
  const code = bandStatus != null && bandStatus >= 1 ? bandStatus : pointCode
  const fault = code != null && code >= 1 ? code : null
  const order = ['max_level', 'avg_level', 'min_level']
  const sorted = payload
    .filter((p): p is TooltipEntry & { value: number } => p.value != null)
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
  if (!sorted.length && fault === null) return null
  const date = label != null ? formatDateTimeShort(new Date(label).toISOString()) : ''
  return (
    <div className="rounded border border-surface-3 bg-surface-1 px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 text-slate-400">{date}</div>
      {sorted.map((p) => (
        <div key={p.name} style={{ color: p.color }}>
          {LEVEL_META[p.name as keyof typeof LEVEL_META]?.label ?? p.name}:{' '}
          <span className="font-semibold tabular-nums">
            {p.value.toFixed(2)} {UNITS.level}
          </span>
        </div>
      ))}
      {fault !== null && (
        <div className="mt-1 font-semibold text-red-400">{faultReasonText(fault)}</div>
      )}
    </div>
  )
}

const LEVEL_META = {
  min_level: { label: 'Минимум', color: '#60a5fa' },
  avg_level: { label: 'Среднее', color: '#34d399' },
  max_level: { label: 'Максимум', color: '#fb923c' },
} as const

interface BandShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
}

export function LevelChart({ stats }: Props) {
  const data = useMemo(
    () => stats.series.map((p) => ({ ...p, t: Date.parse(p.ts) })),
    [stats.series],
  )
  const bands = useMemo(() => faultBands(stats.series), [stats.series])
  const [hoveredBand, setHoveredBand] = useState<FaultBand | null>(null)
  return (
    <div className="rounded-lg border border-surface-3 bg-surface-1 p-4">
      <h3 className="mb-4 text-sm font-semibold text-slate-300">
        Уровень руды, {UNITS.level}
      </h3>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart
          data={data}
          margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
          onMouseLeave={() => setHoveredBand(null)}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => formatDateTimeShort(new Date(v).toISOString())}
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={{ stroke: '#475569' }}
            tickLine={false}
            minTickGap={60}
          />
          <YAxis
            tickFormatter={(v: number) => v.toFixed(1)}
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            axisLine={{ stroke: '#475569' }}
            tickLine={false}
            width={36}
          />
          <Tooltip
            content={<LevelTooltip bandStatus={hoveredBand?.status ?? null} />}
            filterNull={false}
          />
          <Legend
            formatter={(value) => LEVEL_META[value as keyof typeof LEVEL_META]?.label ?? value}
            iconType="plainline"
            wrapperStyle={{ fontSize: 11, color: '#94a3b8' }}
          />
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
          {bands.map((b) => (
            <ReferenceArea
              key={`${b.from}-${b.to}-${b.status}-${b.kind}`}
              x1={b.x1}
              x2={b.x2}
              fill={FAULT_BAND_FILL}
              fillOpacity={FAULT_BAND_OPACITY[b.kind]}
              stroke="none"
              ifOverflow="hidden"
              shape={({ x, y, width, height }: BandShapeProps) => (
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={height}
                  fill={FAULT_BAND_FILL}
                  fillOpacity={FAULT_BAND_OPACITY[b.kind]}
                  onMouseEnter={() => setHoveredBand(b)}
                  onMouseLeave={() => setHoveredBand((cur) => (cur === b ? null : cur))}
                />
              )}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <FaultBandsLegend bands={bands} />
    </div>
  )
}
