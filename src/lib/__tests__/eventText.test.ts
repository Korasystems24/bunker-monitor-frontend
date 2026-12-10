import { describe, it, expect } from 'vitest'
import {
  beamsChangedLabel,
  formatGeometryChange,
  geometryChangeSummary,
  geometryFieldLabel,
} from '../eventText'
import type { GeometryChanged } from '../../types'

describe('geometryFieldLabel', () => {
  it.each([
    ['vessel_type', 'форма сосуда'],
    ['dimensions.middle_x', 'средняя часть, X'],
    ['dimensions.top_y', 'верхняя часть, Y'],
    ['dimensions.bottom_height', 'нижняя часть, высота'],
    ['sensor.srp.z', 'положение датчика, Z'],
    ['sensor.gamma', 'угол датчика γ'],
  ])('%s → %s', (field, label) => {
    expect(geometryFieldLabel(field)).toBe(label)
  })

  it('unknown field is shown as is', () => {
    expect(geometryFieldLabel('dimensions.section_angle')).toBe('dimensions.section_angle')
  })
})

describe('formatGeometryChange', () => {
  it('metres with 2 decimals', () => {
    expect(formatGeometryChange({ field: 'sensor.srp.x', old: 1.2, new: 0 })).toBe(
      'положение датчика, X: 1.20 м → 0.00 м',
    )
  })

  it('degrees for angles', () => {
    expect(formatGeometryChange({ field: 'sensor.gamma', old: -41.6, new: -40 })).toBe(
      'угол датчика γ: -41.60 ° → -40.00 °',
    )
  })

  it('vessel type as text', () => {
    expect(formatGeometryChange({ field: 'vessel_type', old: 'Rectangular', new: 'Round' })).toBe(
      'форма сосуда: Rectangular → Round',
    )
  })
})

describe('beamsChangedLabel', () => {
  it('null when no beams changed', () => {
    expect(beamsChangedLabel(0)).toBeNull()
  })
  it('count otherwise', () => {
    expect(beamsChangedLabel(3)).toBe('лучи: изменено 3')
  })
})

describe('shape change fields', () => {
  it('field missing in one version is a dash', () => {
    expect(formatGeometryChange({ field: 'dimensions.middle_x', old: 2.4, new: null })).toBe(
      'средняя часть, X: 2.40 м → —',
    )
    expect(formatGeometryChange({ field: 'dimensions.middle_diameter', old: null, new: 2.4 })).toBe(
      'средняя часть, диаметр: — → 2.40 м',
    )
  })

  it.each([
    ['dimensions.top_diameter', 'верхняя часть, диаметр'],
    ['dimensions.diameter', 'диаметр'],
    ['dimensions.height', 'высота сосуда'],
  ])('%s → %s', (field, label) => {
    expect(geometryFieldLabel(field)).toBe(label)
  })
})

describe('geometryChangeSummary', () => {
  const change = (field: string, old: number | string, next: number | string) => ({
    field,
    old,
    new: next,
  })

  it('one field', () => {
    expect(
      geometryChangeSummary({ changes: [change('sensor.srp.x', 1.2, 0)], beams_changed: 0 }),
    ).toBe('положение датчика, X: 1.20 м → 0.00 м')
  })

  it('field and beams', () => {
    expect(
      geometryChangeSummary({
        changes: [change('vessel_type', 'Rectangular', 'Round')],
        beams_changed: 50,
      }),
    ).toBe('форма сосуда: Rectangular → Round; лучи: изменено 50')
  })

  it('more than 3 items → first 3 and a tail count', () => {
    const summary = geometryChangeSummary({
      changes: [
        change('sensor.srp.x', 1, 2),
        change('sensor.srp.y', 1, 2),
        change('sensor.srp.z', 1, 2),
        change('sensor.alfa', 1, 2),
      ],
      beams_changed: 3,
    })
    expect(summary.split('; ')).toHaveLength(4)
    expect(summary).toMatch(/^положение датчика, X: .*; и ещё 2$/)
  })

  it('shape change → only the shape and beams, dimensions dropped', () => {
    expect(
      geometryChangeSummary({
        changes: [
          change('vessel_type', 'Rectangular', 'Round'),
          change('dimensions.bottom_x', 1.8, null as unknown as number),
          change('dimensions.bottom_y', 2.4, null as unknown as number),
          change('dimensions.middle_x', 2.4, null as unknown as number),
        ],
        beams_changed: 50,
      }),
    ).toBe('форма сосуда: Rectangular → Round; лучи: изменено 50')
  })

  it('beams only', () => {
    expect(geometryChangeSummary({ changes: [], beams_changed: 7 })).toBe('лучи: изменено 7')
  })

  it('empty or broken payload → empty string', () => {
    expect(geometryChangeSummary({ changes: [], beams_changed: 0 })).toBe('')
    expect(geometryChangeSummary({} as GeometryChanged)).toBe('')
    expect(geometryChangeSummary(null as unknown as GeometryChanged)).toBe('')
  })
})
