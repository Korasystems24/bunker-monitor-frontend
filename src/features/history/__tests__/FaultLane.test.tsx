import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SensorFaultInterval } from '../../../types'
import { ChartLegend } from '../chartParts'
import { FaultCard } from '../FaultCard'
import { FaultLane } from '../FaultLane'

const MIN = 60 * 1000
const T0 = new Date(2026, 11, 9, 6, 0).getTime() // локальное 09.12 06:00
const iso = (ms: number) => new Date(ms).toISOString()

// 1 px на минуту, область графика — от 100 до 400 px по X, низ — на 160 px.
const scale = (ms: number) => 100 + (ms - T0) / MIN
const chart = {
  xAxisMap: { 0: { scale } },
  offset: { left: 100, top: 10, width: 300, height: 150 },
  width: 460,
}

const link: SensorFaultInterval = {
  start: iso(T0 + 41 * MIN),
  end: iso(T0 + 100 * MIN),
  sensor_status: 2,
  samples: 700,
}
const zeros: SensorFaultInterval = {
  start: iso(T0 + 130 * MIN),
  end: iso(T0 + 134 * MIN),
  sensor_status: 99,
  samples: 50,
}

function renderLane(faults: SensorFaultInterval[], onActivate = vi.fn()) {
  const utils = render(
    <svg>
      <FaultLane {...chart} faults={faults} activeFault={null} onActivate={onActivate} />
    </svg>,
  )
  return { ...utils, onActivate }
}

describe('FaultLane', () => {
  it('draws nothing without faults', () => {
    const { container } = renderLane([])
    expect(container.querySelector('svg')).toBeEmptyDOMElement()
  })

  it('draws one segment per fault under the plot, coloured by kind', () => {
    renderLane([link, zeros])
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    const marks = document.querySelectorAll('[data-fault-mark]')
    expect(marks[0].getAttribute('data-kind')).toBe('link')
    expect(marks[1].getAttribute('data-kind')).toBe('zeros')
    // Полоса — ниже области графика (top + height = 160).
    expect(Number(marks[0].getAttribute('y'))).toBeGreaterThan(160)
  })

  it('each segment is named for assistive tech: kind, period and duration', () => {
    renderLane([link])
    expect(
      screen.getByRole('listitem', {
        name: 'Нет связи с радаром (RS485): 09.12 06:41–07:40, 59 мин',
      }),
    ).toBeInTheDocument()
  })

  it('pointer targets of close segments do not overlap, each covers its own mark', () => {
    // Два сбоя разных типов в 2 мин друг от друга (2 px): узкие отметки с минимальной шириной.
    const shortLink = { ...link, start: iso(T0 + 41 * MIN), end: iso(T0 + 43 * MIN) }
    const nextZeros = { ...zeros, start: iso(T0 + 45 * MIN), end: iso(T0 + 46 * MIN) }
    renderLane([shortLink, nextZeros])
    const span = (el: Element) => {
      const x = Number(el.getAttribute('x'))
      return [x, x + Number(el.getAttribute('width'))]
    }
    const marks = [...document.querySelectorAll('[data-fault-mark]')].map(span)
    const hits = [...document.querySelectorAll('[data-fault-hit]')].map(span)
    expect(hits).toHaveLength(2)
    expect(hits[0][1]).toBeLessThanOrEqual(hits[1][0])
    marks.forEach(([from, to], i) => {
      expect(hits[i][0]).toBeLessThanOrEqual(from)
      expect(hits[i][1]).toBeGreaterThanOrEqual(to)
    })
  })

  it('hover and keyboard focus report the fault with an anchor point', () => {
    const { onActivate } = renderLane([link])
    const target = screen.getByRole('listitem')
    fireEvent.mouseEnter(target, { clientX: 150, clientY: 170 })
    expect(onActivate).toHaveBeenLastCalledWith(
      expect.objectContaining({ faults: [link], anchor: expect.objectContaining({ y: 164 }) }),
    )
    fireEvent.mouseLeave(target)
    expect(onActivate).toHaveBeenLastCalledWith(null)
    fireEvent.focus(target)
    expect(onActivate).toHaveBeenLastCalledWith(
      expect.objectContaining({ faults: [link], chartWidth: 460 }),
    )
    fireEvent.blur(target)
    expect(onActivate).toHaveBeenLastCalledWith(null)
  })
})

describe('FaultCard', () => {
  it('shows the kind, the exact period with duration, and the action when there is one', () => {
    render(
      <FaultCard
        faults={[{ ...zeros, sensor_status: 98 }]}
        anchor={{ x: 200, y: 170 }}
        chartWidth={460}
      />,
    )
    const card = screen.getByRole('tooltip')
    expect(card).toHaveTextContent('MBR считает неверно')
    expect(card).toHaveTextContent('09.12 08:10–08:14 · 4 мин')
    expect(card).toHaveTextContent('Проверьте версию MBR (нужна 10.2.6) и перезапустите его')
  })

  it('a link fault says what to do', () => {
    render(<FaultCard faults={[link]} anchor={{ x: 200, y: 170 }} chartWidth={460} />)
    const card = screen.getByRole('tooltip')
    expect(card).toHaveTextContent('Нет связи с радаром (RS485)')
    const hint = card.querySelector('[data-fault-hint]')
    expect(hint).toHaveTextContent(
      'Если связь не вернулась сама, перезагрузите ПК с OPC и MBR (перезапуск OPC не помогает)',
    )
  })

  it('link faults of different codes in one segment: kind title and the action for both', () => {
    const noMbr = {
      ...link,
      start: iso(T0 + 110 * MIN),
      end: iso(T0 + 112 * MIN),
      sensor_status: 1,
    }
    render(<FaultCard faults={[link, noMbr]} anchor={{ x: 200, y: 170 }} chartWidth={460} />)
    const card = screen.getByRole('tooltip')
    expect(card).toHaveTextContent('Нет связи')
    expect(card.querySelector('[data-fault-hint]')).toHaveTextContent(
      'Если связь не вернулась сама, перезагрузите ПК с OPC и MBR и проверьте, что запустился MBR 10.2.6',
    )
  })

  it('no action line for a fault without a known action', () => {
    render(
      <FaultCard
        faults={[{ ...link, sensor_status: 42 }]}
        anchor={{ x: 200, y: 170 }}
        chartWidth={460}
      />,
    )
    const card = screen.getByRole('tooltip')
    expect(card).toHaveTextContent('Сбой датчика (код 42)')
    expect(card.querySelectorAll('[data-fault-hint]')).toHaveLength(0)
  })

  it('a group of faults of one kind: count and total duration', () => {
    const second = { ...link, start: iso(T0 + 110 * MIN), end: iso(T0 + 120 * MIN), samples: 120 }
    render(<FaultCard faults={[link, second]} anchor={{ x: 200, y: 170 }} chartWidth={460} />)
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      '09.12 06:41–08:00 · 2 сбоя, всего 1 ч 9 мин',
    )
  })
})

describe('ChartLegend', () => {
  const lines = [{ value: 'max_level', color: '#fb923c' }]

  it('lists the fault kinds of the period after «Сбои:»', () => {
    render(
      <ChartLegend payload={lines} labelOf={() => 'Максимум'} faultKinds={['link', 'zeros']} />,
    )
    const items = screen.getAllByRole('listitem').map((li) => li.textContent)
    // The divider is aria-hidden: assistive tech reads only the entries.
    expect(items).toEqual(['Максимум', 'Сбои:', 'Нет связи', 'Нулевые данные'])
  })

  it('without faults — only the lines', () => {
    render(<ChartLegend payload={lines} labelOf={() => 'Максимум'} faultKinds={[]} />)
    expect(screen.queryByText('Сбои:')).not.toBeInTheDocument()
  })
})
