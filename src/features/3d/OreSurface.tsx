import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import type { BunkerShape, OreSurfaceGrid, PolarSurfaceGrid } from '../../types'
import {
  halfWidthsAt,
  sectionRadiusAt,
  surfaceMesh,
  surfaceNorm,
  surfaceColorRange,
} from '../../lib/oreSurface'
import { heightToColor } from '../../lib/colorScale'

interface OreSurfaceProps {
  surface: OreSurfaceGrid | PolarSurfaceGrid | null
  shape: BunkerShape
  avgLevel: number | null
}

const colorHelper = new THREE.Color()

function hslToRgb(hsl: string): [number, number, number] {
  colorHelper.setStyle(hsl)
  return [colorHelper.r, colorHelper.g, colorHelper.b]
}

/**
 * Ore surface heatmap. The grid comes from the backend (`surface` in
 * /measurements/latest) — the frontend only renders it, no interpolation here.
 * Vertex colour is the height normalised to the surface's own min…max.
 *
 * Without a surface, a flat cross-section at `avgLevel` (the average ore level)
 * is shown — a rectangle for a rectangular vessel, a circle for a round one —
 * with a "surface unavailable" label; with neither, nothing.
 */
export function OreSurface({ surface, shape, avgLevel }: OreSurfaceProps) {
  const previousGeometryRef = useRef<THREE.BufferGeometry | null>(null)

  const bufferGeometry = useMemo(() => {
    if (!surface) return null
    previousGeometryRef.current?.dispose()

    const mesh = surfaceMesh(surface, shape)
    const range = surfaceColorRange(surface, shape)
    const colors = new Float32Array(mesh.heights.length * 3)
    for (let k = 0; k < mesh.heights.length; k++) {
      const [r, g, b] = hslToRgb(heightToColor(surfaceNorm(mesh.heights[k], range.min, range.max)))
      colors[k * 3] = r
      colors[k * 3 + 1] = g
      colors[k * 3 + 2] = b
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3))
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geom.setIndex(mesh.indices)
    geom.computeVertexNormals()

    previousGeometryRef.current = geom
    return geom
  }, [surface, shape])

  useEffect(() => () => previousGeometryRef.current?.dispose(), [])

  if (surface && bufferGeometry) {
    return (
      <mesh geometry={bufferGeometry}>
        <meshStandardMaterial
          vertexColors
          side={THREE.DoubleSide}
          roughness={0.85}
          metalness={0.05}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
    )
  }

  if (avgLevel !== null) {
    const [hx, hy] = shape.type === 'tiered_round' ? [0, 0] : halfWidthsAt(shape, avgLevel)
    return (
      <group>
        <mesh position={[0, avgLevel, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          {shape.type === 'tiered_round' ? (
            <circleGeometry args={[sectionRadiusAt(shape, avgLevel), 64]} />
          ) : (
            <planeGeometry args={[hx * 2, hy * 2]} />
          )}
          <meshStandardMaterial
            color="#64748b"
            transparent
            opacity={0.35}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <Html position={[0, avgLevel, 0]} center style={{ pointerEvents: 'none' }}>
          <span
            className="whitespace-nowrap text-[12px] text-slate-300"
            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
          >
            поверхность недоступна
          </span>
        </Html>
      </group>
    )
  }

  return null
}
