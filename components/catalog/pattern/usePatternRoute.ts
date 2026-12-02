'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect } from 'react'
import { normalizeCode } from '@/lib/format'

export { patternHref } from '@/lib/routes'

/**
 * Ouverture d'un motif depuis une grille (décision du 2026-12-02) : on va sur
 * la VRAIE page du motif (/categorie/produit/CODE), plus de fenêtre par-dessus.
 * Navigation côté client (instantanée) ; le retour arrière ramène à la grille
 * avec ses filtres. Les anciens liens en #CODE redirigent vers la page du motif.
 *
 * `selectedCode` vaut toujours null : la fenêtre (PatternSheet) n'est plus ouverte.
 */
export function usePatternRoute(codes: readonly string[], hrefOf: (code: string) => string) {
  const router = useRouter()

  const open = useCallback((code: string) => router.push(hrefOf(code)), [router, hrefOf])
  const close = useCallback(() => {}, [])

  // Anciens liens partagés en #CODE : redirection vers la page du motif.
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1))
    const code = hash ? normalizeCode(hash) : null
    if (code && codes.includes(code)) router.replace(hrefOf(code))
    // Une seule fois, au chargement de la grille.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { selectedCode: null as string | null, open, close }
}
