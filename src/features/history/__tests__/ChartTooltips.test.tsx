import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SensorFaultInterval } from '../../../types'
import { LevelTooltip } from '../LevelChart'
import { MassVolumeTooltip } from '../MassVolumeChart'

// Ось X — время в мс (числовая шкала времени), подпись приходит числом.
const TS = Date.parse('2026-12-09T08:00:00Z')
const HOUR = 3600 * 1000

function levelPayload(point: Record<string, number | null>) {
  return (['max_level', 'avg_level', 'min_level'] as const).map((name) => ({
    name,
    value: point[name] ?? null,
    color: '#fff',
    payload: point,
  }))
}

function massPayload(point: Record<string, number | null>) {
  return (['mass', 'volume'] as const).map((name) => ({
    name,
    value: point[name] ?? null,
    color: '#fff',
    payload: point,
  }))
}

const mbr: SensorFaultInterval = {
  start: new Date(TS - 2 * HOUR).toISOString(),
  end: new Date(TS + 3 * HOUR).toISOString(),
  sensor_status: 98,
  samples: 3600,
}
const later: SensorFaultInterval = {
  start: new Date(TS + 5 * HOUR).toISOString(),
  end: new Date(TS + 6 * HOUR).toISOString(),
  sensor_status: 99,
  samples: 720,
}

describe('LevelTooltip', () => {
  it('an hour with data — values only, even if a short fault happened in that hour', () => {
    const point = { max_level: 2.7, avg_level: 2.1, min_level: 1.3 }
    render(
      <LevelTooltip active payload={levelPayload(point)} label={TS} faults={[mbr]} step={HOUR} />,
    )
    expect(screen.getByText(/2\.70/)).toBeInTheDocument()
    expect(screen.queryByText(/Нет данных/)).not.toBeInTheDocument()
    expect(screen.queryByText(/MBR считает неверно/)).not.toBeInTheDocument()
    expect(screen.getByText(/09\.12/)).toBeInTheDocument()
  })

  it('an hour without data — says so and names the fault that covered it', () => {
    const point = { max_level: null, avg_level: null, min_level: null }
    render(
      <LevelTooltip
        active
        payload={levelPayload(point)}
        label={TS}
        faults={[mbr, later]}
        step={HOUR}
      />,
    )
    expect(screen.getByText('Нет данных')).toBeInTheDocument()
    expect(screen.getByText('MBR считает неверно')).toBeInTheDocument()
    expect(screen.queryByText('Нулевые данные от радара')).not.toBeInTheDocument()
    expect(screen.queryByText(/Максимум/)).not.toBeInTheDocument()
  })

  it('an hour without data and without a fault — just «Нет данных»', () => {
    const point = { max_level: null, avg_level: null, min_level: null }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} faults={[]} step={HOUR} />)
    expect(screen.getByText('Нет данных')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})

describe('MassVolumeTooltip', () => {
  it('an hour with data — values only', () => {
    const point = { mass: 9.3, volume: 10.4 }
    render(
      <MassVolumeTooltip
        active
        payload={massPayload(point)}
        label={TS}
        faults={[mbr]}
        step={HOUR}
      />,
    )
    expect(screen.getByText(/9\.300/)).toBeInTheDocument()
    expect(screen.queryByText(/MBR считает неверно/)).not.toBeInTheDocument()
  })

  it('an hour without data — «Нет данных» and the fault', () => {
    const point = { mass: null, volume: null }
    render(
      <MassVolumeTooltip
        active
        payload={massPayload(point)}
        label={TS}
        faults={[mbr]}
        step={HOUR}
      />,
    )
    expect(screen.getByText('Нет данных')).toBeInTheDocument()
    expect(screen.getByText('MBR считает неверно')).toBeInTheDocument()
    expect(screen.queryByText(/Масса:/)).not.toBeInTheDocument()
  })
})
