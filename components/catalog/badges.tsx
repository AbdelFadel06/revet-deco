import type { Availability } from '@/lib/types'

/** Badge de disponibilité. « Disponible » reste discret (pas de badge). */
export function AvailabilityBadge({ availability, className = '' }: { availability: Availability | string | null; className?: string }) {
  if (availability === 'sur_commande') {
    return (
      <span className={`rounded-md inline-flex items-center bg-status-warn px-2 py-0.5 text-xs font-medium text-white ${className}`}>
        Sur commande
      </span>
    )
  }
  if (availability === 'epuise') {
    return (
      <span className={`rounded-md inline-flex items-center bg-status-out px-2 py-0.5 text-xs font-medium text-white ${className}`}>
        Épuisé
      </span>
    )
  }
  return null
}

/**
 * Caractéristiques (« 5 m × 60 cm », « Autocollant »…) : sans bordure, une coche
 * dorée devant chaque élément, en ligne aérée qui passe à la ligne si besoin.
 */
export function FeatureChips({ features, max, tone = 'light' }: { features: string[]; max?: number; tone?: 'light' | 'dark' }) {
  const list = max ? features.slice(0, max) : features
  if (list.length === 0) return null
  const text = tone === 'dark' ? 'text-cream-50/90' : 'text-brown-900'
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-1.5 text-sm ${text}`} aria-label="Caractéristiques">
      {list.map((f) => (
        <li key={f} className="flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 text-gold-400" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
          {f}
        </li>
      ))}
    </ul>
  )
}
