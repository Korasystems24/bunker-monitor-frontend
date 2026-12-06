import type { BunkerGeometry, BunkerShape, OreSurfaceGrid } from '../types'

/** A height spread at or below this (metres) is drawn as one flat colour. */
export const FLAT_SURFACE_M = 0.01

// Float subtraction of decimal metres is not exact (e.g. 1.51 − 1.5 =
// 0.010000000000000009), so a spread meant to be exactly FLAT_SURFACE_M would
// otherwise miss the flat branch. A sub-nanometre slack keeps the documented
// "≤ FLAT_SURFACE_M" behaviour.
const FLAT_EPSILON_M = 1e-9

function isFlatSurface(min: number, max: number): boolean {
  return max - min <= FLAT_SURFACE_M + FLAT_EPSILON_M
}

export interface SurfaceMesh {
  /** Interleaved [x, height, y] per node — three.js order, vertex k = j·nx + i. */
  positions: Float32Array
  /** Height of each node (z[j][i]), same vertex order. Plain numbers: heights are
   * reported/compared as metres, and float32 rounding would distort values like 1.1. */
  heights: number[]
  indices: number[]
}

/**
 * Triangulate the backend surface grid. Vertex k = j·nx + i sits at
 * (x[i], z[j][i], y[j]) — X/Y are the bunker footprint, the height is the
 * three.js Y axis. Each grid cell becomes two triangles.
 */
/** Узел ближе этого к «дну» под ним считается лежащим на стенке (руды над ним нет). */
export const ON_WALL_M = 0.01

/**
 * Треугольная сетка поверхности. С `shape` ячейки, у которых все 4 узла лежат на
 * стенке (backend поднял их до «дна»), не рисуются: там руды нет, а поверхность
 * совпала бы со стенкой бункера и мерцала бы вместе с ней.
 */
export function surfaceMesh(s: OreSurfaceGrid, shape?: BunkerShape): SurfaceMesh {
  const { nx, ny, x, y, z } = s
  const count = nx * ny
  const positions = new Float32Array(count * 3)
  const heights: number[] = []

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      const height = z[j][i]
      positions[k * 3] = x[i]
      positions[k * 3 + 1] = height
      positions[k * 3 + 2] = y[j]
      heights.push(height)
    }
  }

  const onWall = (k: number): boolean => {
    if (!shape) return false
    const i = k % nx
    const j = (k - i) / nx
    return heights[k] - floorHeightAt(shape, x[i], y[j]) <= ON_WALL_M
  }

  const indices: number[] = []
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i
      const b = a + 1
      const c = a + nx
      const d = c + 1
      if (onWall(a) && onWall(b) && onWall(c) && onWall(d)) continue
      indices.push(a, b, c)
      indices.push(b, d, c)
    }
  }

  return { positions, heights, indices }
}

/**
 * Normalise a surface height to 0…1 for the colour scale. A spread at or below
 * FLAT_SURFACE_M renders as one colour (0.5); values outside min…max clamp.
 */
export function surfaceNorm(z: number, min: number, max: number): number {
  if (isFlatSurface(min, max)) return 0.5
  const norm = (z - min) / (max - min)
  return Math.max(0, Math.min(1, norm))
}

/**
 * Legend values for the surface colour scale: 5 evenly spaced levels from max
 * down to min, or a single midpoint when the surface is flat.
 */
export function surfaceLegend(min: number, max: number): number[] {
  if (isFlatSurface(min, max)) return [(min + max) / 2]
  const step = (max - min) / 4
  return [max, max - step, max - 2 * step, max - 3 * step, min]
}

interface ShapeLevel {
  z: number
  xHalf: number
  yHalf: number
}

function shapeLevels(shape: BunkerShape): [ShapeLevel, ShapeLevel, ShapeLevel] {
  return [
    { z: shape.bottom_height_m, xHalf: shape.bottom_x_m / 2, yHalf: shape.bottom_y_m / 2 },
    { z: shape.middle_height_m, xHalf: shape.middle_x_m / 2, yHalf: shape.middle_y_m / 2 },
    { z: shape.top_height_m, xHalf: shape.top_x_m / 2, yHalf: shape.top_y_m / 2 },
  ]
}

/**
 * Half-widths of the vessel cross-section at height z, linearly between the
 * bottom → middle → top sections; below the bottom and above the top the
 * widths stay constant (vertical walls).
 */
export function halfWidthsAt(shape: BunkerShape, z: number): [number, number] {
  const [bottom, middle, top] = shapeLevels(shape)
  if (z <= bottom.z) return [bottom.xHalf, bottom.yHalf]
  if (z >= top.z) return [top.xHalf, top.yHalf]

  const [lo, hi] = z <= middle.z ? [bottom, middle] : [middle, top]
  const span = hi.z - lo.z
  const t = span === 0 ? 0 : (z - lo.z) / span
  return [lo.xHalf + (hi.xHalf - lo.xHalf) * t, lo.yHalf + (hi.yHalf - lo.yHalf) * t]
}

export interface VesselRing {
  xHalf: number
  yHalf: number
  z: number
}

/**
 * Wall rings of the vessel: the three MBR cross-sections (bottom, middle, top)
 * plus a straight vertical run to `vessel_height_m` when it is above the top
 * section. Always at least 2 rings.
 */
export function vesselRings(shape: BunkerShape): VesselRing[] {
  const [bottom, middle, top] = shapeLevels(shape)
  const rings: VesselRing[] = [
    { xHalf: bottom.xHalf, yHalf: bottom.yHalf, z: bottom.z },
    { xHalf: middle.xHalf, yHalf: middle.yHalf, z: middle.z },
    { xHalf: top.xHalf, yHalf: top.yHalf, z: top.z },
  ]
  if (shape.vessel_height_m > top.z) {
    rings.push({ xHalf: top.xHalf, yHalf: top.yHalf, z: shape.vessel_height_m })
  }
  return rings
}

/**
 * Point on a beam at a given measured height: SRP + d·(h − SRP.z)/d.z.
 * Null when the beam is unknown, has no direction (catalog geometry) or does
 * not point downward.
 */
export function beamEndPoint(
  geometry: BunkerGeometry,
  beamName: string,
  height: number,
): { x: number; y: number; z: number } | null {
  const beam = geometry.beams.find((b) => b.beam_name === beamName)
  if (!beam) return null
  const { dir_x, dir_y, dir_z } = beam
  if (dir_x === undefined || dir_y === undefined || dir_z === undefined) return null
  if (dir_z >= -1e-9) return null

  const t = (height - geometry.sensor.z) / dir_z
  return {
    x: geometry.sensor.x + dir_x * t,
    y: geometry.sensor.y + dir_y * t,
    z: height,
  }
}

/**
 * «Дно» под точкой (x, y): наименьшая высота, на которой точка помещается в сечение
 * (как `floor_height` в backend). Внутри нижнего сечения — `bottom_height_m`; если не
 * помещается и на верхнем сечении — `top_height_m`. Бисекция, точность < 1 мм.
 */
export function floorHeightAt(shape: BunkerShape, x: number, y: number): number {
  const fits = (z: number): boolean => {
    const [hx, hy] = halfWidthsAt(shape, z)
    return Math.abs(x) <= hx && Math.abs(y) <= hy
  }
  if (fits(shape.bottom_height_m)) return shape.bottom_height_m
  if (!fits(shape.top_height_m)) return shape.top_height_m
  let low = shape.bottom_height_m
  let high = shape.top_height_m
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2
    if (fits(middle)) high = middle
    else low = middle
  }
  return high
}

/** Перцентили узлов поверхности, задающие шкалу цвета (крайние узлы не растягивают её). */
export const COLOR_RANGE_PERCENTILES = [0.05, 0.95] as const

/**
 * Диапазон шкалы цвета поверхности: 5-й и 95-й перцентили высот узлов (по порядку,
 * индекс ⌊p·(n − 1)⌋). Узлы ниже/выше получают крайний цвет. Так легенда ближе к MBR:
 * на кадре прода 06.12 у MBR 2.34…2.55 м при min/max 2.05/2.72, у нас перцентили —
 * 2.31…2.54 (edge-agent, context/3d/fixtures/wcf-prod-2026-12-06-compare/).
 */
export function surfaceColorRange(s: OreSurfaceGrid): { min: number; max: number } {
  const heights = s.z.flat().sort((a, b) => a - b)
  if (heights.length === 0) return { min: s.min, max: s.max }
  const at = (p: number): number => heights[Math.floor(p * (heights.length - 1))]
  const [low, high] = COLOR_RANGE_PERCENTILES
  return { min: at(low), max: at(high) }
}
