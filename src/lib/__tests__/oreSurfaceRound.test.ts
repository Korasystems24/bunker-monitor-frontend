// Круглый сосуд (tiered_round) и полярная поверхность — шаг 7б плана edge-agent
// docs/plans/mbr-vessel-models.md. Фикстуры — кадр стенда 09.12.2026 (MBR 10.2.6,
// сосуд round по умолчанию: дно-конус Ø1 → Ø6 на 6 м, цилиндр 3 м, верх → Ø4 на 1 м),
// /geometry и surface посчитаны backend (полярная сетка 36 × 9).
import { describe, it, expect } from 'vitest'
import {
  floorHeightAt,
  halfWidthsAt,
  ON_WALL_M,
  sectionRadiusAt,
  surfaceColorRange,
  surfaceMesh,
  vesselRings,
} from '../oreSurface'
import { maxShapeHorizontalExtent } from '../geometryUtils'
import type { BunkerGeometry, PolarSurfaceGrid, RoundShape } from '../../types'
import geometryFixture from './fixtures/geometry-round.json'
import latestFixture from './fixtures/latest-round.json'

const geometry = geometryFixture as BunkerGeometry
const surface = latestFixture.surface as PolarSurfaceGrid
const ROUND = geometry.shape as RoundShape

// Нижний конус Ø1 → Ø3 на 1 м, цилиндр Ø3 на 2 м, сужающийся верх → Ø1 на 1 м.
const CONES: RoundShape = {
  type: 'tiered_round',
  bottom_diameter_m: 1,
  bottom_height_m: 1,
  middle_diameter_m: 3,
  middle_height_m: 2,
  top_diameter_m: 1,
  top_height_m: 1,
  vessel_height_m: 4,
  full_volume_m3: 1,
}

function polar(radius: number, z: (j: number, i: number) => number): PolarSurfaceGrid {
  const angle_deg = Array.from({ length: 36 }, (_, i) => i * 10)
  const radius_m = Array.from({ length: 9 }, (_, j) => (radius * j) / 8)
  const rows = radius_m.map((_, j) => angle_deg.map((_, i) => z(j, i)))
  const flat = rows.flat()
  return {
    grid: 'polar',
    n_angle: 36,
    n_ring: 9,
    angle_deg,
    radius_m,
    z: rows,
    min: Math.min(...flat),
    max: Math.max(...flat),
  }
}

describe('fixtures', () => {
  it('stand frame is a round vessel with a 36 × 9 polar surface', () => {
    expect(ROUND.type).toBe('tiered_round')
    expect(surface.grid).toBe('polar')
    expect([surface.n_angle, surface.n_ring]).toEqual([36, 9])
    expect(surface.radius_m[8]).toBeCloseTo(3)
  })
})

describe('sectionRadiusAt', () => {
  it.each([
    [0, 0.5], // дно — нижний диаметр
    [-1, 0.5], // ниже дна — как на дне
    [0.5, 1.0], // середина нижнего конуса
    [1, 1.5], // верх нижней части — средний диаметр
    [2, 1.5], // цилиндр
    [3.5, 1.0], // середина сужающегося верха
    [4, 0.5], // верх
    [5, 0.5], // выше сосуда — как верх
  ])('z = %f → r = %f', (z, r) => {
    expect(sectionRadiusAt(CONES, z)).toBeCloseTo(r)
  })

  it('halfWidthsAt for a round vessel is the radius on both axes', () => {
    expect(halfWidthsAt(CONES, 0.5)).toEqual([1, 1])
  })
})

describe('floorHeightAt (round)', () => {
  it('centre within the bottom section is on the floor', () => {
    expect(floorHeightAt(CONES, 0.3, 0.3)).toBe(0)
  })

  it('under the bottom cone the floor rises with the radius', () => {
    // r = 1.0: конус от r 0.5 (z 0) до 1.5 (z 1) → z = 0.5
    expect(floorHeightAt(CONES, 0, 1.0)).toBeCloseTo(0.5, 3)
    expect(floorHeightAt(ROUND, 2, 0)).toBeCloseTo(((2 - 0.5) / 2.5) * 6, 3)
  })

  it('narrowing top does not lift the floor: r 1.2 → 0.7, not the vessel height', () => {
    expect(floorHeightAt(CONES, 1.2, 0)).toBeCloseTo(0.7, 3)
  })

  it('outside the middle section → vessel top', () => {
    expect(floorHeightAt(CONES, 2, 0)).toBe(4)
  })
})

describe('vesselRings (round)', () => {
  it('rings carry radii at the part levels', () => {
    expect(vesselRings(CONES)).toEqual([
      { radius: 0.5, z: 0 },
      { radius: 1.5, z: 1 },
      { radius: 1.5, z: 3 },
      { radius: 0.5, z: 4 },
    ])
  })

  it('stand vessel: Ø1 floor, Ø6 cylinder 6…9 m, Ø4 at 10 m', () => {
    expect(vesselRings(ROUND).map((r) => [r.radius, r.z])).toEqual([
      [0.5, 0],
      [3, 6],
      [3, 9],
      [2, 10],
    ])
  })
})

describe('maxShapeHorizontalExtent (round)', () => {
  it('is the largest diameter', () => {
    expect(maxShapeHorizontalExtent(ROUND)).toBe(6)
    expect(maxShapeHorizontalExtent(CONES)).toBe(3)
  })
})

describe('surfaceMesh (polar)', () => {
  it('one vertex per node: k = j·36 + i at (r cos θ, r sin θ), three.js order', () => {
    const s = polar(1.5, (j) => 2 + j * 0.01)
    const mesh = surfaceMesh(s)
    expect(mesh.positions).toHaveLength(36 * 9 * 3)
    const k = 8 * 36 + 9 // кольцо 8 (r 1.5), угол 90°
    expect(mesh.positions[k * 3]).toBeCloseTo(0)
    expect(mesh.positions[k * 3 + 1]).toBeCloseTo(2.08)
    expect(mesh.positions[k * 3 + 2]).toBeCloseTo(1.5)
  })

  it('cells close the circle: 8 rings of 36 cells, 2 triangles each', () => {
    const mesh = surfaceMesh(polar(1.5, () => 2))
    expect(mesh.indices).toHaveLength(8 * 36 * 2 * 3)
    // последняя ячейка кольца 0 соединяет угол 35 с углом 0
    const last = mesh.indices.slice((36 - 1) * 6, 36 * 6)
    expect(last).toEqual([35, 0, 36 + 35, 0, 36, 36 + 35])
  })

  it('cells with all four nodes on the wall are skipped', () => {
    // Руда 0.2 м: под нижним конусом CONES узлы с r ≥ 0.7 лежат на стенке.
    const s = polar(1.5, (j) => Math.max(0.2, floorHeightAt(CONES, (1.5 * j) / 8, 0)))
    const mesh = surfaceMesh(s, CONES)
    const cellsDrawn = mesh.indices.length / 6
    expect(cellsDrawn).toBeLessThan(8 * 36)
    expect(cellsDrawn).toBeGreaterThan(0)
  })

  it('a wall node next to ore goes to the ore height and onto the wall radius there', () => {
    const s = polar(1.5, (j) => Math.max(0.2, floorHeightAt(CONES, (1.5 * j) / 8, 0)))
    const mesh = surfaceMesh(s, CONES)
    // кольцо 4 (r 0.75): «дно» 0.25 ≥ 0.2 → на стенке; соседи с рудой (кольцо 3, r 0.5625) — 0.2
    const k = 4 * 36
    expect(s.z[4][0] - floorHeightAt(CONES, 0.75, 0)).toBeLessThanOrEqual(ON_WALL_M)
    expect(mesh.heights[k]).toBeCloseTo(0.2)
    expect(mesh.positions[k * 3]).toBeCloseTo(sectionRadiusAt(CONES, 0.2), 5)
  })

  it('stand frame renders without NaN', () => {
    const mesh = surfaceMesh(surface, ROUND)
    expect(Array.from(mesh.positions).every(Number.isFinite)).toBe(true)
    expect(mesh.indices.length).toBeGreaterThan(0)
  })
})

describe('surfaceColorRange (polar)', () => {
  it('ignores nodes lying on the wall', () => {
    const s = polar(1.5, (j) => (j === 8 ? 1 : 2.5 + j * 0.01))
    // кольцо 8 (r 1.5) лежит на «дне» 1.0 — это стенка, в шкалу не входит
    const range = surfaceColorRange(s, CONES)
    expect(range.min).toBeGreaterThanOrEqual(2.5)
  })

  it('stand frame range is within the surface min…max', () => {
    const range = surfaceColorRange(surface, ROUND)
    expect(range.min).toBeGreaterThanOrEqual(surface.min)
    expect(range.max).toBeLessThanOrEqual(surface.max)
  })
})
