import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { VesselPanel } from '../VesselPanel'
import type { Beam, Measurement } from '../../../types'

const makeBeam = (beam_name: string, height: number | null, status = ''): Beam => ({
  beam_name,
  height,
  status,
})

const makeMeasurement = (beams: Beam[]): Measurement => ({
  id: 1,
  ts: '2026-06-22T10:00:00.000Z',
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

describe('VesselPanel', () => {
  it('shows skeletons instead of values while loading with no measurement yet', () => {
    render(
      <VesselPanel measurement={undefined} bunkerName="Бункер 1" online={true} isLoading={true} />,
    )
    expect(screen.queryByText('Средний уровень')).not.toBeInTheDocument()
  })

  it('renders the bunker name and Online badge when online', () => {
    const measurement = makeMeasurement([makeBeam('A1', 2.5)])
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={true} isLoading={false} />,
    )
    expect(screen.getByText('Бункер 1')).toBeInTheDocument()
    expect(screen.getByText('Online')).toBeInTheDocument()
  })

  it('renders Offline badge when not online', () => {
    const measurement = makeMeasurement([makeBeam('A1', 2.5)])
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={false} isLoading={false} />,
    )
    expect(screen.getByText('Offline')).toBeInTheDocument()
  })

  // Пока список бункеров не загружен, связь неизвестна: не показывать красное «Offline»
  // (первые 1–2 с после открытия дашборда выглядели как авария).
  it('renders no Online/Offline badge while the online state is unknown', () => {
    const measurement = makeMeasurement([makeBeam('A1', 2.5)])
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={undefined} isLoading={false} />,
    )
    expect(screen.queryByText('Offline')).not.toBeInTheDocument()
    expect(screen.queryByText('Online')).not.toBeInTheDocument()
  })

  it('derives min/max level from reliable beams and ignores height 0', () => {
    const measurement = makeMeasurement([
      makeBeam('A1', 5.0, 'Disabled'), // unreliable, excluded
      makeBeam('A2', 0, ''), // no echo, not an empty bunker
      makeBeam('A3', 1.5, ''),
      makeBeam('A4', 3.0, ''),
    ])
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={true} isLoading={false} />,
    )
    expect(screen.getByText('1.50 м')).toBeInTheDocument()
    expect(screen.getByText('3.00 м')).toBeInTheDocument()
  })

  it('shows — for min/max level when heights are null or unreliable', () => {
    const measurement = makeMeasurement([
      makeBeam('A1', null, ''),
      makeBeam('A2', 5.0, 'Disabled'),
    ])
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={true} isLoading={false} />,
    )
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)
  })

  // edge-agent docs/plans/sensor-status-alarm.md: при sensor_status >= 1 лучи недостоверны
  // (при 98 — подмена MBR 1.40 м), мин./макс. по ним не показываем.
  it.each([1, 2, 98, 99])('shows — for min/max level on sensor fault %i', (code) => {
    const measurement = {
      ...makeMeasurement([makeBeam('A1', 1.4), makeBeam('A2', 2.2)]),
      avg_level: null,
      mass: null,
      volume: null,
      sensor_status: code,
    }
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={true} isLoading={false} />,
    )
    expect(screen.queryByText('1.40 м')).not.toBeInTheDocument()
    expect(screen.queryByText('2.20 м')).not.toBeInTheDocument()
    expect(screen.getAllByText('—')).toHaveLength(5)
  })

  it.each([0, null])('derives min/max from beams when sensor_status is %s', (code) => {
    const measurement = {
      ...makeMeasurement([makeBeam('A1', 1.4), makeBeam('A2', 2.2)]),
      sensor_status: code,
    }
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={true} isLoading={false} />,
    )
    expect(screen.getByText('1.40 м')).toBeInTheDocument()
    expect(screen.getByText('2.20 м')).toBeInTheDocument()
  })

  it('formats average level, volume, and mass with their units', () => {
    // Two distinct beam heights so avg/min/max render as separate text nodes
    const measurement = makeMeasurement([makeBeam('A1', 1.5), makeBeam('A2', 3.5)])
    render(
      <VesselPanel measurement={measurement} bunkerName="Бункер 1" online={true} isLoading={false} />,
    )
    expect(screen.getByText('2.50 м')).toBeInTheDocument() // avg_level from measurement fixture
    expect(screen.getByText('17.20 м³')).toBeInTheDocument()
    expect(screen.getByText('39.500 т')).toBeInTheDocument()
  })
})
