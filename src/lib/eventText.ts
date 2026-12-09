import type {
  BunkerEvent,
  GeometryChanged,
  GeometryFieldChange,
  GeometryUnsupported,
} from '../types'

const PART_LABELS: Record<string, string> = {
  bottom: 'нижняя',
  middle: 'средняя',
  top: 'верхняя',
}

const AXIS_LABELS: Record<string, string> = {
  x: 'X',
  y: 'Y',
  z: 'Z',
}

const ANGLE_LABELS: Record<string, string> = {
  alfa: 'α',
  beta: 'β',
  gamma: 'γ',
}

const METRE_FIELDS =
  /^(dimensions\.[a-z]+_(height|x|y|diameter)|dimensions\.(diameter|height)|sensor\.srp\.[xyz])$/
const ANGLE_FIELDS = /^sensor\.(alfa|beta|gamma)$/

/**
 * Human-readable Russian label for a geometry field from a `geometry_changed` event.
 * Unknown fields are shown verbatim so a new backend field still reaches the operator.
 */
export function geometryFieldLabel(field: string): string {
  if (field === 'vessel_type') return 'форма сосуда'

  const dimension = /^dimensions\.(bottom|middle|top)_(height|x|y|diameter)$/.exec(field)
  if (dimension) {
    const part = PART_LABELS[dimension[1]]
    if (dimension[2] === 'height') return `${part} часть, высота`
    if (dimension[2] === 'diameter') return `${part} часть, диаметр`
    return `${part} часть, ${AXIS_LABELS[dimension[2]]}`
  }

  if (field === 'dimensions.diameter') return 'диаметр'
  if (field === 'dimensions.height') return 'высота сосуда'

  const sensorPosition = /^sensor\.srp\.(x|y|z)$/.exec(field)
  if (sensorPosition) {
    return `положение датчика, ${AXIS_LABELS[sensorPosition[1]]}`
  }

  const sensorAngle = /^sensor\.(alfa|beta|gamma)$/.exec(field)
  if (sensorAngle) {
    return `угол датчика ${ANGLE_LABELS[sensorAngle[1]]}`
  }

  return field
}

function fieldUnit(field: string): string | null {
  if (METRE_FIELDS.test(field)) return 'м'
  if (ANGLE_FIELDS.test(field)) return '°'
  return null
}

function formatValue(value: number | string | null, unit: string | null): string {
  if (value === null) return '—'
  if (typeof value === 'number') {
    return unit ? `${value.toFixed(2)} ${unit}` : value.toFixed(2)
  }
  return value
}

/** One change as a line: field label plus `old → new` with units where applicable. */
export function formatGeometryChange(change: GeometryFieldChange): string {
  const unit = fieldUnit(change.field)
  const oldValue = formatValue(change.old, unit)
  const newValue = formatValue(change.new, unit)
  return `${geometryFieldLabel(change.field)}: ${oldValue} → ${newValue}`
}

/** All geometry changes of an event payload as display lines. */
export function formatGeometryChanges(payload: GeometryChanged): string[] {
  // Defensive: payload comes from the network, a newer backend may send another shape.
  return Array.isArray(payload.changes) ? payload.changes.map(formatGeometryChange) : []
}

/** Title and detail lines for one journal event; unknown types never throw. */
export function describeEvent(event: BunkerEvent): { title: string; lines: string[] } {
  const payload = (event.payload ?? {}) as Partial<GeometryChanged & GeometryUnsupported>
  if (event.type === 'geometry_changed') {
    const lines = formatGeometryChanges(payload as GeometryChanged)
    const beams = beamsChangedLabel(Number(payload.beams_changed ?? 0))
    return { title: 'Геометрия бункера изменилась', lines: beams ? [...lines, beams] : lines }
  }
  if (event.type === 'geometry_unsupported') {
    return {
      title: 'Геометрию бункера не удалось принять — 3D-модель недостоверна',
      lines: typeof payload.reason === 'string' ? [`причина: ${payload.reason}`] : [],
    }
  }
  return { title: `Событие: ${String(event.type)}`, lines: [] }
}

/** Beams summary line, or null when no beams changed. */
export function beamsChangedLabel(beamsChanged: number): string | null {
  return beamsChanged > 0 ? `лучи: изменено ${beamsChanged}` : null
}
