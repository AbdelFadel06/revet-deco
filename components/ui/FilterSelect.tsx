'use client'

import { useEffect, useId, useRef, useState } from 'react'

export interface FilterOption {
  value: string
  label: string
  count?: number
}

/**
 * Filtre en menu déroulant sur mesure (décision du 2026-12-02) : carré, fond brun,
 * texte blanc ; libellé doré + choix en cours ; le menu qui s'ouvre « respire »
 * (grandes lignes, compteur à droite, coche sur le choix actif).
 * Fermeture : clic à l'extérieur, Échap, ou choix d'une option. Navigation au clavier
 * (flèches, Entrée) sur les options.
 */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
  className = '',
  variant = 'solid',
}: {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
  className?: string
  /** solid : bouton plein brun, texte blanc en majuscules (filtre principal).
   *  outline : libellé à gauche + liste blanche à fine bordure (sous-filtre). */
  variant?: 'solid' | 'outline'
}) {
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    // Focus sur l'option active à l'ouverture.
    listRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const choose = (v: string) => {
    onChange(v)
    setOpen(false)
  }

  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className={variant === 'outline' ? 'flex items-center gap-3' : 'flex'}>
        {variant === 'outline' && (
          <span className="hidden shrink-0 text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-brown-700 sm:inline">{label}</span>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-liste`}
          aria-label={`${label} : ${current?.label}`}
          className={
            variant === 'solid'
              ? 'flex min-h-12 w-full min-w-0 items-center justify-between gap-3 bg-brown-900 px-4 sm:px-5 text-left text-sm font-semibold uppercase tracking-[0.15em] text-white transition hover:bg-brown-700'
              : 'flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 border border-gold-200 bg-white px-4 text-left text-[0.95rem] text-ink-900 transition hover:border-brown-900'
          }
        >
          <span className="truncate">{current?.label}</span>
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className={`size-4 shrink-0 transition-transform duration-200 ${variant === 'solid' ? 'text-gold-400' : 'text-brown-900'} ${open ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>

      {open && (
        <ul
          ref={listRef}
          id={`${id}-liste`}
          role="listbox"
          aria-label={label}
          onKeyDown={onListKey}
          className={`absolute top-[calc(100%+0.25rem)] z-30 ${variant === 'outline' ? 'right-0' : 'left-0'} max-h-[60vh] w-full min-w-60 overflow-y-auto bg-brown-900 py-2 shadow-[0_18px_40px_-14px_rgba(31,20,12,0.55)] sm:min-w-72`}
        >
          {options.map((o) => {
            const active = o.value === current?.value
            return (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => choose(o.value)}
                  className={`flex w-full items-center gap-3 px-5 py-4 text-left text-[0.95rem] outline-none transition focus-visible:bg-white/10 ${
                    active ? 'bg-white/10 font-semibold text-white' : 'text-cream-50/85 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.count != null && <span className="text-sm text-gold-400">{o.count}</span>}
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className={`size-4 shrink-0 text-gold-400 ${active ? '' : 'invisible'}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                  >
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
