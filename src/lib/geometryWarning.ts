import type { BunkerGeometry } from '../types'

export const CATALOG_GEOMETRY_WARNING = 'Геометрия бункера из MBR не получена — 3D-модель условная'
export const PROBLEM_GEOMETRY_WARNING =
  'Геометрия бункера изменилась и не поддерживается — 3D-модель недостоверна'

/**
 * Warning over the 3D scene, or null when the model can be trusted.
 * Catalog geometry is a stand-in for a bunker whose own geometry never arrived;
 * a reported problem means the latest geometry could not be accepted.
 */
export function geometryWarning(geometry: BunkerGeometry | undefined): string | null {
  if (geometry?.source === 'catalog') return CATALOG_GEOMETRY_WARNING
  if (geometry?.problem) return PROBLEM_GEOMETRY_WARNING
  return null
}
