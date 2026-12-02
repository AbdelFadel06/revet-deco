'use client'

import { useId } from 'react'

export interface FilterOption {
  value: string
  label: string
  count?: number
}

/**
 * Filtre en liste déroulante (select natif : le sélecteur du téléphone s'ouvre sur
 * mobile, accessible au clavier). Libellé discret au-dessus, sans bordure lourde.
 */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
  className = '',
}: {
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-[0.7rem] font-medium uppercase tracking-[0.18em] text-brown-700">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full cursor-pointer appearance-none truncate rounded-xl bg-cream-50 py-2 pl-4 pr-10 text-sm font-medium text-brown-900 outline-none ring-1 ring-transparent transition hover:ring-gold-200 focus-visible:ring-2 focus-visible:ring-brown-900"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.count != null ? `${o.label} (${o.count})` : o.label}
            </option>
          ))}
        </select>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-brown-700"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </div>
  )
}
