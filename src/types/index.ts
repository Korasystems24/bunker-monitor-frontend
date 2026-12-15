import type {
  BunkerEventOut,
  GeometryChangedOut,
  GeometryFieldChangeOut,
  GeometryUnsupportedOut,
} from './generated'

export type { BunkerEventOut, GeometryChangedOut, GeometryFieldChangeOut } from './generated'

// Known beam status flags — list is open-ended, unknown flags are allowed
export type KnownBeamStatusFlag =
  | 'Unknown'
  | 'NotUsed'
  | 'Disabled'
  | 'DistanceNotUpdating'
  | 'WeakSignal'
  | 'TooShort'
  | 'TooLong'
  | 'OutOfReposeAngle'

export type BeamStatusFlag = KnownBeamStatusFlag | string

export interface Beam {
  beam_name: string
  height: number | null
  // Raw status string from API: "TooShort, NotUsed, WeakSignal"
  status: string
}

// Ore surface grid from the backend (`surface` in /measurements/latest).
// z[j][i] is the height at node (x[i], y[j]); min/max are over all z values.
// The frontend only renders this grid — it never interpolates beam readings itself.
export interface OreSurfaceGrid {
  grid: 'rect'
  nx: number
  ny: number
  x: number[]
  y: number[]
  z: number[][]
  min: number
  max: number
}

// Polar ore surface grid for a round vessel. Node (ring j, angle i) sits at
// angle_deg[i] at radius_m[j] from the vessel axis; z[j][i] is its height.
// min/max are over all z values. The frontend only renders this grid.
export interface PolarSurfaceGrid {
  grid: 'polar'
  n_angle: number
  n_ring: number
  angle_deg: number[]
  radius_m: number[]
  z: number[][]
  min: number
  max: number
}

export interface Measurement {
  id: number
  ts: string // ISO-8601 UTC
  avg_level: number | null
  min_level: number | null
  max_level: number | null
  mass: number | null
  volume: number | null
  beams: Beam[]
  // null when the backend has no surface (no reliable beams or no sensor geometry).
  surface: OreSurfaceGrid | PolarSurfaceGrid | null
  // Version of the vessel geometry this measurement was computed with; null when the
  // backend has no sensor geometry and uses catalog data.
  geometry_version: string | null
  // Sensor status: 0 ok, 1–3 Limaco faults, 98/99 edgepc codes; null — old edgepc,
  // status unknown, treated as ok.
  sensor_status: number | null
}

// Paginated /measurements items intentionally omit beams in the real backend.
export interface MeasurementSummary {
  id: number
  ts: string // ISO-8601 UTC
  avg_level: number | null
  min_level: number | null
  max_level: number | null
  mass: number | null
  volume: number | null
  // Sensor status: 0 ok, 1–3 Limaco faults, 98/99 edgepc codes; null — old edgepc,
  // status unknown, treated as ok.
  sensor_status: number | null
}

export interface MeasurementsPage {
  total: number
  limit: number
  offset: number
  items: MeasurementSummary[]
}

export interface BunkerInfo {
  id: string
  name: string
  online: boolean
  geometry_id: string
  // ok — geometry from the radar config; catalog — fallback shape, never received;
  // problem — the latest geometry could not be accepted.
  geometry_status: 'ok' | 'catalog' | 'problem'
}

export interface BunkerStats {
  period: 'day' | 'week' | 'month'
  min_level: number | null
  max_level: number | null
  avg_level: number | null
  series: Array<{
    ts: string
    avg_level: number | null
    min_level: number | null
    max_level: number | null
    mass: number | null
    volume: number | null
    // Fault code of the hour (>= 1 — sensor fault), null — no fault.
    sensor_status: number | null
  }>
  // Exact sensor fault intervals of the period, by start.
  faults: SensorFaultInterval[]
}

/**
 * A sensor fault: consecutive samples with one code >= 1. `start`/`end` — first and last
 * faulty sample (ISO-8601 UTC). Missing telemetry does not split an interval; a change of code
 * or a normal stretch longer than a minute does.
 */
export interface SensorFaultInterval {
  start: string
  end: string
  sensor_status: number
  samples: number
}

// Geometry from Configurator — frontend never computes this
export interface BeamGeometryPoint {
  beam_name: string
  axis: string
  position: number
  x: number
  y: number
  z: number
  // Beam direction in the bunker's own axes (only with geometry from the sensor config; absent for catalog).
  dir_x?: number
  dir_y?: number
  dir_z?: number
  min_height?: number
}

// Vessel model: a tank of three parts standing on each other from the floor
// (z = 0) — bottom (bottom → middle section), middle (constant middle section),
// top (middle → top section). `*_height_m` are the HEIGHTS OF THE PARTS, not
// section levels; see `sectionLevels` in lib/oreSurface.ts. Above the top part
// the walls are vertical up to `vessel_height_m`. All values come from /geometry.
interface VesselParts {
  bottom_height_m: number
  middle_height_m: number
  top_height_m: number
  vessel_height_m: number
  // Reference full-vessel capacity from the Configurator — informational only,
  // the frontend keeps using measurement.volume, it does not derive volume from this.
  full_volume_m3: number
}

// Rectangular footprint: X and Y widths are independent; the footprint can be
// rotated around the vertical (OZ) axis by a multiple of 90°.
export interface RectShape extends VesselParts {
  type: 'tiered_rect'
  bottom_x_m: number
  bottom_y_m: number
  middle_x_m: number
  middle_y_m: number
  top_x_m: number
  top_y_m: number
  rotation_deg: number
}

// Round footprint: circular sections; no rotation.
export interface RoundShape extends VesselParts {
  type: 'tiered_round'
  bottom_diameter_m: number
  middle_diameter_m: number
  top_diameter_m: number
}

export type BunkerShape = RectShape | RoundShape

// Sensor (levelmeter) placement + orientation from the Configurator. Resolves the
// former open question about tilt azimuth (README, old open question №8): instead of
// a single tilt magnitude with no direction, the Configurator exports the boresight's
// tilt off true vertical already decomposed into the tank's own X and Y axes —
// `tilt_x_deg` (lean in the tank's X/height plane) and `tilt_y_deg` (lean in the
// tank's Y/height plane). Together they fully describe tilt magnitude *and* direction
// (equivalent to magnitude+azimuth, just expressed in Cartesian components), so the
// frontend no longer needs to guess/approximate a missing azimuth.
export interface SensorPlacement {
  x: number
  y: number
  z: number
  tilt_x_deg: number
  tilt_y_deg: number
  // Raw sensor angles (present only with geometry from the sensor config).
  alfa?: number
  beta?: number
  gamma?: number
}

export interface BunkerGeometry {
  bunker_id: string
  shape: BunkerShape
  sensor: SensorPlacement
  beams: BeamGeometryPoint[]
  // 'mbr' — geometry from the sensor config; 'catalog' — fallback catalog geometry.
  source?: 'mbr' | 'catalog'
  // Current geometry problem; absent when there is none.
  problem?: string | null
}

export interface EdgeNode {
  node_id: string
  online: boolean
  last_pulse: string // ISO-8601 UTC
  cpu: number
  ram: number
  disk: number
}

export interface Health {
  edge_pcs: EdgeNode[]
}

// Buildup (sidewall ore accretion) detection — severity list is open-ended,
// the actual detection algorithm/threshold is owned by the backend, not the frontend.
export type KnownBuildupSeverity = 'none' | 'low' | 'medium' | 'high'
export type BuildupSeverity = KnownBuildupSeverity | string

export interface BuildupZone {
  axis: string
  severity: BuildupSeverity
  // Normalised 0..1 anomaly score — presentation only, not used for thresholding on the frontend
  score: number
  // How far outer-position heights deviate from the expected profile, in metres
  deviation_m: number
  // Beam positions (within the axis) contributing to the anomaly
  affected_positions: number[]
}

export interface BuildupAnalysis {
  bunker_id: string
  ts: string // ISO-8601 UTC
  // Deviation threshold (m) the backend currently uses — shown for transparency, not for
  // frontend decision-making. The real criterion is still being defined with the customer.
  threshold_m: number
  zones: BuildupZone[]
}

// Bunker journal events. The wire types are generated from the backend contract;
// these aliases keep the rest of the frontend on its usual manual type names.
export type BunkerEvent = BunkerEventOut
export type GeometryChanged = GeometryChangedOut
export type GeometryFieldChange = GeometryFieldChangeOut
export type GeometryUnsupported = GeometryUnsupportedOut

// Parsed beam with status flags as array
export interface ParsedBeam extends Beam {
  statusFlags: BeamStatusFlag[]
  reliable: boolean
  parsedName: { axis: string; position: number } | null
}

// Alerts — synthesised on the frontend from already-fetched data (health, bunkers,
// per-bunker measurements/buildup), not a separate API resource.
export type AlertSeverity = 'critical' | 'warning'
export type AlertCategory = 'edge' | 'bunker' | 'buildup' | 'degradation' | 'geometry' | 'sensor'

export interface Alert {
  // Stable across polls for the same ongoing condition — used to dedupe toasts
  id: string
  severity: AlertSeverity
  category: AlertCategory
  bunkerId?: string
  bunkerName?: string
  message: string
  ts: string // ISO-8601 UTC — when the underlying condition was last observed
}
