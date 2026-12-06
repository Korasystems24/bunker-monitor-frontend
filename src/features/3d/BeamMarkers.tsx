import { useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import type { BunkerGeometry, ParsedBeam } from '../../types'
import { BEAM_AXES, BEAM_POSITIONS, FALLBACK_BUNKER_SHAPE } from '../../config'
import { resolveBeamXY, maxBeamRadius, maxShapeHorizontalExtent } from '../../lib/geometryUtils'
import { heightToColor, computeHeightRange } from '../../lib/colorScale'
import { beamEndPoint } from '../../lib/oreSurface'
import { BeamTooltip } from '../dashboard/BeamTooltip'
import { hasDisplayHeight, isBeamDisabled } from '../../lib/parseMeasurement'

interface BeamMarkersProps {
  beams: ParsedBeam[]
  geometry: BunkerGeometry | undefined
  selectedBeam: string | null
  onSelectBeam: (name: string | null) => void
  showAllExceptDisabled?: boolean
}

const MARKER_RADIUS = 0.06

/**
 * One marker per beam, positioned at its real (or fallback) x/y and at its
 * measured height. Beams with a displayed height render as solid coloured
 * spheres; the rest as translucent wireframe octahedra — a distinct shape, not
 * just a dimmer colour, per the project's colourblind-accessibility rule.
 * With showAllExceptDisabled, every non-disabled positive height from the
 * backend is displayed and Disabled beams are omitted. Click selects a beam
 * (synced with the 2D grid); hover/selection shows the shared tooltip.
 */
export function BeamMarkers({
  beams,
  geometry,
  selectedBeam,
  onSelectBeam,
  showAllExceptDisabled = false,
}: BeamMarkersProps) {
  const [hoveredBeam, setHoveredBeam] = useState<string | null>(null)

  const beamMap = useMemo(() => {
    const map = new Map<string, ParsedBeam>()
    beams.forEach((b) => map.set(b.beam_name, b))
    return map
  }, [beams])

  const heightRange = useMemo(
    () =>
      computeHeightRange(
        beams.filter((beam) => hasDisplayHeight(beam, showAllExceptDisabled)).map((b) => b.height),
      ),
    [beams, showAllExceptDisabled],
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

          const endPoint =
            beam && geometry && hasDisplayHeight(beam, showAllExceptDisabled)
              ? beamEndPoint(geometry, beamName, beam.height)
              : null

          const { x, y } = endPoint
            ? { x: endPoint.x, y: endPoint.y }
            : resolveBeamXY(axis, position, geometry, fallbackMaxRadius)

          let worldHeight: number
          if (beam && hasDisplayHeight(beam, showAllExceptDisabled)) {
            // Displayed beams sit on the real beam line at the measured height.
            worldHeight = endPoint ? endPoint.z : beam.height
          } else {
            // Non-displayed beams have no measured height — use the wall/floor point
            // from /geometry, or 0 when there is no geometry at all.
            const geomBeam = geometry?.beams.find((b) => b.axis === axis && b.position === position)
            worldHeight = geomBeam ? geomBeam.z : 0
          }

          return [{ beamName, beam, x, y, worldHeight }]
        }),
      ),
    [beamMap, geometry, fallbackMaxRadius, showAllExceptDisabled],
  )

  const displayBeamName = hoveredBeam ?? selectedBeam
  const displayMarker = markers.find((m) => m.beamName === displayBeamName)

  return (
    <group>
      {markers.map(({ beamName, beam, x, y, worldHeight }) => {
        const isSelected = selectedBeam === beamName
        const solid = showAllExceptDisabled
          ? Boolean(beam && hasDisplayHeight(beam, true))
          : Boolean(beam?.reliable)
        let color = '#4b5563'
        if (beam && hasDisplayHeight(beam, showAllExceptDisabled)) {
          const norm =
            heightRange.max === heightRange.min
              ? 0.5
              : (beam.height - heightRange.min) / (heightRange.max - heightRange.min)
          color = heightToColor(norm)
        }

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
            {solid ? (
              <sphereGeometry args={[MARKER_RADIUS, 12, 12]} />
            ) : (
              <octahedronGeometry args={[MARKER_RADIUS * 1.3, 0]} />
            )}
            <meshStandardMaterial
              color={color}
              wireframe={!solid}
              transparent={!solid}
              opacity={solid ? 1 : 0.6}
              emissive={isSelected ? '#60a5fa' : '#000000'}
              emissiveIntensity={isSelected ? 0.6 : 0}
            />
          </mesh>
        )
      })}

      {/* Beam name tags: always for beams with a displayed height; for the rest only on
          hover/selection — 56 tags at the wall points of unreliable beams pile up */}
      {markers.map(({ beamName, beam, x, y, worldHeight }) => {
        const isHighlighted = beamName === selectedBeam || beamName === hoveredBeam
        const displayed = Boolean(beam && hasDisplayHeight(beam, showAllExceptDisabled))
        if (!displayed && !isHighlighted) return null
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
