import type {
  Alert,
  AlertSeverity,
  BuildupAnalysis,
  BunkerEvent,
  BunkerInfo,
  GeometryChanged,
  Health,
  Measurement,
} from '../types'
import { parseBeam } from './parseMeasurement'
import { severityLabel } from './buildupUtils'
import { geometryChangeSummary } from './eventText'
import { DEGRADED_BEAM_RATIO_ALERT_THRESHOLD, GEOMETRY_ALERT_WINDOW_MS } from '../config'

interface ComputeAlertsInput {
  bunkers: BunkerInfo[]
  health: Health | undefined
  measurementsByBunker: Record<string, Measurement | undefined>
  buildupByBunker: Record<string, BuildupAnalysis | undefined>
  eventsByBunker?: Record<string, BunkerEvent[] | undefined>
  now?: number
}

const SEVERITY_ORDER: Record<AlertSeverity, number> = { critical: 0, warning: 1 }

/**
 * Buildup severity → alert severity. 'low' is a warning; everything else that isn't 'none'
 * (medium/high, and any future/unknown value) escalates to critical — better to over-alert on
 * an unrecognised severity than silently treat it as harmless.
 */
function buildupAlertSeverity(severity: string): AlertSeverity {
  return severity === 'low' ? 'warning' : 'critical'
}

const SENSOR_STATUS_TEXT: Record<number, string> = {
  1: 'нет обмена с MBR',
  2: 'нет связи с радаром (RS485)',
  3: 'нет связи с радаром и MBR',
  98: 'MBR считает неверно: проверьте версию MBR (нужна 10.2.6) и перезапустите его',
  99: 'нет данных от радара: все величины нулевые — проверьте OPC и MBR',
}

/**
 * Operator-facing text for a non-zero sensor status. 1–3 are Limaco codes, 98/99 come from
 * edgepc; anything else unrecognised gets a generic message rather than being ignored.
 */
export function sensorStatusText(code: number): string {
  return SENSOR_STATUS_TEXT[code] ?? 'нет данных от радара'
}

/** Local HH:MM for an ISO-8601 UTC timestamp. */
function formatClock(isoUtc: string): string {
  return new Date(isoUtc).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * Derive the operator-facing alert list from already-fetched data. Pure and synchronous —
 * no fetching here, callers assemble the inputs from React Query results.
 */
export function computeAlerts({
  bunkers,
  health,
  measurementsByBunker,
  buildupByBunker,
  eventsByBunker = {},
  now = Date.now(),
}: ComputeAlertsInput): Alert[] {
  const alerts: Alert[] = []

  for (const node of health?.edge_pcs ?? []) {
    if (!node.online) {
      alerts.push({
        id: `edge:${node.node_id}`,
        severity: 'critical',
        category: 'edge',
        message: `Edge PC «${node.node_id}» offline`,
        ts: node.last_pulse,
      })
    }
  }

  for (const bunker of bunkers) {
    if (!bunker.online) {
      alerts.push({
        id: `bunker:${bunker.id}`,
        severity: 'critical',
        category: 'bunker',
        bunkerId: bunker.id,
        bunkerName: bunker.name,
        message: `Бункер «${bunker.name}» offline`,
        ts: measurementsByBunker[bunker.id]?.ts ?? new Date().toISOString(),
      })
    }

    if (bunker.geometry_status === 'catalog' || bunker.geometry_status === 'problem') {
      alerts.push({
        id: `geometry-status:${bunker.id}`,
        severity: 'warning',
        category: 'geometry',
        bunkerId: bunker.id,
        bunkerName: bunker.name,
        message:
          bunker.geometry_status === 'catalog'
            ? `Бункер «${bunker.name}»: геометрия бункера из MBR не получена — 3D-модель условная`
            : `Бункер «${bunker.name}»: геометрия бункера изменилась и не поддерживается — 3D-модель недостоверна`,
        ts: measurementsByBunker[bunker.id]?.ts ?? new Date(now).toISOString(),
      })
    }

    const buildup = buildupByBunker[bunker.id]
    for (const zone of buildup?.zones ?? []) {
      if (zone.severity === 'none') continue
      alerts.push({
        id: `buildup:${bunker.id}:${zone.axis}`,
        severity: buildupAlertSeverity(zone.severity),
        category: 'buildup',
        bunkerId: bunker.id,
        bunkerName: bunker.name,
        message: `Бункер «${bunker.name}»: подозрение на налипание, ось ${zone.axis} (${severityLabel(zone.severity)})`,
        ts: buildup?.ts ?? new Date().toISOString(),
      })
    }

    const measurement = measurementsByBunker[bunker.id]

    // Sensor status is independent of beams: a failed sensor often reports no beams at all.
    // null means an old edgepc that doesn't report the status — treat as ok.
    if (
      measurement &&
      measurement.sensor_status != null &&
      measurement.sensor_status >= 1
    ) {
      alerts.push({
        id: `sensor:${bunker.id}`,
        severity: 'critical',
        category: 'sensor',
        bunkerId: bunker.id,
        bunkerName: bunker.name,
        message: `Бункер «${bunker.name}»: ${sensorStatusText(measurement.sensor_status)}`,
        ts: measurement.ts,
      })
    }

    if (measurement && measurement.beams.length > 0) {
      const parsed = measurement.beams.map(parseBeam)
      const unreliableCount = parsed.filter((b) => !b.reliable).length
      const ratio = unreliableCount / parsed.length
      if (ratio > DEGRADED_BEAM_RATIO_ALERT_THRESHOLD) {
        alerts.push({
          id: `degradation:${bunker.id}`,
          severity: 'warning',
          category: 'degradation',
          bunkerId: bunker.id,
          bunkerName: bunker.name,
          message: `Бункер «${bunker.name}»: деградация ${unreliableCount} из ${parsed.length} лучей (${Math.round(ratio * 100)}%)`,
          ts: measurement.ts,
        })
      }
    }

    for (const event of eventsByBunker[bunker.id] ?? []) {
      if (event.type !== 'geometry_changed') continue
      const eventTs = new Date(event.ts).getTime()
      // No lower bound: server clock may run slightly ahead of the browser's.
      if (!(now - eventTs <= GEOMETRY_ALERT_WINDOW_MS)) continue

      const summary = geometryChangeSummary(event.payload as GeometryChanged)
      const clock = formatClock(event.ts)

      alerts.push({
        id: `geometry:${bunker.id}:${event.id}`,
        severity: 'warning',
        category: 'geometry',
        bunkerId: bunker.id,
        bunkerName: bunker.name,
        message: summary
          ? `Бункер «${bunker.name}»: геометрия изменилась в ${clock} — ${summary}. Проверьте 3D-модель`
          : `Бункер «${bunker.name}»: геометрия изменилась в ${clock} — проверьте 3D-модель`,
        ts: event.ts,
      })
    }
  }

  return alerts.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
}

// Presentation helpers — icon shape doubles for color so severity isn't color-only (accessibility).
const ICONS: Record<AlertSeverity, string> = { critical: '⛔', warning: '△' }
const COLOR_CLASSES: Record<AlertSeverity, string> = {
  critical: 'bg-red-900/40 text-red-300 border-red-800/50',
  warning: 'bg-amber-900/40 text-amber-300 border-amber-800/50',
}

export function alertSeverityIcon(severity: AlertSeverity): string {
  return ICONS[severity]
}

export function alertSeverityColorClasses(severity: AlertSeverity): string {
  return COLOR_CLASSES[severity]
}
