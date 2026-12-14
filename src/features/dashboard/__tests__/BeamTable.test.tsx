import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BeamTable } from '../BeamTable'
import { BeamTablePanel } from '../BeamTablePanel'
import { parseBeam } from '../../../lib/parseMeasurement'
import type { Beam, Measurement } from '../../../types'

function parsed(beam_name: string, height: number, status: string) {
  const raw: Beam = { beam_name, height, status }
  return parseBeam(raw)
}

const beams = [
  parsed('A1', 2.5, 'NotUsed, WeakSignal'),
  parsed('A2', 1.2, 'Disabled'),
  parsed('A3', 3.1, ''),
]

describe('BeamTable', () => {
  it('hides NotUsed heights until show-all is enabled, and never shows Disabled', () => {
    const { rerender } = render(
      <BeamTable beams={beams} selectedBeam={null} onSelectBeam={() => {}} />,
    )

    expect(screen.getByLabelText('A1: —')).toBeInTheDocument()
    expect(screen.getByLabelText('A3: 3.10 м')).toBeInTheDocument()

    rerender(
      <BeamTable beams={beams} selectedBeam={null} onSelectBeam={() => {}} showAllExceptDisabled />,
    )

    expect(screen.getByLabelText('A1: 2.50 м')).toBeInTheDocument()
    expect(screen.getByText('2.50')).toBeInTheDocument()
    expect(screen.getByLabelText('A2: нет данных')).toBeInTheDocument()
    expect(screen.queryByText('1.20')).not.toBeInTheDocument()
  })
})

describe('BeamTable: beams stopped at the wall', () => {
  const wall = [parsed('B6', 2.6, 'TooLong, NotUsed, WeakSignal'), parsed('B1', 1.85, '')]

  it('show-all marks a TooLong beam as "в стенку" instead of an ore height', () => {
    render(
      <BeamTable beams={wall} selectedBeam={null} onSelectBeam={() => {}} showAllExceptDisabled />,
    )
    expect(screen.getByLabelText('B6: в стенку')).toBeInTheDocument()
    expect(screen.queryByText('2.60')).not.toBeInTheDocument()
    expect(screen.getByText('⊣', { selector: '[title]' })).toBeInTheDocument()
    expect(screen.getByText(/= луч в стенку/)).toBeInTheDocument()
  })

  it('without show-all a TooLong beam stays a plain unreliable ✕', () => {
    render(<BeamTable beams={wall} selectedBeam={null} onSelectBeam={() => {}} />)
    expect(screen.getByLabelText('B6: —')).toBeInTheDocument()
    expect(screen.queryByText(/= луч в стенку/)).not.toBeInTheDocument()
  })
})

describe('BeamTablePanel', () => {
  it('checkbox asks to show every beam except Disabled', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const measurement: Measurement = {
      id: 1,
      ts: '2026-06-22T10:00:00.000Z',
      avg_level: 2.5,
      min_level: 1,
      max_level: 3,
      mass: 10,
      volume: 5,
      beams: beams.map(({ beam_name, height, status }) => ({ beam_name, height, status })),
      surface: null,
      geometry_version: null,
      sensor_status: null,
    }

    render(
      <BeamTablePanel
        measurement={measurement}
        isLoading={false}
        selectedBeam={null}
        onSelectBeam={() => {}}
        showAllExceptDisabled={false}
        onShowAllExceptDisabledChange={onChange}
      />,
    )

    await user.click(screen.getByRole('checkbox', { name: 'Показать недостоверные лучи' }))
    expect(onChange).toHaveBeenCalledWith(true)
  })
})
