import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { EventsPanel } from '../EventsPanel'
import type { BunkerEvent } from '../../../types'

const geometryEvent: BunkerEvent = {
  id: 1,
  ts: '2026-12-09T14:11:39.000Z',
  type: 'geometry_changed',
  payload: {
    changes: [
      { field: 'sensor.srp.x', old: 1.2, new: 0 },
      { field: 'dimensions.middle_x', old: 2.4, new: 2.6 },
    ],
    beams_changed: 2,
  },
}

describe('EventsPanel', () => {
  it('empty journal', () => {
    render(<EventsPanel events={[]} isLoading={false} />)
    expect(screen.getByText('Событий нет')).toBeInTheDocument()
  })

  it('geometry change with field lines and beams', () => {
    render(<EventsPanel events={[geometryEvent]} isLoading={false} />)
    expect(screen.getByText('Геометрия бункера изменилась')).toBeInTheDocument()
    expect(screen.getByText('положение датчика, X: 1.20 м → 0.00 м')).toBeInTheDocument()
    expect(screen.getByText('средняя часть, X: 2.40 м → 2.60 м')).toBeInTheDocument()
    expect(screen.getByText('лучи: изменено 2')).toBeInTheDocument()
  })

  it('unsupported geometry event shows the reason', () => {
    const event = {
      id: 2,
      ts: '2026-12-09T15:06:10.000Z',
      type: 'geometry_unsupported',
      payload: { reason: 'тип сосуда Round пока не поддерживается', had_geometry: true },
    } as BunkerEvent
    render(<EventsPanel events={[event]} isLoading={false} />)
    expect(
      screen.getByText('Геометрию бункера не удалось принять — 3D-модель недостоверна'),
    ).toBeInTheDocument()
    expect(screen.getByText('причина: тип сосуда Round пока не поддерживается')).toBeInTheDocument()
  })

  it('unknown event type or payload never breaks the panel', () => {
    const events = [
      { id: 3, ts: '2026-12-09T15:00:00.000Z', type: 'something_new', payload: { x: 1 } },
      { id: 4, ts: '2026-12-09T15:00:00.000Z', type: 'geometry_changed', payload: {} },
    ] as unknown as BunkerEvent[]
    render(<EventsPanel events={events} isLoading={false} />)
    expect(screen.getByText('Событие: something_new')).toBeInTheDocument()
    expect(screen.getByText('Геометрия бункера изменилась')).toBeInTheDocument()
  })
})
