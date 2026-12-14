import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RadialGridPanel } from '../RadialGridPanel'

const FALLBACK = 'резервная раскладка (нет /geometry)'

function renderPanel(geometryPending: boolean) {
  render(
    <RadialGridPanel
      measurement={undefined}
      geometry={undefined}
      geometryPending={geometryPending}
      isLoading={true}
      selectedBeam={null}
      onSelectBeam={() => {}}
    />,
  )
}

// Пометка «резервная раскладка» — только когда /geometry ответил без геометрии (ошибка),
// а не пока запрос ещё идёт: иначе при каждом открытии дашборда мигает оранжевая надпись.
describe('RadialGridPanel: пометка резервной раскладки', () => {
  it('пока /geometry загружается — пометки нет', () => {
    renderPanel(true)
    expect(screen.queryByText(FALLBACK)).not.toBeInTheDocument()
  })

  it('геометрии нет и загрузка закончилась — пометка есть', () => {
    renderPanel(false)
    expect(screen.getByText(FALLBACK)).toBeInTheDocument()
  })
})
