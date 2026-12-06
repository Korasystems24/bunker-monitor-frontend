import { useEffect } from 'react'

/** Атрибут элементов, клик по которым выбирает луч (ячейка таблицы, точка схемы). */
export const BEAM_SELECT_ATTR = 'data-beam-select'

/**
 * Снять выбор луча: Esc или клик по странице вне лучей. Клики по самим лучам
 * (элементы с `data-beam-select`) переключают выбор сами; клики внутри 3D-сцены
 * (`canvas`) разбирает она сама — по лучу или мимо (`onPointerMissed`).
 */
export function useBeamDeselect(selectedBeam: string | null, clear: () => void): void {
  useEffect(() => {
    if (selectedBeam === null) return

    function onMouseDown(event: MouseEvent) {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest(`[${BEAM_SELECT_ATTR}]`) || target.closest('canvas')) return
      clear()
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') clear()
    }

    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [selectedBeam, clear])
}
