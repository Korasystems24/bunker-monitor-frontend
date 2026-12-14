import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LevelTooltip } from '../LevelChart'
import { MassVolumeTooltip } from '../MassVolumeChart'

// Ось X — время в мс (числовая шкала времени), подпись приходит числом.
const TS = Date.parse('2026-12-09T08:00:00Z')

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

describe('LevelTooltip', () => {
  it('shows the fault reason for a faulty hour without values', () => {
    const point = { max_level: null, avg_level: null, min_level: null, sensor_status: 98 }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} />)
    expect(screen.getByText(/Сбой датчика: MBR считает неверно/)).toBeInTheDocument()
    expect(screen.queryByText(/Среднее/)).not.toBeInTheDocument()
  })

  it('shows remaining values and the reason for a partly faulty hour', () => {
    const point = { max_level: 2.7, avg_level: 2.1, min_level: 1.3, sensor_status: 2 }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} />)
    expect(screen.getByText('Сбой датчика: нет связи с радаром (RS485)')).toBeInTheDocument()
    expect(screen.getByText(/2\.10/)).toBeInTheDocument()
  })

  it('normal hour — values only, no fault text', () => {
    const point = { max_level: 2.7, avg_level: 2.1, min_level: 1.3, sensor_status: null }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} />)
    expect(screen.queryByText(/Сбой датчика/)).not.toBeInTheDocument()
    expect(screen.getByText(/2\.70/)).toBeInTheDocument()
  })

  it('formats the numeric time label as local date and time', () => {
    const point = { max_level: 2.7, avg_level: 2.1, min_level: 1.3, sensor_status: null }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} />)
    expect(screen.getByText(/09\.12/)).toBeInTheDocument()
  })
})

describe('band under the cursor', () => {
  // Курсор над полосой, а ближайшая часовая точка — нормальная (край полосы): причина из полосы.
  it('LevelTooltip shows the reason of the hovered band even for a normal point', () => {
    const point = { max_level: 2.6, avg_level: 2.0, min_level: 1.4, sensor_status: null }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} bandStatus={98} />)
    expect(screen.getByText(/Сбой датчика: MBR считает неверно/)).toBeInTheDocument()
    expect(screen.getByText(/2\.60/)).toBeInTheDocument()
  })

  it('the hovered band wins over the point code', () => {
    const point = { max_level: 2.6, avg_level: 2.0, min_level: 1.4, sensor_status: 99 }
    render(<LevelTooltip active payload={levelPayload(point)} label={TS} bandStatus={2} />)
    expect(screen.getByText('Сбой датчика: нет связи с радаром (RS485)')).toBeInTheDocument()
    expect(screen.queryByText(/нет данных от радара/)).not.toBeInTheDocument()
  })

  it('MassVolumeTooltip shows the reason of the hovered band', () => {
    const point = { mass: 9.3, volume: 10.4, sensor_status: null }
    render(<MassVolumeTooltip active payload={massPayload(point)} label={TS} bandStatus={2} />)
    expect(screen.getByText('Сбой датчика: нет связи с радаром (RS485)')).toBeInTheDocument()
  })

  it('no band and a normal point — no reason', () => {
    const point = { mass: 9.3, volume: 10.4, sensor_status: null }
    render(<MassVolumeTooltip active payload={massPayload(point)} label={TS} bandStatus={null} />)
    expect(screen.queryByText(/Сбой датчика/)).not.toBeInTheDocument()
  })
})

describe('MassVolumeTooltip', () => {
  it('shows the fault reason for a faulty hour without values', () => {
    const point = { mass: null, volume: null, sensor_status: 99 }
    render(<MassVolumeTooltip active payload={massPayload(point)} label={TS} />)
    expect(screen.getByText(/Сбой датчика: нет данных от радара/)).toBeInTheDocument()
    expect(screen.queryByText(/Масса:/)).not.toBeInTheDocument()
  })

  it('normal hour — values only, no fault text', () => {
    const point = { mass: 9.3, volume: 10.4, sensor_status: null }
    render(<MassVolumeTooltip active payload={massPayload(point)} label={TS} />)
    expect(screen.queryByText(/Сбой датчика/)).not.toBeInTheDocument()
    expect(screen.getByText(/9\.300/)).toBeInTheDocument()
  })
})
