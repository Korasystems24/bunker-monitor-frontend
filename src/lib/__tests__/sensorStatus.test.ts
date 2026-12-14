import { describe, it, expect } from 'vitest'
import { isSensorFault } from '../sensorStatus'

// edge-agent docs/plans/sensor-status-alarm.md: sensor_status 0 — норма, null/нет поля — старый
// edgepc (норма); 1–3 — коды Limaco, 98/99 — коды edgepc; любой код >= 1 — данные недостоверны.
describe('isSensorFault', () => {
  it.each([1, 2, 3, 98, 99, 7])('код %i — сбой', (code) => {
    expect(isSensorFault({ sensor_status: code })).toBe(true)
  })

  it.each([0, null, undefined])('код %s — норма', (code) => {
    expect(isSensorFault({ sensor_status: code })).toBe(false)
  })

  it('нет измерения — не сбой', () => {
    expect(isSensorFault(undefined)).toBe(false)
  })
})
