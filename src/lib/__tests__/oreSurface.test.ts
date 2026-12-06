// Поверхность руды из backend (поле surface в /measurements/latest) и геометрия MBR.
// edge-agent, docs/plans/mbr-surface-rendering.md, шаг 8. Фикстуры — кадр прода 30.11.2026
// (лучи GetVessel UMB01), поверхность посчитана backend (IDW, p = 3), геометрия — как /geometry.
import { describe, it, expect } from 'vitest'
import {
  beamEndPoint,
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
  it('one vertex per node, three.js order [x, height, y], vertex k = j·nx + i', () => {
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
  it('5 values from max to min with step (max − min) / 4, as in MBR', () => {
    const values = surfaceLegend(1.0, 2.0)

    expect(values).toHaveLength(5)
    ;[2.0, 1.75, 1.5, 1.25, 1.0].forEach((v, i) => expect(values[i]).toBeCloseTo(v))
  })

  it('flat surface — a single value', () => {
    expect(surfaceLegend(1.5, 1.505)).toHaveLength(1)
    expect(surfaceLegend(1.5, 1.505)[0]).toBeCloseTo(1.5025)
  })
})

describe('halfWidthsAt (sections as in MBR: linear bottom → middle → top, vertical above)', () => {
  it.each([
    [0.0, 0.9, 1.2],
    [-0.5, 0.9, 1.2],
    [0.7, 1.05, 1.2],
    [1.4, 1.2, 1.2],
    [1.7, 1.4, 1.4],
    [2.0, 1.6, 1.6],
    [3.4, 1.6, 1.6],
  ])('z = %f → (%f, %f)', (z, hx, hy) => {
    const [x, y] = halfWidthsAt(UMB01_SHAPE, z)
    expect(x).toBeCloseTo(hx)
    expect(y).toBeCloseTo(hy)
  })
})

describe('vesselRings (bunker shell)', () => {
  it('bottom, middle, top section, then vertical wall to vessel height', () => {
    const rings = vesselRings(UMB01_SHAPE)

    expect(rings).toHaveLength(4)
    const expected = [
      [0.9, 1.2, 0.0],
      [1.2, 1.2, 1.4],
      [1.6, 1.6, 2.0],
      [1.6, 1.6, 3.4],
    ]
    rings.forEach((ring, i) => {
      expect(ring.xHalf).toBeCloseTo(expected[i][0])
      expect(ring.yHalf).toBeCloseTo(expected[i][1])
      expect(ring.z).toBeCloseTo(expected[i][2])
    })
  })

  it('no vertical ring when the vessel ends at the top section', () => {
    const rings = vesselRings({ ...UMB01_SHAPE, vessel_height_m: 2.0 })

    expect(rings).toHaveLength(3)
    expect(rings[2].z).toBeCloseTo(2.0)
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

describe('beamEndPoint (point on the beam at the measured height: SRP + d·(h − SRP.z)/d.z)', () => {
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
    [0.9, 1.2, 0.0],
    [1.2, 0.0, 1.4],
    [1.4, 0.0, 1.7],
    [0.0, 1.3, 1.55],
    [1.6, 1.6, 2.0],
  ])('(%f, %f) → %f', (x, y, z) => {
    expect(floorHeightAt(UMB01_SHAPE, x, y)).toBeCloseTo(z, 3)
  })
})

describe('surfaceMesh with shape: cells lying on the wall are not drawn', () => {
  it('prod surface: border cells on the wall dropped, cells with ore kept', () => {
    const all = surfaceMesh(surface)
    const cut = surfaceMesh(surface, UMB01_SHAPE)

    expect(cut.indices.length).toBeLessThan(all.indices.length)
    expect(cut.indices.length).toBeGreaterThan(0)
    // Каждая оставшаяся ячейка имеет узел над «дном».
    for (let t = 0; t < cut.indices.length; t += 6) {
      const nodes = [...cut.indices.slice(t, t + 6)]
      const above = nodes.some((k) => {
        const i = k % surface.nx
        const j = (k - i) / surface.nx
        return surface.z[j][i] - floorHeightAt(UMB01_SHAPE, surface.x[i], surface.y[j]) > ON_WALL_M
      })
      expect(above).toBe(true)
    }
  })

  it('surface above the top section — nothing dropped', () => {
    const flat: OreSurfaceGrid = {
      ...surface,
      z: surface.z.map((row) => row.map(() => 2.5)),
      min: 2.5,
      max: 2.5,
    }

    expect(surfaceMesh(flat, UMB01_SHAPE).indices).toHaveLength(2 * 17 * 17 * 3)
  })
})

describe('surfaceColorRange (5th…95th percentile of nodes, as the MBR legend)', () => {
  it('cuts the extreme nodes: 0…100 in 101 nodes → 5…95', () => {
    const values = Array.from({ length: 101 }, (_, k) => k)
    const grid: OreSurfaceGrid = {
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
