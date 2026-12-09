import { useEffect, useMemo } from 'react'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import type { BunkerShape as BunkerShapeInfo } from '../../types'
import { maxShapeHorizontalExtent } from '../../lib/geometryUtils'
import { vesselRings } from '../../lib/oreSurface'

interface BunkerShapeProps {
  shape: BunkerShapeInfo
}

/** Height reference ticks (0 / 25 / 50 / 75 / 100 %) along one side of the bunker wall. */
function ScaleTicks({ heightM, radiusM }: { heightM: number; radiusM: number }) {
  const fractions = [0, 0.25, 0.5, 0.75, 1]
  return (
    <>
      {fractions.map((f) => (
        <Html key={f} position={[radiusM + 0.3, f * heightM, 0]} style={{ pointerEvents: 'none' }}>
          <span className="whitespace-nowrap font-mono text-[10px] text-slate-500">
            {(f * heightM).toFixed(1)} м
          </span>
        </Html>
      ))}
    </>
  )
}

interface Ring {
  xHalf: number
  yHalf: number
  z: number
}

/**
 * Builds an open-ended shell (no top/bottom caps, matching the old cone's
 * `openEnded=true`) through a stack of rectangular rings, one per height
 * level. Each ring is a plain axis-aligned rectangle (4 corners) — the tank's
 * X and Y widths are independent at each level, so this can't be a
 * THREE.CylinderGeometry/LatheGeometry (those assume a shape of revolution).
 */
function buildTieredShellGeometry(rings: Ring[]): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []
  const CORNERS_PER_RING = 4

  rings.forEach(({ xHalf, yHalf, z }) => {
    const corners: Array<[number, number]> = [
      [-xHalf, -yHalf],
      [xHalf, -yHalf],
      [xHalf, yHalf],
      [-xHalf, yHalf],
    ]
    corners.forEach(([x, y]) => positions.push(x, z, y))
  })

  for (let r = 0; r < rings.length - 1; r++) {
    const base = r * CORNERS_PER_RING
    const nextBase = (r + 1) * CORNERS_PER_RING
    for (let c = 0; c < CORNERS_PER_RING; c++) {
      const cNext = (c + 1) % CORNERS_PER_RING
      const a = base + c
      const b = base + cNext
      const aTop = nextBase + c
      const bTop = nextBase + cNext
      indices.push(a, b, aTop)
      indices.push(b, bTop, aTop)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

/**
 * Builds the outline explicitly (perimeter loop per ring + the 4 vertical
 * corner lines between consecutive rings) instead of relying on drei's
 * `<Edges>` (which keeps/drops edges by the dihedral angle between adjacent
 * faces, default threshold 15°). The rectangle→trapezoid seam tapers X and Y
 * by different amounts, so on two of the four walls that angle can fall
 * below the threshold — `<Edges>` would silently drop those two seam lines.
 * A schematic reference wireframe shouldn't depend on that heuristic at all,
 * so every ring's perimeter and every corner's vertical run is always drawn.
 */
function buildTieredWireframeGeometry(rings: Ring[]): THREE.BufferGeometry {
  const points: THREE.Vector3[] = []
  const CORNERS_PER_RING = 4

  const cornerPoint = (ring: Ring, c: number): THREE.Vector3 => {
    const signs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]
    const [sx, sy] = signs[c]
    return new THREE.Vector3(sx * ring.xHalf, ring.z, sy * ring.yHalf)
  }

  rings.forEach((ring) => {
    for (let c = 0; c < CORNERS_PER_RING; c++) {
      const cNext = (c + 1) % CORNERS_PER_RING
      points.push(cornerPoint(ring, c), cornerPoint(ring, cNext))
    }
  })

  for (let r = 0; r < rings.length - 1; r++) {
    for (let c = 0; c < CORNERS_PER_RING; c++) {
      points.push(cornerPoint(rings[r], c), cornerPoint(rings[r + 1], c))
    }
  }

  return new THREE.BufferGeometry().setFromPoints(points)
}

const ROUND_SIDES = 64
const ROUND_GENERATRICES = 8

interface RoundRing {
  radius: number
  z: number
}

/** Round shell: each wall ring is a 64-gon, consecutive rings are joined by quads. */
function buildRoundShellGeometry(rings: RoundRing[]): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []

  rings.forEach(({ radius, z }) => {
    for (let k = 0; k < ROUND_SIDES; k++) {
      const theta = (k / ROUND_SIDES) * Math.PI * 2
      positions.push(radius * Math.cos(theta), z, radius * Math.sin(theta))
    }
  })

  for (let r = 0; r < rings.length - 1; r++) {
    const base = r * ROUND_SIDES
    const nextBase = (r + 1) * ROUND_SIDES
    for (let k = 0; k < ROUND_SIDES; k++) {
      const kNext = (k + 1) % ROUND_SIDES
      const a = base + k
      const b = base + kNext
      const aTop = nextBase + k
      const bTop = nextBase + kNext
      indices.push(a, b, aTop)
      indices.push(b, bTop, aTop)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

/**
 * Round wireframe: the circumference of each ring plus 8 generatrices through 45°
 * between consecutive rings. Drawn explicitly (like the rectangular outline), so
 * no seam is dropped by a dihedral-angle heuristic.
 */
function buildRoundWireframeGeometry(rings: RoundRing[]): THREE.BufferGeometry {
  const points: THREE.Vector3[] = []
  const pointAt = (ring: RoundRing, k: number): THREE.Vector3 => {
    const theta = (k / ROUND_SIDES) * Math.PI * 2
    return new THREE.Vector3(ring.radius * Math.cos(theta), ring.z, ring.radius * Math.sin(theta))
  }

  rings.forEach((ring) => {
    for (let k = 0; k < ROUND_SIDES; k++) {
      points.push(pointAt(ring, k), pointAt(ring, (k + 1) % ROUND_SIDES))
    }
  })

  for (let r = 0; r < rings.length - 1; r++) {
    for (let g = 0; g < ROUND_GENERATRICES; g++) {
      const k = (g / ROUND_GENERATRICES) * ROUND_SIDES
      points.push(pointAt(rings[r], k), pointAt(rings[r + 1], k))
    }
  }

  return new THREE.BufferGeometry().setFromPoints(points)
}

/**
 * Bunker envelope from /geometry (or the dev fallback shape), either the
 * rectangular "tiered_rect" model or the round "tiered_round" one. The wall rings
 * come from `vesselRings(shape)`: the vessel parts stacked from the floor
 * (bottom → middle section, constant middle section, middle → top section), plus
 * a vertical run to `vessel_height_m` when it is higher — exactly how the backend
 * treats them, so the ore surface never pokes through a wall. A rectangular
 * footprint is rotated around the vertical axis by `rotation_deg` (always a
 * multiple of 90°, per the Configurator); a round one has no rotation. Rendered as
 * a translucent shell with edge lines so the ore surface and beam markers remain
 * visible inside — this is a spatial reference, not a solid object.
 */
export function BunkerShape({ shape }: BunkerShapeProps) {
  const { geometry, wireframeGeometry } = useMemo(() => {
    const rings = vesselRings(shape)
    if (shape.type === 'tiered_round') {
      const roundRings: RoundRing[] = rings.map((ring) => ({ radius: ring.radius ?? 0, z: ring.z }))
      return {
        geometry: buildRoundShellGeometry(roundRings),
        wireframeGeometry: buildRoundWireframeGeometry(roundRings),
      }
    }
    const rectRings: Ring[] = rings.map((ring) => ({
      xHalf: ring.xHalf ?? 0,
      yHalf: ring.yHalf ?? 0,
      z: ring.z,
    }))
    return {
      geometry: buildTieredShellGeometry(rectRings),
      wireframeGeometry: buildTieredWireframeGeometry(rectRings),
    }
  }, [shape])

  useEffect(
    () => () => {
      geometry.dispose()
      wireframeGeometry.dispose()
    },
    [geometry, wireframeGeometry],
  )

  const rotationRad =
    shape.type === 'tiered_rect' ? THREE.MathUtils.degToRad(shape.rotation_deg ?? 0) : 0
  const maxExtent = maxShapeHorizontalExtent(shape)

  return (
    <group>
      <group rotation={[0, rotationRad, 0]}>
        <mesh geometry={geometry}>
          <meshStandardMaterial
            color="#1e293b"
            transparent
            opacity={0.15}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <lineSegments geometry={wireframeGeometry}>
          <lineBasicMaterial color="#475569" />
        </lineSegments>
      </group>
      <axesHelper args={[maxExtent * 0.3]} />
      <ScaleTicks heightM={shape.vessel_height_m} radiusM={maxExtent / 2} />
    </group>
  )
}
