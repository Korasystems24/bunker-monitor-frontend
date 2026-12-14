import type { FaultBand } from '../../lib/faultBands'

interface Props {
  bands: FaultBand[]
}

export function FaultBandsLegend({ bands }: Props) {
  if (bands.length === 0) return null
  const hasPartial = bands.some((b) => b.kind === 'partial')
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500/40"
          aria-hidden
        />
        нет данных из-за сбоя датчика
      </span>
      {hasPartial && (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500/15"
            aria-hidden
          />
          сбой часть часа
        </span>
      )}
      <span>— наведите на период, чтобы увидеть причину</span>
    </p>
  )
}
