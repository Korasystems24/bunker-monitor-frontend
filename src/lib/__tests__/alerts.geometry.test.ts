import { describe, it, expect } from 'vitest'
import { computeAlerts } from '../alerts'
import type { BunkerEvent, BunkerInfo } from '../../types'

const bunker: BunkerInfo = {
  id: 'b1',
  name: 'Бункер 1',
  online: true,
  geometry_id: 'geom-b1',
  geometry_status: 'ok',
}
const NOW = Date.parse('2026-12-10T12:00:00.000Z')
const HOUR = 60 * 60 * 1000

const event = (
  id: number,
  ageMs: number,
  payload: BunkerEvent['payload'] = {
    changes: [{ field: 'sensor.srp.x', old: 1.2, new: 0 }],
    beams_changed: 0,
  },
): BunkerEvent => ({
  id,
  ts: new Date(NOW - ageMs).toISOString(),
  type: 'geometry_changed',
  payload,
})

const alertsFor = (events: BunkerEvent[]) =>
  computeAlerts({
    bunkers: [bunker],
    health: undefined,
    measurementsByBunker: {},
    buildupByBunker: {},
    eventsByBunker: { b1: events },
    now: NOW,
  })

describe('computeAlerts — geometry changed', () => {
  it('23 h old event → warning with id per event', () => {
    const alerts = alertsFor([event(7, 23 * HOUR)])
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      id: 'geometry:b1:7',
      severity: 'warning',
      category: 'geometry',
      bunkerId: 'b1',
    })
    expect(alerts[0].message).toContain('Бункер «Бункер 1»: геометрия изменилась в')
  })

  it('message carries the change summary', () => {
    const alerts = alertsFor([
      event(10, HOUR, {
        changes: [{ field: 'vessel_type', old: 'Rectangular', new: 'Round' }],
        beams_changed: 50,
      }),
    ])
    expect(alerts[0].message).toMatch(
      /геометрия изменилась в \d\d:\d\d — форма сосуда: Rectangular → Round; лучи: изменено 50\. Проверьте 3D-модель$/,
    )
  })

  it('empty summary → old message', () => {
    const alerts = alertsFor([event(11, HOUR, { changes: [], beams_changed: 0 })])
    expect(alerts[0].message).toMatch(/геометрия изменилась в \d\d:\d\d — проверьте 3D-модель$/)
    expect(alerts[0].id).toBe('geometry:b1:11')
  })

  it('25 h old event → no alert', () => {
    expect(alertsFor([event(7, 25 * HOUR)])).toEqual([])
  })

  it('event slightly ahead of browser clock still alerts', () => {
    expect(alertsFor([event(8, -30_000)])).toHaveLength(1)
  })

  it('one alert per fresh event', () => {
    const alerts = alertsFor([event(9, HOUR), event(8, 2 * HOUR), event(1, 30 * HOUR)])
    expect(alerts.map((a) => a.id)).toEqual(['geometry:b1:9', 'geometry:b1:8'])
  })

  it('no events input → no geometry alerts', () => {
    expect(
      computeAlerts({
        bunkers: [bunker],
        health: undefined,
        measurementsByBunker: {},
        buildupByBunker: {},
      }),
    ).toEqual([])
  })
})

describe('computeAlerts — geometry status', () => {
  const withStatus = (geometry_status: BunkerInfo['geometry_status']) =>
    computeAlerts({
      bunkers: [{ ...bunker, geometry_status }],
      health: undefined,
      measurementsByBunker: {},
      buildupByBunker: {},
      now: NOW,
    })

  it('ok → no alert', () => {
    expect(withStatus('ok')).toEqual([])
  })

  it('catalog → warning about conditional model', () => {
    const alerts = withStatus('catalog')
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      id: 'geometry-status:b1',
      severity: 'warning',
      category: 'geometry',
    })
    expect(alerts[0].message).toContain('3D-модель условная')
  })

  it('problem → warning about unreliable model', () => {
    const alerts = withStatus('problem')
    expect(alerts.map((a) => a.id)).toEqual(['geometry-status:b1'])
    expect(alerts[0].message).toContain('3D-модель недостоверна')
  })
})
