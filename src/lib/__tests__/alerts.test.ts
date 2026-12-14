import { describe, it, expect } from 'vitest'
import { computeAlerts } from '../alerts'
import type { Beam, BuildupAnalysis, BunkerInfo, Measurement } from '../../types'

const makeBunker = (id: string, name: string, online = true): BunkerInfo => ({
  id,
  name,
  online,
  geometry_id: `geom-${id}`,
  geometry_status: 'ok',
})

const makeBeam = (beam_name: string, height: number, status = ''): Beam => ({
  beam_name,
  height,
  status,
})

const makeMeasurement = (beams: Beam[], ts = '2026-06-22T10:00:00.000Z'): Measurement => ({
  id: 1,
  ts,
  avg_level: 2.5,
  min_level: 1.0,
  max_level: 4.0,
  mass: 39.5,
  volume: 17.2,
  beams,
  surface: null,
  geometry_version: null,
  sensor_status: null,
})

const makeBuildup = (
  zones: BuildupAnalysis['zones'],
  ts = '2026-06-22T10:00:00.000Z',
): BuildupAnalysis => ({
  bunker_id: 'b1',
  ts,
  threshold_m: 0.35,
  zones,
})

const zone = (axis: string, severity: string) => ({
  axis,
  severity,
  score: 0,
  deviation_m: 0.5,
  affected_positions: [7, 8],
})

describe('computeAlerts', () => {
  it('returns no alerts for healthy bunkers with no anomalies', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: { edge_pcs: [{ node_id: 'edge-1', online: true, last_pulse: '', cpu: 1, ram: 1, disk: 1 }] },
      measurementsByBunker: { b1: makeMeasurement([makeBeam('A1', 2.5)]) },
      buildupByBunker: { b1: makeBuildup([zone('A', 'none')]) },
    })
    expect(alerts).toEqual([])
  })

  it('flags an offline edge PC as critical', () => {
    const alerts = computeAlerts({
      bunkers: [],
      health: { edge_pcs: [{ node_id: 'edge-1', online: false, last_pulse: 't', cpu: 1, ram: 1, disk: 1 }] },
      measurementsByBunker: {},
      buildupByBunker: {},
    })
    expect(alerts).toEqual([
      { id: 'edge:edge-1', severity: 'critical', category: 'edge', message: 'Edge PC «edge-1» offline', ts: 't' },
    ])
  })

  it('flags an offline bunker as critical', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1', false)],
      health: undefined,
      measurementsByBunker: {},
      buildupByBunker: {},
    })
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ id: 'bunker:b1', severity: 'critical', category: 'bunker', bunkerId: 'b1' })
  })

  it('does not raise a buildup alert for severity "none"', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: undefined,
      measurementsByBunker: {},
      buildupByBunker: { b1: makeBuildup([zone('A', 'none')]) },
    })
    expect(alerts).toEqual([])
  })

  it('treats buildup severity "low" as a warning', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: undefined,
      measurementsByBunker: {},
      buildupByBunker: { b1: makeBuildup([zone('A', 'low')]) },
    })
    expect(alerts).toEqual([
      expect.objectContaining({ id: 'buildup:b1:A', severity: 'warning', category: 'buildup' }),
    ])
  })

  it.each(['medium', 'high', 'future-unknown-flag'])(
    'escalates buildup severity "%s" to critical (fail-safe for unrecognised values)',
    (severity) => {
      const alerts = computeAlerts({
        bunkers: [makeBunker('b1', 'Бункер 1')],
        health: undefined,
        measurementsByBunker: {},
        buildupByBunker: { b1: makeBuildup([zone('A', severity)]) },
      })
      expect(alerts[0]?.severity).toBe('critical')
    },
  )

  it('raises one buildup alert per flagged axis', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: undefined,
      measurementsByBunker: {},
      buildupByBunker: { b1: makeBuildup([zone('A', 'low'), zone('B', 'high'), zone('C', 'none')]) },
    })
    expect(alerts.map((a) => a.id).sort()).toEqual(['buildup:b1:A', 'buildup:b1:B'])
  })

  it('does not raise a degradation alert at or below the threshold', () => {
    // 30% of 8 beams = 2.4 → 2 unreliable beams is at/below the 30% threshold
    const beams = [
      makeBeam('A1', 2.5, 'Disabled'),
      makeBeam('A2', 2.5, 'Disabled'),
      ...Array.from({ length: 6 }, (_, i) => makeBeam(`A${i + 3}`, 2.5)),
    ]
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: undefined,
      measurementsByBunker: { b1: makeMeasurement(beams) },
      buildupByBunker: {},
    })
    expect(alerts).toEqual([])
  })

  it('raises a degradation warning above the threshold', () => {
    // 5 of 8 beams unreliable = 62.5% > 30% threshold
    const beams = [
      ...Array.from({ length: 5 }, (_, i) => makeBeam(`A${i + 1}`, 0, 'Disabled')),
      ...Array.from({ length: 3 }, (_, i) => makeBeam(`A${i + 6}`, 2.5)),
    ]
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: undefined,
      measurementsByBunker: { b1: makeMeasurement(beams) },
      buildupByBunker: {},
    })
    expect(alerts).toEqual([
      expect.objectContaining({ id: 'degradation:b1', severity: 'warning', category: 'degradation' }),
    ])
  })

  it('sorts critical alerts before warnings', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: { edge_pcs: [{ node_id: 'edge-1', online: false, last_pulse: 't', cpu: 1, ram: 1, disk: 1 }] },
      measurementsByBunker: {},
      buildupByBunker: { b1: makeBuildup([zone('A', 'low')]) },
    })
    expect(alerts.map((a) => a.severity)).toEqual(['critical', 'warning'])
  })

  it('combines alerts across multiple bunkers', () => {
    const alerts = computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1', false), makeBunker('b2', 'Бункер 2', true)],
      health: undefined,
      measurementsByBunker: {},
      buildupByBunker: { b2: makeBuildup([zone('F', 'high')]) },
    })
    expect(alerts.map((a) => a.id).sort()).toEqual(['bunker:b1', 'buildup:b2:F'].sort())
  })
})

// edge-agent docs/plans/sensor-status-alarm.md, шаг 5а. sensor_status из /measurements/latest:
// 1–3 — коды Limaco (status из WCF GetData), 98/99 — коды edgepc; null — старый edgepc (норма).
describe('computeAlerts: статус датчика', () => {
  const faultMeasurement = (sensor_status: number | null): Measurement => ({
    ...makeMeasurement([makeBeam('A1', 1.4)]),
    avg_level: sensor_status !== null && sensor_status >= 1 ? null : 2.5,
    min_level: null,
    max_level: null,
    mass: null,
    volume: null,
    sensor_status,
  })

  const sensorAlerts = (measurement: Measurement) =>
    computeAlerts({
      bunkers: [makeBunker('b1', 'Бункер 1')],
      health: undefined,
      measurementsByBunker: { b1: measurement },
      buildupByBunker: {},
    }).filter((a) => a.category === 'sensor')

  it.each([
    [1, 'нет обмена с MBR'],
    [2, 'нет связи с радаром (RS485)'],
    [3, 'нет связи с радаром и MBR'],
    [98, 'MBR считает неверно: проверьте версию MBR (нужна 10.2.6) и перезапустите его'],
    [99, 'нет данных от радара: все величины нулевые — проверьте OPC и MBR'],
    [7, 'нет данных от радара'],
  ])('код %i — критическая тревога «%s»', (code, text) => {
    expect(sensorAlerts(faultMeasurement(code))).toEqual([
      {
        id: 'sensor:b1',
        severity: 'critical',
        category: 'sensor',
        bunkerId: 'b1',
        bunkerName: 'Бункер 1',
        message: `Бункер «Бункер 1»: ${text}`,
        ts: '2026-06-22T10:00:00.000Z',
      },
    ])
  })

  it.each([0, null])('код %s — тревоги нет', (code) => {
    expect(sensorAlerts(faultMeasurement(code))).toEqual([])
  })

  it('без поля sensor_status (старый backend) — тревоги нет', () => {
    expect(sensorAlerts(makeMeasurement([makeBeam('A1', 2.5)]))).toEqual([])
  })

  it('без лучей тревога по статусу всё равно есть', () => {
    expect(sensorAlerts({ ...faultMeasurement(2), beams: [] })).toHaveLength(1)
  })

  it('тревога статуса идёт среди критических, раньше предупреждений', () => {
    const alerts = computeAlerts({
      bunkers: [{ ...makeBunker('b1', 'Бункер 1'), geometry_status: 'catalog' }],
      health: undefined,
      measurementsByBunker: { b1: faultMeasurement(2) },
      buildupByBunker: {},
    })
    expect(alerts.map((a) => a.category)).toEqual(['sensor', 'geometry'])
  })
})
