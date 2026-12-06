import { UNITS } from '../config'
import { heightToColor } from '../lib/colorScale'
import { surfaceLegend, surfaceNorm } from '../lib/oreSurface'

interface SurfaceLegendProps {
  min: number
  max: number
}

/**
 * Legend for the ore-surface heatmap: the same 5 levels the backend surface
 * uses (max → min), each with its colour from the shared height scale.
 * A flat surface collapses to a single midpoint value.
 */
export function SurfaceLegend({ min, max }: SurfaceLegendProps) {
  // Слева направо — от min к max, как у шкалы HeightLegend; одна строка, чтобы не отнимать высоту у сцены.
  const values = [...surfaceLegend(min, max)].reverse()
  return (
    <div className="flex items-center justify-center gap-2">
      <div
        className="flex items-center gap-3"
        aria-label="Шкала высот поверхности руды от минимума (синий) до максимума (красный)"
      >
        {values.map((value, index) => (
          <div key={index} className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: heightToColor(surfaceNorm(value, min, max)) }}
            />
            <span className="text-xs text-slate-500 tabular-nums">
              {value.toFixed(2)}
              {UNITS.level}
            </span>
          </div>
        ))}
      </div>
      <span className="ml-3 text-xs text-slate-600">низко → высоко</span>
    </div>
  )
}
