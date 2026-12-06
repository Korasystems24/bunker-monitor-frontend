import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { BEAM_SELECT_ATTR, useBeamDeselect } from '../useBeamDeselect'

function Harness({ selected, clear }: { selected: string | null; clear: () => void }) {
  useBeamDeselect(selected, clear)
  return (
    <div>
      <button {...{ [BEAM_SELECT_ATTR]: '' }}>
        <span>луч D4</span>
      </button>
      <canvas data-testid="scene" />
      <p>пустое место</p>
    </div>
  )
}

describe('useBeamDeselect', () => {
  it('Esc clears the selection', () => {
    const clear = vi.fn()
    render(<Harness selected="D4" clear={clear} />)

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(clear).toHaveBeenCalledTimes(1)
  })

  it('click outside beams clears the selection', () => {
    const clear = vi.fn()
    render(<Harness selected="D4" clear={clear} />)

    fireEvent.mouseDown(screen.getByText('пустое место'))

    expect(clear).toHaveBeenCalledTimes(1)
  })

  it('click on a beam (or inside it) and inside the 3D scene does not clear', () => {
    const clear = vi.fn()
    render(<Harness selected="D4" clear={clear} />)

    fireEvent.mouseDown(screen.getByText('луч D4'))
    fireEvent.mouseDown(screen.getByTestId('scene'))

    expect(clear).not.toHaveBeenCalled()
  })

  it('nothing selected — no clearing, other keys ignored', () => {
    const clear = vi.fn()
    const { rerender } = render(<Harness selected={null} clear={clear} />)

    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.mouseDown(screen.getByText('пустое место'))
    rerender(<Harness selected="D4" clear={clear} />)
    fireEvent.keyDown(document, { key: 'Enter' })

    expect(clear).not.toHaveBeenCalled()
  })
})
