import type { BunkerEvent } from '../../types'
import { formatTimestamp } from '../../lib/formatters'
import { beamsChangedLabel, formatGeometryChanges } from '../../lib/eventText'
import { Skeleton } from '../../components/Skeleton'

interface EventsPanelProps {
  events: BunkerEvent[] | undefined
  isLoading: boolean
}

export function EventsPanel({ events, isLoading }: EventsPanelProps) {
  const list = events ?? []

  return (
    <div className="rounded-lg border border-surface-3 bg-surface-1">
      <div className="flex items-center justify-between border-b border-surface-3 px-4 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          Журнал событий
        </h2>
        {list.length > 0 && <span className="text-xs text-slate-500">событий: {list.length}</span>}
      </div>

      <div className="p-2">
        {isLoading && list.length === 0 ? (
          <Skeleton className="h-40 w-full" />
        ) : list.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-600">Событий нет</p>
        ) : (
          <ul className="divide-y divide-surface-3">
            {list.map((event) => {
              const changes = formatGeometryChanges(event.payload)
              const beams = beamsChangedLabel(event.payload.beams_changed)
              return (
                <li key={event.id} className="px-2 py-2">
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {formatTimestamp(event.ts)}
                    </span>
                    <span className="text-sm text-slate-200">Геометрия бункера изменилась</span>
                  </div>

                  {changes.length > 0 && (
                    <ul className="mt-1 flex flex-col gap-0.5 pl-4 text-xs text-slate-400">
                      {changes.map((line, index) => (
                        <li key={`${event.id}-${index}`}>{line}</li>
                      ))}
                    </ul>
                  )}

                  {beams && <p className="mt-1 pl-4 text-xs text-slate-500">{beams}</p>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
