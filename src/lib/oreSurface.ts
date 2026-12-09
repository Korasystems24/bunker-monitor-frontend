import type {
  BunkerGeometry,
  BunkerShape,
  OreSurfaceGrid,
  PolarSurfaceGrid,
  RoundShape,
} from '../types'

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
  /** Interleaved [x, height, y] per node — three.js order, vertex k = j·ncols + i
   * (ncols = nx for a rectangular grid, n_angle for a polar one). */
  positions: Float32Array
  /** Height of each node (z[j][i]), same vertex order. Plain numbers: heights are
   * reported/compared as metres, and float32 rounding would distort values like 1.1. */
  heights: number[]
  indices: number[]
}

/** Узел ближе этого к «дну» под ним считается лежащим на стенке (руды над ним нет). */
export const ON_WALL_M = 0.01

/**
 * Масштаб группы сцены: компоненты ставят точку бункера (x, y, z) как [x, z, y] — это
 * перестановка двух осей, то есть зеркало. Отражение по Z мира даёт [x, z, −y]: правые
 * оси бункера переходят в правые оси three.js без зеркала.
 */
export const BUNKER_TO_WORLD_SCALE: [number, number, number] = [1, 1, -1]

/**
 * Точка бункера (x, y, z) в координатах мира three.js — то же, что перестановка
 * [x, z, y] внутри группы с масштабом BUNKER_TO_WORLD_SCALE. Для объектов вне этой
 * группы (линии drei в отражённой группе не рисуются: их полоски оказываются
 * обратной стороной).
 */
export function bunkerToWorld(x: number, y: number, z: number): [number, number, number] {
  const [sx, sy, sz] = BUNKER_TO_WORLD_SCALE
  return [x * sx, z * sy, y * sz]
}

/**
 * Треугольная сетка поверхности. С `shape`:
 * - ячейки, у которых все 4 узла лежат на стенке (backend поднял их до «дна»), не
 *   рисуются — руды там нет;
 * - узел на стенке рядом с рудой ставится на среднюю высоту соседних узлов с рудой и
 *   придвигается к стенке на этой высоте. Иначе крайние ячейки тянулись бы скатом по
 *   стенке вверх, до «дна» под узлом (у краёв верхнего сечения — до верха сосуда).
 */
export function surfaceMesh(
  s: OreSurfaceGrid | PolarSurfaceGrid,
  shape?: BunkerShape,
): SurfaceMesh {
  return s.grid === 'polar' ? polarSurfaceMesh(s, shape) : rectSurfaceMesh(s, shape)
}

function rectSurfaceMesh(s: OreSurfaceGrid, shape?: BunkerShape): SurfaceMesh {
  const { nx, ny, x, y, z } = s
  const count = nx * ny
  const positions = new Float32Array(count * 3)
  const heights: number[] = z.flat()
  const onWall: boolean[] = heights.map((height, k) => {
    if (!shape) return false
    const i = k % nx
    const j = (k - i) / nx
    return height - floorHeightAt(shape, x[i], y[j]) <= ON_WALL_M
  })

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      let px = x[i]
      let py = y[j]
      if (shape && onWall[k]) {
        const ore: number[] = []
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const ni = i + di
            const nj = j + dj
            if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue
            const n = nj * nx + ni
            if (!onWall[n]) ore.push(z[nj][ni])
          }
        }
        if (ore.length > 0) {
          const h = ore.reduce((sum, v) => sum + v, 0) / ore.length
          const [hx, hy] = halfWidthsAt(shape, h)
          px = Math.max(-hx, Math.min(hx, px))
          py = Math.max(-hy, Math.min(hy, py))
          heights[k] = h
        }
      }
      positions[k * 3] = px
      positions[k * 3 + 1] = heights[k]
      positions[k * 3 + 2] = py
    }
  }

  const indices: number[] = []
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i
      const b = a + 1
      const c = a + nx
      const d = c + 1
      if (onWall[a] && onWall[b] && onWall[c] && onWall[d]) continue
      indices.push(a, b, c)
      indices.push(b, d, c)
    }
  }

  return { positions, heights, indices }
}

/** Polar coordinates of every node, row-major: vertex k = j·n_angle + i. */
function polarNode(s: PolarSurfaceGrid, j: number, i: number): { x: number; y: number } {
  const theta = (s.angle_deg[i] * Math.PI) / 180
  const r = s.radius_m[j]
  return { x: r * Math.cos(theta), y: r * Math.sin(theta) }
}

function polarSurfaceMesh(s: PolarSurfaceGrid, shape?: BunkerShape): SurfaceMesh {
  const { n_angle, n_ring, z } = s
  const count = n_angle * n_ring
  const positions = new Float32Array(count * 3)
  const heights: number[] = z.flat()
  const onWall: boolean[] = heights.map((height, k) => {
    if (!shape) return false
    const i = k % n_angle
    const j = (k - i) / n_angle
    const { x, y } = polarNode(s, j, i)
    return height - floorHeightAt(shape, x, y) <= ON_WALL_M
  })

  for (let j = 0; j < n_ring; j++) {
    for (let i = 0; i < n_angle; i++) {
      const k = j * n_angle + i
      let { x: px, y: py } = polarNode(s, j, i)
      if (shape && onWall[k]) {
        const ore: number[] = []
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const nj = j + dj
            if (nj < 0 || nj >= n_ring) continue
            const ni = (i + di + n_angle) % n_angle
            const n = nj * n_angle + ni
            if (!onWall[n]) ore.push(z[nj][ni])
          }
        }
        if (ore.length > 0) {
          const h = ore.reduce((sum, v) => sum + v, 0) / ore.length
          if (shape.type === 'tiered_round') {
            // Move the node radially to the wall at the ore height.
            const r = Math.min(s.radius_m[j], sectionRadiusAt(shape, h))
            const theta = (s.angle_deg[i] * Math.PI) / 180
            px = r * Math.cos(theta)
            py = r * Math.sin(theta)
          } else {
            const [hx, hy] = halfWidthsAt(shape, h)
            px = Math.max(-hx, Math.min(hx, px))
            py = Math.max(-hy, Math.min(hy, py))
          }
          heights[k] = h
        }
      }
      positions[k * 3] = px
      positions[k * 3 + 1] = heights[k]
      positions[k * 3 + 2] = py
    }
  }

  const indices: number[] = []
  for (let j = 0; j < n_ring - 1; j++) {
    for (let i = 0; i < n_angle; i++) {
      const iNext = (i + 1) % n_angle
      const a = j * n_angle + i
      const b = j * n_angle + iNext
      const c = (j + 1) * n_angle + i
      const d = (j + 1) * n_angle + iNext
      if (onWall[a] && onWall[b] && onWall[c] && onWall[d]) continue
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

/**
 * Heights above the floor of the top of the bottom part, the top of the middle part
 * and the top of the vessel. `*_height_m` are heights of the parts, not section
 * levels: the parts stand on each other, so the levels accumulate (as
 * `section_levels` in the backend).
 */
export function sectionLevels(shape: BunkerShape): [number, number, number] {
  const z2 = shape.bottom_height_m
  const z3 = z2 + shape.middle_height_m
  return [z2, z3, z3 + shape.top_height_m]
}

/**
 * Half-widths of the vessel cross-section at height z (as backend `half_widths`):
 * in the bottom part they grow linearly from the bottom section to the middle one,
 * in the middle part they stay constant, in the top part they grow to the top
 * section; above the vessel the walls are vertical. Without a bottom part the floor
 * is the middle section.
 */
export function halfWidthsAt(shape: BunkerShape, z: number): [number, number] {
  const [z2, z3, z4] = sectionLevels(shape)
  if (shape.type === 'tiered_round') {
    const radius = sectionRadiusAt(shape, z)
    return [radius, radius]
  }
  const lerp = (a: number, b: number, t: number) => (a + (b - a) * t) / 2
  if (z2 > 0 && z < z2) {
    const t = Math.max(z, 0) / z2
    return [
      lerp(shape.bottom_x_m, shape.middle_x_m, t),
      lerp(shape.bottom_y_m, shape.middle_y_m, t),
    ]
  }
  if (z <= z3) return [shape.middle_x_m / 2, shape.middle_y_m / 2]
  if (z >= z4) return [shape.top_x_m / 2, shape.top_y_m / 2]
  const t = (z - z3) / (z4 - z3)
  return [lerp(shape.middle_x_m, shape.top_x_m, t), lerp(shape.middle_y_m, shape.top_y_m, t)]
}

/**
 * Radius of the round vessel cross-section at height z (as backend `section_radius`):
 * in the bottom part it changes linearly from the bottom section to the middle one,
 * in the middle part it stays constant, in the top part it changes to the top section;
 * below the floor — as at the floor, above the vessel — as the top section (vertical
 * walls). Without a bottom part the floor is the middle section.
 */
export function sectionRadiusAt(shape: RoundShape, z: number): number {
  const [z2, z3, z4] = sectionLevels(shape)
  const lerp = (a: number, b: number, t: number) => (a + (b - a) * t) / 2
  if (z2 > 0 && z < z2) {
    const t = Math.max(z, 0) / z2
    return lerp(shape.bottom_diameter_m, shape.middle_diameter_m, t)
  }
  if (z <= z3) return shape.middle_diameter_m / 2
  if (z >= z4) return shape.top_diameter_m / 2
  const t = (z - z3) / (z4 - z3)
  return lerp(shape.middle_diameter_m, shape.top_diameter_m, t)
}

export interface VesselRing {
  z: number
  /** Half-widths of a rectangular ring (rectangular vessels only). */
  xHalf?: number
  yHalf?: number
  /** Radius of a round ring (round vessels only). */
  radius?: number
}

/**
 * Wall rings of the vessel from the floor up: the bottom section on the floor, the
 * middle section at the bottom and the top of the middle part, the top section at
 * the top of the vessel, plus a vertical run to `vessel_height_m` when it is higher.
 * Zero-height parts add no ring. Rectangular rings carry `xHalf`/`yHalf`, round
 * rings carry `radius`.
 */
export function vesselRings(shape: BunkerShape): VesselRing[] {
  const [z2, z3, z4] = sectionLevels(shape)
  if (shape.type === 'tiered_round') {
    const ring = (diameter: number, z: number): VesselRing => ({
      radius: diameter / 2,
      z,
    })
    const rings: VesselRing[] = []
    if (z2 > 0) rings.push(ring(shape.bottom_diameter_m, 0))
    rings.push(ring(shape.middle_diameter_m, z2))
    if (z3 > z2) rings.push(ring(shape.middle_diameter_m, z3))
    if (z4 > z3) rings.push(ring(shape.top_diameter_m, z4))
    if (shape.vessel_height_m > z4) rings.push(ring(shape.top_diameter_m, shape.vessel_height_m))
    return rings
  }
  const ring = (x: number, y: number, z: number): VesselRing => ({ xHalf: x / 2, yHalf: y / 2, z })
  const rings: VesselRing[] = []
  if (z2 > 0) rings.push(ring(shape.bottom_x_m, shape.bottom_y_m, 0))
  rings.push(ring(shape.middle_x_m, shape.middle_y_m, z2))
  if (z3 > z2) rings.push(ring(shape.middle_x_m, shape.middle_y_m, z3))
  if (z4 > z3) rings.push(ring(shape.top_x_m, shape.top_y_m, z4))
  if (shape.vessel_height_m > z4)
    rings.push(ring(shape.top_x_m, shape.top_y_m, shape.vessel_height_m))
  return rings
}

/**
 * Point on a beam at a given measured height: from the sensor along the beam
 * direction down to that height.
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
 * «Дно» под точкой (x, y): наименьшая высота ≥ 0, на которой точка помещается в сечение
 * (как `floor_height` в backend). Помещается на дне — 0; не помещается и на верху
 * сосуда — высота сосуда. Бисекция, точность < 1 мм.
 */
export function floorHeightAt(shape: BunkerShape, x: number, y: number): number {
  if (shape.type === 'tiered_round') return roundFloorHeightAt(shape, x, y)
  const fits = (z: number): boolean => {
    const [hx, hy] = halfWidthsAt(shape, z)
    return Math.abs(x) <= hx && Math.abs(y) <= hy
  }
  const top = sectionLevels(shape)[2]
  if (fits(0)) return 0
  if (!fits(top)) return top
  let low = 0
  let high = top
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2
    if (fits(middle)) high = middle
    else low = middle
  }
  return high
}

/**
 * Lowest height z ≥ 0 for a round vessel (as backend `_round_floor_height`): the
 * top part may narrow, so only the bottom and middle parts are searched; if the
 * point does not fit up to the top of the middle part, the answer is the vessel
 * height. Bisection, accuracy < 1 mm.
 */
function roundFloorHeightAt(shape: RoundShape, x: number, y: number): number {
  const [, z3, z4] = sectionLevels(shape)
  const fits = (z: number): boolean => {
    const radius = sectionRadiusAt(shape, z)
    return x * x + y * y <= radius * radius
  }
  if (fits(0)) return 0
  if (!fits(z3)) return z4
  let low = 0
  let high = z3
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
 * Диапазон шкалы цвета поверхности: 5-й и 95-й перцентили высот узлов. Узлы ниже/выше
 * получают крайний цвет, поэтому отдельные выбросы не растягивают шкалу.
 * С `shape` узлы, лежащие на стенке (не выше «дна» больше чем на ON_WALL_M), не
 * учитываются: это не руда, а стенка сосуда (у краёв верхнего сечения — до его верха).
 */
export function surfaceColorRange(
  s: OreSurfaceGrid | PolarSurfaceGrid,
  shape?: BunkerShape,
): { min: number; max: number } {
  const all = s.z.flat()
  let ore: number[]
  if (!shape) {
    ore = all
  } else if (s.grid === 'polar') {
    ore = []
    for (let j = 0; j < s.n_ring; j++) {
      for (let i = 0; i < s.n_angle; i++) {
        const { x, y } = polarNode(s, j, i)
        if (s.z[j][i] - floorHeightAt(shape, x, y) > ON_WALL_M) ore.push(s.z[j][i])
      }
    }
  } else {
    ore = s.z.flatMap((row, j) =>
      row.filter((z, i) => z - floorHeightAt(shape, s.x[i], s.y[j]) > ON_WALL_M),
    )
  }
  const heights = (ore.length > 0 ? ore : all).sort((a, b) => a - b)
  if (heights.length === 0) return { min: s.min, max: s.max }
  const at = (p: number): number => heights[Math.floor(p * (heights.length - 1))]
  const [low, high] = COLOR_RANGE_PERCENTILES
  return { min: at(low), max: at(high) }
}
