const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

/** Spans up to this length get ticks every 3 hours; longer spans get date ticks. */
const SHORT_SPAN_MS = 36 * HOUR_MS
/** Spans up to this length get a tick every day; longer spans — every 3 days. */
const MEDIUM_SPAN_MS = 8 * DAY_MS

const HOUR_STEP = 3
const DAY_STEP = 3

/**
 * Tick positions for a numeric time axis, in epoch milliseconds, all inside [minMs, maxMs].
 *
 * Up to 36 hours: whole local hours divisible by 3. Up to 8 days: every local midnight.
 * Longer spans: every third local midnight, counted from the first midnight after `minMs`
 * (calendar days via Date.setDate, so DST transitions keep midnight). Pure — no JSX.
 */
export function timeTicks(minMs: number, maxMs: number): number[] {
  if (Number.isNaN(minMs) || Number.isNaN(maxMs)) return []
  if (minMs === maxMs) return [minMs]
  if (maxMs < minMs) return []

  const span = maxMs - minMs
  if (span <= SHORT_SPAN_MS) return hourTicks(minMs, maxMs)
  return midnightTicks(minMs, maxMs, span <= MEDIUM_SPAN_MS ? 1 : DAY_STEP)
}

/** Whole local hours divisible by 3, from the first one at or after `minMs`. */
function hourTicks(minMs: number, maxMs: number): number[] {
  const ticks: number[] = []
  const cursor = new Date(minMs)
  cursor.setMinutes(0, 0, 0)
  if (cursor.getTime() < minMs) cursor.setHours(cursor.getHours() + 1)
  for (let guard = 0; guard < 4 && cursor.getHours() % HOUR_STEP !== 0; guard++) {
    cursor.setHours(cursor.getHours() + 1)
  }
  while (cursor.getTime() <= maxMs) {
    ticks.push(cursor.getTime())
    cursor.setHours(cursor.getHours() + HOUR_STEP)
  }
  return ticks
}

/** Local midnights, starting with the first one after `minMs` and stepping `stepDays` days. */
function midnightTicks(minMs: number, maxMs: number, stepDays: number): number[] {
  const ticks: number[] = []
  const cursor = new Date(minMs)
  cursor.setHours(24, 0, 0, 0)
  while (cursor.getTime() <= maxMs) {
    ticks.push(cursor.getTime())
    cursor.setDate(cursor.getDate() + stepDays)
  }
  return ticks
}

/** Axis label for a tick: hours and minutes on short spans, day and month otherwise. */
export function formatTimeTick(ms: number, spanMs: number): string {
  const date = new Date(ms)
  if (spanMs <= SHORT_SPAN_MS) {
    return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  }
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}.${month}`
}
