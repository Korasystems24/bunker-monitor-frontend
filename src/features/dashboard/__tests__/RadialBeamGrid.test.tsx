import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RadialBeamGrid } from '../RadialBeamGrid'
import { parseBeam } from '../../../lib/parseMeasurement'
import type { Beam } from '../../../types'

const beam = (beam_name: string, height: number | null, status = ''): Beam => ({
  beam_name,
  height,
  status,
})

// Disabled-луч с высотой 1.40: так MBR 10.2.5 подменял высоты (edge-agent,
// notes/sensor-glitches-2026-12-01.md §Ж). На проде у Disabled высота 0.
const BEAMS = [
  beam('A1', 2.1),
  beam('A2', 1.8, 'NotUsed, WeakSignal'),
  beam('A7', 1.4, 'Unknown, NotUsed, Disabled, DistanceNotUpdating'),
  beam('A8', 0, 'Unknown, NotUsed, Disabled, DistanceNotUpdating'),
].map(parseBeam)

function renderGrid(showAllExceptDisabled: boolean, selectedBeam: string | null = null) {
  return render(
    <RadialBeamGrid
      beams={BEAMS}
      geometry={undefined}
      selectedBeam={selectedBeam}
      onSelectBeam={() => {}}
      showAllExceptDisabled={showAllExceptDisabled}
    />,
  )
}

describe('RadialBeamGrid: отключённые (Disabled) лучи', () => {
  it('с галкой «Показать недостоверные лучи» отключённый луч остаётся на схеме с меткой без высоты', () => {
    renderGrid(true)

    expect(screen.getByLabelText('A7: отключён')).toBeInTheDocument()
    expect(screen.getByLabelText('A8: отключён')).toBeInTheDocument()
    expect(screen.queryByLabelText('A7: 1.40 м')).not.toBeInTheDocument()
    // Остальные лучи — как раньше.
    expect(screen.getByLabelText('A1: 2.10 м')).toBeInTheDocument()
    expect(screen.getByLabelText('A2: 1.80 м')).toBeInTheDocument()
  })

  it('высота отключённого луча не входит в цветовую шкалу', () => {
    renderGrid(true)

    // Шкала — по A1 и A2 (1.80…2.10); ложные 1.40 и 0 отключённых в неё не попадают.
    expect(screen.getByText('1.80м')).toBeInTheDocument()
    expect(screen.getByText('2.10м')).toBeInTheDocument()
    expect(screen.queryByText('1.40м')).not.toBeInTheDocument()
  })

  it('без галки отключённый луч — как любой недостоверный: «нет данных»', () => {
    renderGrid(false)

    expect(screen.getByLabelText('A7: нет данных')).toBeInTheDocument()
    expect(screen.queryByLabelText('A7: отключён')).not.toBeInTheDocument()
  })
})

// Выбранная точка — белая обводка 2 px; у отключённого луча (⊘) раньше выбор был почти не виден.
const SELECTED_STROKE = '#f8fafc'

describe('RadialBeamGrid: выделение выбранного луча', () => {
  it('выбранный отключённый луч обведён', () => {
    renderGrid(true, 'A7')
    const dot = screen.getByLabelText('A7: отключён')
    expect(dot).toHaveAttribute('data-selected', 'true')
    expect(dot).toHaveAttribute('stroke', SELECTED_STROKE)
    expect(dot).toHaveAttribute('stroke-width', '2')
  })

  it('невыбранный отключённый луч без обводки', () => {
    renderGrid(true, 'A1')
    const dot = screen.getByLabelText('A7: отключён')
    expect(dot).not.toHaveAttribute('data-selected')
    expect(dot.getAttribute('stroke') ?? 'none').toBe('none')
  })

  it('выбранный обычный луч обведён так же', () => {
    renderGrid(true, 'A1')
    const dot = screen.getByLabelText('A1: 2.10 м')
    expect(dot).toHaveAttribute('data-selected', 'true')
    expect(dot).toHaveAttribute('stroke', SELECTED_STROKE)
    expect(dot).toHaveAttribute('stroke-width', '2')
  })
})

