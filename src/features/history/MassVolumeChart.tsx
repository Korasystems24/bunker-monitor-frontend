import { useMemo, useState } from 'react'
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

interface BandShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
}

interface TooltipEntry {
  name: string
  value: number | null
  color: string
  payload?: { sensor_status?: number | null }
}

export function MassVolumeTooltip({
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
  const values = payload.filter((p): p is TooltipEntry & { value: number } => p.value != null)
  if (!values.length && fault === null) return null
  const date = label != null ? formatDateTimeShort(new Date(label).toISOString()) : ''
  return (
    <div className="rounded border border-surface-3 bg-surface-1 px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 text-slate-400">{date}</div>
      {values.map((p) => (
        <div key={p.name} style={{ color: p.color }}>
          {p.name === 'mass' ? 'Масса' : 'Объём'}:{' '}
          <span className="font-semibold">
            {p.value.toFixed(p.name === 'mass' ? 3 : 2)}{' '}
            {p.name === 'mass' ? UNITS.mass : UNITS.volume}
          </span>
        </div>
      ))}
      {fault !== null && (
        <div className="mt-1 font-semibold text-red-400">{faultReasonText(fault)}</div>
      )}
    </div>
  )
}

export function MassVolumeChart({ stats }: Props) {
  const data = useMemo(
    () => stats.series.map((p) => ({ ...p, t: Date.parse(p.ts) })),
    [stats.series],
  )
  const bands = useMemo(() => faultBands(stats.series), [stats.series])
  const [hoveredBand, setHoveredBand] = useState<FaultBand | null>(null)
  return (
    <div className="rounded-lg border border-surface-3 bg-surface-1 p-4">
      <h3 className="mb-4 text-sm font-semibold text-slate-300">
        Масса ({UNITS.mass}) и объём ({UNITS.volume})
      </h3>
      <ResponsiveContainer width="100%" height={200}>
        <ComposedChart
          data={data}
          margin={{ top: 4, right: 48, left: 0, bottom: 0 }}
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
          {/* Left Y axis — mass */}
          <YAxis
            yAxisId="mass"
            tickFormatter={(v: number) => v.toFixed(1)}
            tick={{ fill: '#a78bfa', fontSize: 11 }}
            axisLine={{ stroke: '#475569' }}
            tickLine={false}
            width={40}
          />
          {/* Right Y axis — volume */}
          <YAxis
            yAxisId="volume"
            orientation="right"
            tickFormatter={(v: number) => v.toFixed(1)}
            tick={{ fill: '#34d399', fontSize: 11 }}
            axisLine={{ stroke: '#475569' }}
            tickLine={false}
            width={44}
          />
          <Tooltip
            content={<MassVolumeTooltip bandStatus={hoveredBand?.status ?? null} />}
            filterNull={false}
          />
          <Legend
            formatter={(value) => (value === 'mass' ? `Масса, ${UNITS.mass}` : `Объём, ${UNITS.volume}`)}
            iconType="plainline"
            wrapperStyle={{ fontSize: 11, color: '#94a3b8' }}
          />
          <Line
            yAxisId="mass"
            type="monotone"
            dataKey="mass"
            stroke="#a78bfa"
            strokeWidth={2}
            dot={false}
            name="mass"
            isAnimationActive={false}
          />
          <Line
            yAxisId="volume"
            type="monotone"
            dataKey="volume"
            stroke="#34d399"
            strokeWidth={2}
            dot={false}
            name="volume"
            isAnimationActive={false}
          />
          {bands.map((b) => (
            <ReferenceArea
              key={`${b.from}-${b.to}-${b.status}-${b.kind}`}
              yAxisId="mass"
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
        </ComposedChart>
      </ResponsiveContainer>
      <FaultBandsLegend bands={bands} />
    </div>
  )
}
