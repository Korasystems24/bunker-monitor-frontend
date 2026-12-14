import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { BunkerGeometry, Measurement } from '../../types'
import { hasDisplayHeight, parseBeam } from '../../lib/parseMeasurement'
import { computeHeightRange } from '../../lib/colorScale'
import { maxShapeHorizontalExtent } from '../../lib/geometryUtils'
import { geometryWarning } from '../../lib/geometryWarning'
import { isSensorFault } from '../../lib/sensorStatus'
import { FALLBACK_BUNKER_SHAPE, FALLBACK_SENSOR } from '../../config'
import { BunkerShape } from './BunkerShape'
import { OreSurface } from './OreSurface'
import { BeamMarkers } from './BeamMarkers'
import { SensorMarker } from './SensorMarker'
import { HeightLegend } from '../../components/HeightLegend'
import { SurfaceLegend } from '../../components/SurfaceLegend'
import { BUNKER_TO_WORLD_SCALE, surfaceColorRange } from '../../lib/oreSurface'
import { Skeleton } from '../../components/Skeleton'

interface Scene3DPanelProps {
  measurement: Measurement | undefined
  geometry: BunkerGeometry | undefined
  isLoading: boolean
  selectedBeam: string | null
  onSelectBeam: (name: string | null) => void
  showAllExceptDisabled?: boolean
  geometryPending?: boolean
}

export function Scene3DPanel({
  measurement,
  geometry,
  isLoading,
  selectedBeam,
  onSelectBeam,
  showAllExceptDisabled = false,
  geometryPending = false,
}: Scene3DPanelProps) {
  const parsedBeams = useMemo(() => (measurement?.beams ?? []).map(parseBeam), [measurement])

  // При сбое датчика лучи кадра недостоверны (при 98 MBR высоты подменяются на 1.40 м):
  // точки лучей в 3D не рисуем, иначе они окажутся за стенками бункера.
  const sensorFault = isSensorFault(measurement)

  const shape = geometry?.shape ?? FALLBACK_BUNKER_SHAPE
  const sensor = geometry?.sensor ?? FALLBACK_SENSOR
  // Ore surface is hidden when the model cannot be trusted: it would look reliable.
  const warning = geometryWarning(geometry)
  const surface = warning ? null : (measurement?.surface ?? null)
  // Шкала цвета — 5…95-й перцентили узлов, одна для поверхности, меток и легенды.
  const colorRange = useMemo(
    () => (surface ? surfaceColorRange(surface, shape) : null),
    [surface, shape],
  )

  const heightRange = useMemo(
    () =>
      computeHeightRange(
        parsedBeams
          .filter((beam) => hasDisplayHeight(beam, showAllExceptDisabled))
          .map((b) => b.height),
      ),
    [parsedBeams, showAllExceptDisabled],
  )

  const maxExtent = maxShapeHorizontalExtent(shape)
  const camDist = maxExtent * 1.4

  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-surface-3 bg-surface-1">
      <div className="flex shrink-0 items-center justify-between border-b border-surface-3 px-4 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          3D-модель бункера
        </h2>
        {!geometry && !geometryPending && (
          <span className="text-xs text-amber-600">резервная раскладка (нет /geometry)</span>
        )}
      </div>

      {warning && (
        <div className="shrink-0 border-b border-amber-800/50 bg-amber-900/30 px-4 py-2 text-amber-200">
          <p className="text-sm">{warning}</p>
          {geometry?.problem && (
            <p className="mt-0.5 text-xs text-amber-300/80">{geometry.problem}</p>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {isLoading && parsedBeams.length === 0 ? (
          <div className="h-full p-4">
            <Skeleton className="h-full w-full" />
          </div>
        ) : parsedBeams.length === 0 ? (
          <p className="flex h-full items-center justify-center text-sm text-slate-600">
            Нет данных о лучах
          </p>
        ) : (
          <Canvas
            camera={{ position: [camDist, shape.vessel_height_m * 1.1, camDist], fov: 45 }}
            onPointerMissed={() => onSelectBeam(null)}
          >
            <color attach="background" args={['#0b1220']} />
            <ambientLight intensity={0.7} />
            <directionalLight position={[5, 10, 5]} intensity={0.9} />

            {/* Компоненты ставят точку бункера (x, y, z) как [x, z, y]; перестановка двух осей —
                зеркало. Отражение по Z мира даёт [x, z, −y]: правые оси бункера
                переходят в правые оси three.js без зеркала. Подписи — DOM (Html), не отражаются. */}
            <group scale={BUNKER_TO_WORLD_SCALE}>
              <BunkerShape shape={shape} />
              {!warning && (
                <OreSurface
                  surface={surface}
                  shape={shape}
                  avgLevel={measurement?.avg_level ?? null}
                />
              )}
              {!sensorFault && (
                <BeamMarkers
                  beams={parsedBeams}
                  geometry={geometry}
                  colorRange={colorRange}
                  selectedBeam={selectedBeam}
                  onSelectBeam={onSelectBeam}
                  showAllExceptDisabled={showAllExceptDisabled}
                />
              )}
            </group>
            {/* Датчик — вне группы: его линии в отражённой группе не рисуются. */}
            <SensorMarker sensor={sensor} boresightLength={shape.vessel_height_m * 0.35} />

            <gridHelper args={[maxExtent * 2, 10, '#1e293b', '#1e293b']} />
            <OrbitControls
              makeDefault
              target={[0, shape.vessel_height_m / 2, 0]}
              minDistance={1.5}
              maxDistance={camDist * 4}
            />
          </Canvas>
        )}
      </div>

      <div className="shrink-0 border-t border-surface-3 px-4 py-2">
        {sensorFault ? (
          <p className="text-xs text-amber-300">
            Данные датчика недостоверны — точки лучей и поверхность не показаны
          </p>
        ) : colorRange ? (
          <SurfaceLegend min={colorRange.min} max={colorRange.max} />
        ) : (
          <HeightLegend min={heightRange.min} max={heightRange.max} />
        )}
      </div>
    </div>
  )
}
