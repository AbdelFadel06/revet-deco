'use client'

import { usePathname } from 'next/navigation'
import { useCartTotals } from '@/components/cart/useCartSummary'

/**
 * Bande brune fixe en bas (mobile), affichée dès qu'il y a un article au panier.
 * Purement décorative (décision du 2026-11-30) : ni texte, ni bouton, ni lien.
 * Le panier s'ouvre par l'icône du chariot dans l'en-tête.
 */
export function MobileCartBar() {
  const pathname = usePathname()
  const { count } = useCartTotals()
  if (count === 0 || pathname === '/panier') return null

  return (
    <div
      aria-hidden
      className="fixed inset-x-0 bottom-0 z-40 h-[calc(4.25rem+env(safe-area-inset-bottom))] border-t border-gold-400 bg-brown-900 md:hidden"
    />
  )
}
