import { describe, it, expect } from 'vitest'
import {
  CATALOG_GEOMETRY_WARNING,
  PROBLEM_GEOMETRY_WARNING,
  geometryWarning,
} from '../geometryWarning'
import type { BunkerGeometry } from '../../types'

const geometry = (extra: Partial<BunkerGeometry>): BunkerGeometry =>
  ({ bunker_id: 'b1', shape: {}, sensor: {}, beams: [], ...extra }) as unknown as BunkerGeometry

describe('geometryWarning', () => {
  it('trusted geometry → no warning', () => {
    expect(geometryWarning(geometry({ source: 'mbr' }))).toBeNull()
    expect(geometryWarning(geometry({ source: 'mbr', problem: null }))).toBeNull()
  })

  it('catalog geometry → conditional model', () => {
    expect(geometryWarning(geometry({ source: 'catalog' }))).toBe(CATALOG_GEOMETRY_WARNING)
    expect(geometryWarning(geometry({ source: 'catalog', problem: 'тип Round' }))).toBe(
      CATALOG_GEOMETRY_WARNING,
    )
  })

  it('problem with radar geometry → unreliable model', () => {
    expect(geometryWarning(geometry({ source: 'mbr', problem: 'тип Round' }))).toBe(
      PROBLEM_GEOMETRY_WARNING,
    )
  })

  it('geometry not loaded yet → no warning', () => {
    expect(geometryWarning(undefined)).toBeNull()
  })
})
