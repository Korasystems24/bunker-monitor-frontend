// Поверхность руды из backend (поле surface в /measurements/latest) и геометрия бункера.
// edge-agent, docs/plans/mbr-surface-rendering.md, шаг 8. Фикстуры — кадр прода 30.11.2026
// (лучи GetVessel UMB01), поверхность посчитана backend (треугольники + сглаживание σ = 0.12 м), геометрия — как /geometry.
import { describe, it, expect } from 'vitest'
import {
  beamEndPoint,
  BUNKER_TO_WORLD_SCALE,
  bunkerToWorld,
  sectionLevels,
  FLAT_SURFACE_M,
  surfaceColorRange,
  floorHeightAt,
  ON_WALL_M,
  halfWidthsAt,
  surfaceLegend,
  surfaceMesh,
  surfaceNorm,
  vesselRings,
} from '../oreSurface'
import type { BunkerGeometry, BunkerShape, OreSurfaceGrid } from '../../types'
import surfaceFixture from './fixtures/surface-umb01.json'
import geometryFixture from './fixtures/geometry-umb01.json'

const surface = surfaceFixture as OreSurfaceGrid
const geometry = geometryFixture as BunkerGeometry

const UMB01_SHAPE: BunkerShape = geometry.shape

function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('value expected')
  return value
}

function beamOf(name: string) {
  return must(geometry.beams.find((b) => b.beam_name === name))
}

const tiny: OreSurfaceGrid = {
  grid: 'rect',
  nx: 3,
  ny: 2,
  x: [-1, 0, 1],
  y: [-0.5, 0.5],
  z: [
    [1.0, 1.1, 1.2],
    [2.0, 2.1, 2.2],
  ],
  min: 1.0,
  max: 2.2,
}

describe('surfaceMesh', () => {
  it('one vertex per node, three.js order [x, height, y], row by row', () => {
    const mesh = surfaceMesh(tiny)

    expect(mesh.positions).toHaveLength(3 * 2 * 3)
    // узел (i=2, j=1): x = 1, y = 0.5, z = 2.2
    const k = 1 * 3 + 2
    expect(mesh.positions[k * 3]).toBeCloseTo(1)
    expect(mesh.positions[k * 3 + 1]).toBeCloseTo(2.2)
    expect(mesh.positions[k * 3 + 2]).toBeCloseTo(0.5)
    expect(Array.from(mesh.heights)).toEqual([1.0, 1.1, 1.2, 2.0, 2.1, 2.2])
  })

  it('two triangles per grid cell, indices in range, every node used', () => {
    const mesh = surfaceMesh(tiny)

    expect(mesh.indices).toHaveLength(2 * (3 - 1) * (2 - 1) * 3)
    expect(Math.max(...mesh.indices)).toBe(5)
    expect(new Set(mesh.indices).size).toBe(6)
  })

  it('prod surface: 18 × 18 nodes, 578 triangles', () => {
    const mesh = surfaceMesh(surface)

    expect(mesh.positions).toHaveLength(18 * 18 * 3)
    expect(mesh.indices).toHaveLength(2 * 17 * 17 * 3)
    expect(mesh.positions.every((v) => Number.isFinite(v))).toBe(true)
  })
})

describe('surfaceNorm', () => {
  it('min → 0, max → 1, linear between', () => {
    expect(surfaceNorm(1.0, 1.0, 2.0)).toBe(0)
    expect(surfaceNorm(2.0, 1.0, 2.0)).toBe(1)
    expect(surfaceNorm(1.25, 1.0, 2.0)).toBeCloseTo(0.25)
  })

  it('clamped to 0…1', () => {
    expect(surfaceNorm(0.5, 1.0, 2.0)).toBe(0)
    expect(surfaceNorm(3.0, 1.0, 2.0)).toBe(1)
  })

  it(`range ≤ ${FLAT_SURFACE_M} m — one colour (0.5)`, () => {
    expect(FLAT_SURFACE_M).toBe(0.01)
    expect(surfaceNorm(1.5, 1.5, 1.5)).toBe(0.5)
    expect(surfaceNorm(1.505, 1.5, 1.51)).toBe(0.5)
  })
})

describe('surfaceLegend', () => {
  it('5 evenly spaced values from max to min', () => {
    const values = surfaceLegend(1.0, 2.0)

    expect(values).toHaveLength(5)
    ;[2.0, 1.75, 1.5, 1.25, 1.0].forEach((v, i) => expect(values[i]).toBeCloseTo(v))
  })

  it('flat surface — a single value', () => {
    expect(surfaceLegend(1.5, 1.505)).toHaveLength(1)
    expect(surfaceLegend(1.5, 1.505)[0]).toBeCloseTo(1.5025)
  })
})

describe('sectionLevels (part heights accumulate from the floor)', () => {
  it('UMB01: parts 0 / 1.4 / 2.0 m → 0, 1.4, 3.4 m', () => {
    const [z2, z3, z4] = sectionLevels(UMB01_SHAPE)
    expect(z2).toBeCloseTo(0)
    expect(z3).toBeCloseTo(1.4)
    expect(z4).toBeCloseTo(3.4)
  })
})

describe('halfWidthsAt (UMB01: 0…1.4 m middle section, 1.4…3.4 m middle → top)', () => {
  it.each([
    [0.0, 1.2, 1.2],
    [-0.5, 1.2, 1.2],
    [0.7, 1.2, 1.2],
    [1.4, 1.2, 1.2],
    [2.4, 1.4, 1.4],
    [3.4, 1.6, 1.6],
    [4.0, 1.6, 1.6],
  ])('z = %f → (%f, %f)', (z, hx, hy) => {
    const [x, y] = halfWidthsAt(UMB01_SHAPE, z)
    expect(x).toBeCloseTo(hx)
    expect(y).toBeCloseTo(hy)
  })
})

describe('vesselRings (bunker shell)', () => {
  it('UMB01: no bottom part — straight 2.4 × 2.4 to 1.4 m, then widening to 3.2 × 3.2 at 3.4 m', () => {
    const rings = vesselRings(UMB01_SHAPE)

    expect(rings).toHaveLength(3)
    const expected = [
      [1.2, 1.2, 0.0],
      [1.2, 1.2, 1.4],
      [1.6, 1.6, 3.4],
    ]
    rings.forEach((ring, i) => {
      expect(ring.xHalf).toBeCloseTo(expected[i][0])
      expect(ring.yHalf).toBeCloseTo(expected[i][1])
      expect(ring.z).toBeCloseTo(expected[i][2])
    })
  })

  it('all three parts and a vertical run above them', () => {
    const rings = vesselRings({ ...UMB01_SHAPE, bottom_height_m: 0.5, vessel_height_m: 4.5 })

    expect(rings.map((r) => r.z)).toEqual([0, 0.5, 1.9, 3.9, 4.5])
    expect(rings[0].xHalf).toBeCloseTo(0.9)
    expect(rings[1].xHalf).toBeCloseTo(1.2)
    expect(rings[3].xHalf).toBeCloseTo(1.6)
  })

  it('every surface node lies inside the shell (not below the wall)', () => {
    surface.y.forEach((y, j) =>
      surface.x.forEach((x, i) => {
        const [hx, hy] = halfWidthsAt(UMB01_SHAPE, surface.z[j][i])
        expect(Math.abs(x)).toBeLessThanOrEqual(hx + 1e-3)
        expect(Math.abs(y)).toBeLessThanOrEqual(hy + 1e-3)
      }),
    )
  })
})

describe('beamEndPoint (point on the beam at the measured height)', () => {
  it('D4 at 1.599 m: on the beam line, at that height, inside the bunker', () => {
    const p = must(beamEndPoint(geometry, 'D4', 1.599))
    const d4 = beamOf('D4')

    expect(p.z).toBeCloseTo(1.599)
    const t = (p.z - geometry.sensor.z) / must(d4.dir_z)
    expect(p.x).toBeCloseTo(geometry.sensor.x + must(d4.dir_x) * t, 6)
    expect(p.y).toBeCloseTo(geometry.sensor.y + must(d4.dir_y) * t, 6)
    const [hx, hy] = halfWidthsAt(UMB01_SHAPE, p.z)
    expect(Math.abs(p.x)).toBeLessThanOrEqual(hx)
    expect(Math.abs(p.y)).toBeLessThanOrEqual(hy)
  })

  it('at the wall point height the end point is the wall point from /geometry', () => {
    const d4 = beamOf('D4')

    const p = must(beamEndPoint(geometry, 'D4', d4.z))

    expect(p.x).toBeCloseTo(d4.x, 3)
    expect(p.y).toBeCloseTo(d4.y, 3)
  })

  it('null without direction (catalog geometry) or for an unknown beam', () => {
    const catalog: BunkerGeometry = {
      ...geometry,
      source: 'catalog',
      beams: geometry.beams.map((b) => ({
        ...b,
        dir_x: undefined,
        dir_y: undefined,
        dir_z: undefined,
      })),
    }

    expect(beamEndPoint(catalog, 'D4', 1.5)).toBeNull()
    expect(beamEndPoint(geometry, 'Z9', 1.5)).toBeNull()
  })
})

describe('floorHeightAt (as backend floor_height)', () => {
  it.each([
    [0.0, 0.0, 0.0],
    [1.2, 1.2, 0.0],
    [1.4, 0.0, 2.4],
    [0.0, 1.3, 1.9],
    [1.6, 1.6, 3.4],
  ])('(%f, %f) → %f', (x, y, z) => {
    expect(floorHeightAt(UMB01_SHAPE, x, y)).toBeCloseTo(z, 3)
  })
})

// Поверхность шире среднего сечения (сетка по верхнему 3.2 × 3.2) на уровне 1.8 м:
// у краёв узлы подняты до «дна» стенки — так проверяется обрезка по стенке.
const WIDE_AXIS = Array.from({ length: 18 }, (_, k) => -1.6 + (k * 3.2) / 17)
const wide: OreSurfaceGrid = {
  grid: 'rect',
  nx: 18,
  ny: 18,
  x: WIDE_AXIS,
  y: WIDE_AXIS,
  z: WIDE_AXIS.map((y) => WIDE_AXIS.map((x) => Math.max(1.8, floorHeightAt(UMB01_SHAPE, x, y)))),
  min: 1.8,
  max: 3.4,
}

describe('surfaceMesh with shape: cells lying on the wall are not drawn', () => {
  it('prod surface lies within the middle section: nothing dropped', () => {
    expect(surface.x[0]).toBeCloseTo(-1.2)
    expect(surfaceMesh(surface, UMB01_SHAPE).indices).toHaveLength(2 * 17 * 17 * 3)
  })

  it('surface wider than the vessel at its level: wall cells dropped, cells with ore kept', () => {
    const all = surfaceMesh(wide)
    const cut = surfaceMesh(wide, UMB01_SHAPE)

    expect(cut.indices.length).toBeLessThan(all.indices.length)
    expect(cut.indices.length).toBeGreaterThan(0)
    // Каждая оставшаяся ячейка имеет узел над «дном».
    for (let t = 0; t < cut.indices.length; t += 6) {
      const nodes = [...cut.indices.slice(t, t + 6)]
      const above = nodes.some((k) => {
        const i = k % wide.nx
        const j = (k - i) / wide.nx
        return wide.z[j][i] - floorHeightAt(UMB01_SHAPE, wide.x[i], wide.y[j]) > ON_WALL_M
      })
      expect(above).toBe(true)
    }
  })

  it('wall nodes next to ore: moved to the wall at the ore height, not up the wall', () => {
    const plain = surfaceMesh(wide)
    const cut = surfaceMesh(wide, UMB01_SHAPE)
    const used = new Set(cut.indices)
    let moved = 0

    for (const k of used) {
      const h = cut.heights[k]
      const [hx, hy] = halfWidthsAt(UMB01_SHAPE, h)
      expect(Math.abs(cut.positions[k * 3])).toBeLessThanOrEqual(hx + 1e-6)
      expect(Math.abs(cut.positions[k * 3 + 2])).toBeLessThanOrEqual(hy + 1e-6)
      expect(h).toBeCloseTo(1.8) // ни одна вершина не уходит вверх по стенке
      if (h !== plain.heights[k]) moved++
    }
    expect(moved).toBeGreaterThan(0)
  })

  it('surface at the top of the vessel — nothing dropped', () => {
    const flat: OreSurfaceGrid = {
      ...surface,
      z: surface.z.map((row) => row.map(() => 3.4)),
      min: 3.4,
      max: 3.4,
    }

    expect(surfaceMesh(flat, UMB01_SHAPE).indices).toHaveLength(2 * 17 * 17 * 3)
  })
})

describe('surfaceColorRange (5th…95th percentile of nodes)', () => {
  it('cuts the extreme nodes: 0…100 in 101 nodes → 5…95', () => {
    const values = Array.from({ length: 101 }, (_, k) => k)
    const grid: OreSurfaceGrid = {
      grid: 'rect',
      nx: 101,
      ny: 1,
      x: values,
      y: [0],
      z: [values],
      min: 0,
      max: 100,
    }

    expect(surfaceColorRange(grid)).toEqual({ min: 5, max: 95 })
  })

  it('stays within min…max of the surface and min ≤ max', () => {
    const range = surfaceColorRange(surface)

    expect(range.min).toBeGreaterThanOrEqual(surface.min)
    expect(range.max).toBeLessThanOrEqual(surface.max)
    expect(range.min).toBeLessThanOrEqual(range.max)
    expect(range.max - range.min).toBeLessThan(surface.max - surface.min)
  })

  it('with shape: nodes lying on the wall (up to the vessel top) do not stretch the scale', () => {
    const plain = surfaceColorRange(wide)
    const ore = surfaceColorRange(wide, UMB01_SHAPE)

    expect(plain.max).toBeCloseTo(3.4) // угловые узлы на стенке у верха сосуда
    expect(ore).toEqual({ min: 1.8, max: 1.8 })
  })

  it('flat surface — its own height', () => {
    const flat: OreSurfaceGrid = {
      ...tiny,
      z: [
        [1.5, 1.5, 1.5],
        [1.5, 1.5, 1.5],
      ],
      min: 1.5,
      max: 1.5,
    }

    expect(surfaceColorRange(flat)).toEqual({ min: 1.5, max: 1.5 })
  })
})

describe('BUNKER_TO_WORLD_SCALE (bunker axes → three.js without a mirror)', () => {
  it('the axis swap together with the scale keeps right-handed axes', () => {
    const [sx, sy, sz] = BUNKER_TO_WORLD_SCALE
    const toWorld = ([x, y, z]: number[]) => [x * sx, z * sy, y * sz]
    const ex = toWorld([1, 0, 0])
    const ey = toWorld([0, 1, 0])
    const ez = toWorld([0, 0, 1])
    const cross = [
      ex[1] * ey[2] - ex[2] * ey[1],
      ex[2] * ey[0] - ex[0] * ey[2],
      ex[0] * ey[1] - ex[1] * ey[0],
    ]
    expect(cross.map((v) => v + 0)).toEqual(ez.map((v) => v + 0))
  })
})

describe('bunkerToWorld (same mapping as the mirrored group, for objects outside it)', () => {
  it('(x, y, z) → [x, z, −y]', () => {
    expect(bunkerToWorld(1.2, -1.19712, 3.2)).toEqual([1.2, 3.2, 1.19712])
  })
})
