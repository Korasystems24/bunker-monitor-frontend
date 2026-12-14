import { useId } from 'react'

interface ShowAllBeamsToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
}

const TOGGLE_HINT =
  'Показывает высоты лучей, которые MBR не взял в расчёт (слабый сигнал и др.). ' +
  'Лучи «в стенку» (⊣, жёлтые) — луч дошёл до стенки: их высота — точка упора, а не руда. ' +
  'Отключённые (Disabled) — серый значок ⊘ без высоты. На поверхность, уровень и объём не влияет.'

export function ShowAllBeamsToggle({ checked, onChange }: ShowAllBeamsToggleProps) {
  const id = useId()
  return (
    <div className="flex items-center gap-2 text-xs font-normal normal-case tracking-normal text-slate-300">
      <label htmlFor={id} className="flex cursor-pointer items-center gap-2">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="h-3.5 w-3.5 accent-sky-500"
        />
        Показать недостоверные лучи
      </label>
      <span className="group relative flex items-center">
        <button
          type="button"
          aria-label="Что это?"
          className="flex cursor-help items-center text-slate-500 hover:text-slate-300 focus:text-slate-300"
        >
          ⓘ
        </button>
        {/* Right-aligned to the icon so the hint is not clipped at the panel's right/bottom edge */}
        <span
          role="tooltip"
          className="pointer-events-none invisible absolute right-0 top-full z-50 mt-2 w-72 rounded-lg border border-surface-3 bg-surface-1 p-3 text-xs font-normal normal-case tracking-normal text-slate-300 opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
        >
          {TOGGLE_HINT}
        </span>
      </span>
    </div>
  )
}
