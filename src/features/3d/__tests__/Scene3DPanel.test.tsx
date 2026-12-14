import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { Beam, Measurement } from '../../../types'

// WebGL в jsdom нет: Canvas — заглушка, сцену не рисуем. Здесь проверяется только DOM панели;
// скрытие точек лучей в самой сцене — в браузере (edge-agent docs/plans/sensor-status-alarm.md).
vi.mock('@react-three/fiber', () => ({
  Canvas: () => <div data-testid="canvas" />,
}))
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null }))

const { Scene3DPanel } = await import('../Scene3DPanel')

const beam = (beam_name: string, height: number, status = ''): Beam => ({
  beam_name,
  height,
  status,
})

const measurement = (sensor_status: number | null): Measurement => ({
  id: 1,
  ts: '2026-12-14T18:55:00.000Z',
  avg_level: sensor_status ? null : 2.1,
  min_level: null,
  max_level: null,
  mass: null,
  volume: null,
  beams: [beam('A1', 1.4), beam('A2', 2.1)],
  surface: null,
  geometry_version: null,
  sensor_status,
})

function renderPanel(sensor_status: number | null) {
  render(
    <Scene3DPanel
      measurement={measurement(sensor_status)}
      geometry={undefined}
      isLoading={false}
      selectedBeam={null}
      onSelectBeam={() => {}}
    />,
  )
}

const FAULT_TEXT = /данные датчика недостоверны/i

describe('Scene3DPanel: сбой датчика', () => {
  it.each([2, 98])('код %i — подпись о недостоверных данных вместо шкалы высот', (code) => {
    renderPanel(code)

    expect(screen.getByText(FAULT_TEXT)).toBeInTheDocument()
    expect(screen.queryByText('низко → высоко')).not.toBeInTheDocument()
    expect(screen.getByTestId('canvas')).toBeInTheDocument() // бункер и датчик остаются
  })

  it.each([0, null])('код %s — подписи нет, шкала высот на месте', (code) => {
    renderPanel(code)

    expect(screen.queryByText(FAULT_TEXT)).not.toBeInTheDocument()
    expect(screen.getByText('низко → высоко')).toBeInTheDocument()
  })
})

describe('Scene3DPanel: пометка резервной раскладки', () => {
  const FALLBACK = 'резервная раскладка (нет /geometry)'

  it.each([
    [true, false],
    [false, true],
  ])('geometryPending=%s — пометка показана: %s', (geometryPending, shown) => {
    render(
      <Scene3DPanel
        measurement={measurement(0)}
        geometry={undefined}
        geometryPending={geometryPending}
        isLoading={false}
        selectedBeam={null}
        onSelectBeam={() => {}}
      />,
    )
    expect(screen.queryByText(FALLBACK) !== null).toBe(shown)
  })
})
