'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CloseIcon, SearchIcon } from '@/components/ui/icons'
import { SanityImage, type SanityImageData } from '@/components/ui/SanityImage'

interface Hit {
  id: string
  href: string
  kicker: string | null
  code: string | null
  title: string | null
  price: string
  image: SanityImageData | null
}

const SUGGESTIONS = ['Marbre', 'Lambris', 'Floral', 'Brique', 'Panneau 3D', 'Sol PVC']

/**
 * Recherche instantanée (décision du 2026-12-02) : un bloc descend sous l'en-tête,
 * on tape, les résultats se filtrent pendant la frappe (motifs et produits).
 * Entrée → page /recherche (un code exact y mène directement au motif).
 */
export function SearchPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter()
  const pathname = usePathname()
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<{ patterns: Hit[]; products: Hit[] } | null>(null)
  const [loading, setLoading] = useState(false)

  // Chaque ouverture repart d'un champ vide (pas l'ancienne recherche), quelle que soit
  // la façon dont le bloc a été fermé (croix, Échap, loupe, clic sur un résultat).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setQ('')
      setHits(null)
    }
  }

  // Focus à l'ouverture ; Échap ferme.
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => inputRef.current?.focus(), 60)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  // Fermeture après une navigation.
  useEffect(() => {
    onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Résultats pendant la frappe (petit délai pour ne pas interroger à chaque lettre).
  useEffect(() => {
    const term = q.trim()
    // Moins de 2 lettres : les suggestions s'affichent, les anciens résultats sont ignorés.
    if (term.length < 2) return
    const ctrl = new AbortController()
    const t = window.setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/recherche?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        if (res.ok) setHits(await res.json())
      } catch {
        // requête annulée par une frappe plus récente
      } finally {
        setLoading(false)
      }
    }, 220)
    return () => {
      window.clearTimeout(t)
      ctrl.abort()
    }
  }, [q])

  const all = hits ? [...hits.products, ...hits.patterns] : []

  return (
    <div
      className={`absolute inset-x-0 top-full z-30 origin-top bg-white text-ink-900 shadow-[0_18px_40px_-20px_rgba(31,20,12,0.45)] transition-[opacity,transform] duration-300 ease-out ${
        open ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'
      }`}
      aria-hidden={!open}
      inert={!open}
    >
      <div className="mx-auto max-w-7xl px-4 pb-5 pt-4 sm:px-6 lg:max-w-[100rem] lg:px-12 xl:px-20">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            if (q.trim()) router.push(`/recherche?q=${encodeURIComponent(q.trim())}`)
          }}
          className="flex items-center gap-3 border-b-2 border-brown-900 pb-2"
        >
          <SearchIcon className="size-5 shrink-0 text-brown-700" />
          <label htmlFor="recherche-rapide" className="sr-only">
            Rechercher un motif ou un produit
          </label>
          <input
            ref={inputRef}
            id="recherche-rapide"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Code (ex. M12), motif, produit…"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-brown-700/55 [&::-webkit-search-cancel-button]:hidden"
          />
          <button type="button" onClick={onClose} aria-label="Fermer la recherche" className="flex size-10 items-center justify-center rounded-xl text-brown-900 hover:bg-cream-50">
            <CloseIcon className="size-5" />
          </button>
        </form>

        {q.trim().length < 2 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-brown-700">Suggestions</span>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setQ(s)}
                className="min-h-10 rounded-xl bg-cream-50 px-4 text-sm text-brown-900 transition hover:bg-gold-200/50"
              >
                {s}
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-4 max-h-[60vh] overflow-y-auto" aria-live="polite">
            {loading && !hits && <p className="py-3 text-sm text-brown-700">Recherche…</p>}
            {hits && all.length === 0 && <p className="py-3 text-sm text-brown-700">Aucun résultat pour « {q.trim()} ».</p>}
            {all.length > 0 && (
              <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {all.map((h) => (
                  <li key={h.id}>
                    <Link href={h.href} className="flex items-center gap-3 p-2 transition hover:bg-cream-50">
                      <SanityImage image={h.image} alt="" aspect={1} sizes="56px" className="size-14 shrink-0 object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.65rem] font-medium uppercase tracking-[0.12em] text-brown-700">{h.kicker}</span>
                        {h.code && <span className="pattern-code block text-sm text-brown-900">{h.code}</span>}
                        <span className="block truncate text-sm text-ink-900">{h.title}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-ink-900">{h.price}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {all.length > 0 && (
              <Link
                href={`/recherche?q=${encodeURIComponent(q.trim())}`}
                className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brown-900 underline underline-offset-4"
              >
                Voir tous les résultats
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
