import { useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { BunkerGeometry, ParsedBeam } from '../../types'
import { BEAM_AXES, BEAM_POSITIONS, FALLBACK_BUNKER_SHAPE } from '../../config'
import { resolveBeamXY, maxBeamRadius, maxShapeHorizontalExtent } from '../../lib/geometryUtils'
import { heightToColor, computeHeightRange } from '../../lib/colorScale'
import { beamEndPoint, surfaceNorm } from '../../lib/oreSurface'
import { BeamTooltip } from '../dashboard/BeamTooltip'
import { hasDisplayHeight, isBeamDisabled, isBeamOnWall } from '../../lib/parseMeasurement'

interface BeamMarkersProps {
  beams: ParsedBeam[]
  geometry: BunkerGeometry | undefined
  selectedBeam: string | null
  onSelectBeam: (name: string | null) => void
  showAllExceptDisabled?: boolean
  /** min/max поверхности: годные лучи красятся той же шкалой, что и поверхность. */
  colorRange?: { min: number; max: number } | null
}

const MARKER_RADIUS = 0.04
const UNRELIABLE_COLOR = '#64748b'
const WALL_COLOR = '#eab308'

/**
 * One marker per beam, positioned at its real (or fallback) x/y and at its
 * measured height. Reliable beams — the ones the ore surface is built from —
 * render as solid spheres coloured on the surface's own scale (so a marker
 * matches the surface under it) and are always labelled. All other beams are
 * small grey translucent wireframe octahedra with no height colour — a distinct
 * shape, not just a dimmer colour, per the colourblind-accessibility rule — and
 * are labelled only on hover/selection. With showAllExceptDisabled, unreliable
 * beams with a positive height sit at that height and Disabled beams are
 * omitted. A beam stopped at the wall sits at its hit point (from /geometry):
 * with showAllExceptDisabled it renders as a yellow wireframe cube, otherwise
 * it looks like any other unreliable beam — a grey wireframe octahedron.
 * Click selects a beam (synced with the 2D grid); hover/selection shows the
 * shared tooltip.
 */
export function BeamMarkers({
  beams,
  geometry,
  selectedBeam,
  onSelectBeam,
  showAllExceptDisabled = false,
  colorRange = null,
}: BeamMarkersProps) {
  const [hoveredBeam, setHoveredBeam] = useState<string | null>(null)

  const beamMap = useMemo(() => {
    const map = new Map<string, ParsedBeam>()
    beams.forEach((b) => map.set(b.beam_name, b))
    return map
  }, [beams])

  // Без поверхности — шкала по годным лучам (их же и красим).
  const heightRange = useMemo(
    () =>
      colorRange ??
      computeHeightRange(
        beams.filter((beam) => hasDisplayHeight(beam, false)).map((b) => b.height),
      ),
    [beams, colorRange],
  )

  const fallbackMaxRadius = geometry
    ? maxBeamRadius(geometry)
    : maxShapeHorizontalExtent(FALLBACK_BUNKER_SHAPE) / 2

  const markers = useMemo(
    () =>
      BEAM_AXES.flatMap((axis) =>
        BEAM_POSITIONS.flatMap((position) => {
          const beamName = `${axis}${position}`
          const beam = beamMap.get(beamName)
          if (showAllExceptDisabled && beam && isBeamDisabled(beam)) return []

          const onWall = Boolean(beam && isBeamOnWall(beam))
          const endPoint =
            beam && geometry && !onWall && hasDisplayHeight(beam, showAllExceptDisabled)
              ? beamEndPoint(geometry, beamName, beam.height)
              : null

          const { x, y } = endPoint
            ? { x: endPoint.x, y: endPoint.y }
            : resolveBeamXY(axis, position, geometry, fallbackMaxRadius)

          let worldHeight: number
          if (onWall) {
            // Wall beams sit at the hit point on the wall/floor, like non-displayed beams.
            const geomBeam = geometry?.beams.find((b) => b.axis === axis && b.position === position)
            worldHeight = geomBeam ? geomBeam.z : 0
          } else if (beam && hasDisplayHeight(beam, showAllExceptDisabled)) {
            // Displayed beams sit on the real beam line at the measured height.
            worldHeight = endPoint ? endPoint.z : beam.height
          } else {
            // Non-displayed beams have no measured height — use the wall/floor point
            // from /geometry, or 0 when there is no geometry at all.
            const geomBeam = geometry?.beams.find((b) => b.axis === axis && b.position === position)
            worldHeight = geomBeam ? geomBeam.z : 0
          }

          return [{ beamName, beam, x, y, worldHeight, onWall }]
        }),
      ),
    [beamMap, geometry, fallbackMaxRadius, showAllExceptDisabled],
  )

  const displayBeamName = hoveredBeam ?? selectedBeam
  const displayMarker = markers.find((m) => m.beamName === displayBeamName)

  return (
    <group>
      {markers.map(({ beamName, beam, x, y, worldHeight, onWall }) => {
        const isSelected = selectedBeam === beamName
        // Wall beams get their own marker (yellow cube) only in the "all beams" mode.
        const wallMarker = onWall && showAllExceptDisabled
        const solid = Boolean(beam && hasDisplayHeight(beam, false)) && !onWall
        const color = wallMarker
          ? WALL_COLOR
          : beam && solid && beam.height !== null
            ? heightToColor(surfaceNorm(beam.height, heightRange.min, heightRange.max))
            : UNRELIABLE_COLOR

        return (
          <mesh
            key={beamName}
            position={[x, worldHeight, y]}
            scale={isSelected ? 1.7 : 1}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation()
              onSelectBeam(isSelected ? null : beamName)
            }}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation()
              setHoveredBeam(beamName)
            }}
            onPointerOut={() => setHoveredBeam((h) => (h === beamName ? null : h))}
          >
            {wallMarker ? (
              // Beam stopped at the wall, "all beams" mode — a distinct wireframe cube
              <boxGeometry args={[MARKER_RADIUS * 2, MARKER_RADIUS * 2, MARKER_RADIUS * 2]} />
            ) : solid ? (
              <sphereGeometry args={[MARKER_RADIUS, 12, 12]} />
            ) : (
              <octahedronGeometry args={[MARKER_RADIUS * 1.3, 0]} />
            )}
            <meshStandardMaterial
              color={color}
              wireframe={!solid}
              transparent={!solid}
              opacity={solid ? 1 : wallMarker ? 0.9 : 0.45}
              emissive={isSelected ? '#60a5fa' : '#000000'}
              emissiveIntensity={isSelected ? 0.6 : 0}
            />
          </mesh>
        )
      })}

      {/* Beam name tags: always for reliable beams (the surface's own points); for the rest
          only on hover/selection — dozens of tags of unreliable beams pile up */}
      {markers.map(({ beamName, beam, x, y, worldHeight }) => {
        const isHighlighted = beamName === selectedBeam || beamName === hoveredBeam
        const reliable = Boolean(beam && hasDisplayHeight(beam, false))
        if (!reliable && !isHighlighted) return null
        return (
          <Html
            key={`label-${beamName}`}
            position={[x, worldHeight + MARKER_RADIUS * 2.5, y]}
            style={{ pointerEvents: 'none' }}
            center
          >
            <span
              className={`whitespace-nowrap font-mono text-[14px] text-white ${
                isHighlighted ? 'font-semibold' : ''
              }`}
              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
            >
              {beamName}
            </span>
          </Html>
        )
      })}

      {displayMarker?.beam && (
        <Html
          position={[
            displayMarker.x,
            displayMarker.worldHeight + MARKER_RADIUS * 6,
            displayMarker.y,
          ]}
          style={{ pointerEvents: 'none' }}
          center
        >
          <BeamTooltip
            beam={displayMarker.beam}
            showHeight={showAllExceptDisabled && !isBeamDisabled(displayMarker.beam)}
          />
        </Html>
      )}
    </group>
  )
}
