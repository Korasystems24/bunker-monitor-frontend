import { describe, it, expect } from 'vitest'
import { beamsChangedLabel, formatGeometryChange, geometryFieldLabel } from '../eventText'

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
    expect(geometryFieldLabel('dimensions.diameter')).toBe('dimensions.diameter')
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
