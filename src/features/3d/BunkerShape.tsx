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

/**
 * Bunker envelope: the production "tiered_rect" vessel model from /geometry
 * (or the dev fallback shape). The wall rings come from `vesselRings(shape)`:
 * the three MBR cross-sections — bottom, middle and top, each with its own
 * independent X/Y half-widths — plus a straight vertical run to
 * `vessel_height_m` when it is above `top_height_m` (e.g. a mounting collar /
 * headspace). Below the bottom and above the top the walls are vertical, which
 * is exactly how the backend's `half_widths` treats them, so the ore surface
 * never pokes through a wall. Rotated around the vertical axis by
 * `rotation_deg` (always a multiple of 90°, per the Configurator). Rendered as
 * a translucent shell with edge lines so the ore surface and beam markers
 * remain visible inside — this is a spatial reference, not a solid object.
 */
export function BunkerShape({ shape }: BunkerShapeProps) {
  const rings = useMemo<Ring[]>(() => vesselRings(shape), [shape])

  const geometry = useMemo(() => buildTieredShellGeometry(rings), [rings])
  const wireframeGeometry = useMemo(() => buildTieredWireframeGeometry(rings), [rings])

  useEffect(
    () => () => {
      geometry.dispose()
      wireframeGeometry.dispose()
    },
    [geometry, wireframeGeometry],
  )

  const rotationRad = THREE.MathUtils.degToRad(shape.rotation_deg ?? 0)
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
