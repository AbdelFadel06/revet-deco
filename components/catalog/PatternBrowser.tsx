'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CloseIcon } from '@/components/ui/icons'
import { FilterSelect } from '@/components/ui/FilterSelect'
import { CatalogCard } from '@/components/catalog/CatalogCard'
import { PER_UNIT_SHORT } from '@/lib/display'
import type { SanityImageData } from '@/components/ui/SanityImage'
import { useUrlState } from '@/components/ui/useUrlState'
import { priceOrAsk } from '@/lib/format'
import { getTierPrice } from '@/lib/pricing'
import type { Availability } from '@/lib/types'
import { AvailabilityBadge } from './badges'
import { PatternGallery, type GalleryPhoto } from './pattern/PatternGallery'
import { PatternPurchase, type PurchaseProduct } from './pattern/PatternPurchase'
import { patternHref, usePatternRoute } from './pattern/usePatternRoute'

export interface BrowserPattern {
  _id: string
  code: string
  name: string
  availability: Availability
  priceOverride: number | null
  familySlug: string | null
  image: SanityImageData | null
  photos: GalleryPhoto[]
}

interface Props {
  product: PurchaseProduct & { slug: string; categorySlug: string }
  families: { slug: string; title: string; count: number }[]
  patterns: BrowserPattern[]
  /** Nom du filtre (« Famille » par défaut, « Taille » pour les tableaux…). */
  familyLabel?: string
}

const PAGE_SIZE = 40
const ALL = 'tous'

/**
 * Grille de tous les motifs d'un produit, filtrable par famille.
 * Le filtre est reflété dans l'URL (?famille=marbre) pour le partage,
 * sans être lu côté serveur (la page reste statique).
 */
export function PatternBrowser({ product, families, patterns, familyLabel = 'Famille' }: Props) {
  // Famille filtrée dans l'URL (?famille=marbre) ; motif ouvert = adresse de sa page.
  const { search, update } = useUrlState()
  const requested = search.get('famille')
  const family = requested && families.some((f) => f.slug === requested) ? requested : ALL

  const hrefOf = useCallback(
    (code: string) => patternHref(product.categorySlug, product.slug, code),
    [product.categorySlug, product.slug],
  )
  const codes = useMemo(() => patterns.map((p) => p.code), [patterns])
  const { selectedCode, open, close } = usePatternRoute(codes, hrefOf)
  const selected = selectedCode ? (patterns.find((p) => p.code === selectedCode) ?? null) : null

  // Pagination : remise à zéro quand on change de famille.
  const [paging, setPaging] = useState({ family: ALL, visible: PAGE_SIZE })
  const visible = paging.family === family ? paging.visible : PAGE_SIZE
  const setVisible = (fn: (v: number) => number) => setPaging({ family, visible: fn(visible) })

  const chooseFamily = (slug: string) => update({ params: { famille: slug === ALL ? null : slug } })

  const filtered = useMemo(
    () => (family === ALL ? patterns : patterns.filter((p) => p.familySlug === family)),
    [family, patterns],
  )
  const basePrice = getTierPrice(product.priceTiers, 1)

  return (
    <section aria-labelledby="motifs-title" className="mt-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="motifs-title" className="font-serif text-2xl text-brown-900">
          Choisissez votre motif
        </h2>
        <p className="text-sm text-brown-700">
          {filtered.length} motif{filtered.length > 1 ? 's' : ''}
        </p>
      </div>

      {families.length > 1 && (
        <FilterSelect
          label={familyLabel}
          className="mt-4 inline-block"
          value={family}
          onChange={chooseFamily}
          options={[{ value: ALL, label: 'Tout', count: patterns.length }, ...families.map((f) => ({ value: f.slug, label: f.title, count: f.count }))]}
        />
      )}

      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
        {filtered.slice(0, visible).map((p) => {
          const out = p.availability === 'epuise'
          return (
            <li key={p._id} id={p.code}>
              <CatalogCard
                href={hrefOf(p.code)}
                onClick={(e) => {
                  e.preventDefault()
                  open(p.code)
                }}
                photos={(p.photos.length > 0 ? p.photos : [p.image]).filter((x): x is NonNullable<typeof x> => Boolean(x))}
                alt={`Motif ${p.code} – ${p.name}`}
                kicker={product.title}
                code={p.code}
                title={p.name}
                price={priceOrAsk(p.priceOverride ?? basePrice)}
                priceSuffix={(p.priceOverride ?? basePrice) > 0 ? PER_UNIT_SHORT[product.unit] : null}
                badge={<AvailabilityBadge availability={p.availability} />}
                dimmed={out}
              />
            </li>
          )
        })}
      </ul>

      {visible < filtered.length && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => setVisible((v) => v + PAGE_SIZE)}
            className="rounded-xl min-h-11 border border-brown-900 px-6 text-sm font-medium text-brown-900 hover:bg-brown-900 hover:text-gold-200"
          >
            Voir plus de motifs ({filtered.length - visible})
          </button>
        </div>
      )}

      {/* Monté seulement quand un motif est choisi : quantité remise à 1 à chaque ouverture. */}
      {selected && (
        <PatternSheet key={selected.code} product={product} pattern={selected} href={hrefOf(selected.code)} onClose={close} />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------

/**
 * Fenêtre du motif par-dessus la grille (carte posée en bas sur mobile).
 * Contenu partagé avec la page dédiée : galerie + bloc d'achat.
 */
export function PatternSheet({
  product,
  pattern,
  href,
  onClose,
}: {
  product: PurchaseProduct
  pattern: BrowserPattern
  href: string
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  // Ouverture en modale (piège le focus, Échap ferme) dès le montage.
  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
  }, [])

  const photos: GalleryPhoto[] =
    pattern.photos.length > 0
      ? pattern.photos
      : pattern.image
        ? [{ ...pattern.image, _key: 'principale', caption: null, isRender: false }]
        : []

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      aria-labelledby="sheet-title"
      // Mobile : carte posée en bas avec 12 px de marge sur les côtés et en bas.
      className="rounded-3xl mx-auto mb-[max(0.75rem,env(safe-area-inset-bottom))] mt-auto max-h-[88dvh] w-[calc(100%-1.5rem)] max-w-none overflow-y-auto bg-cream-50 p-0 shadow-2xl backdrop:bg-ink-900/60 sm:m-auto sm:w-full sm:max-w-3xl"
    >
      <div className="grid sm:grid-cols-2">
        <div className="relative">
          <PatternGallery
            photos={photos}
            alt={`Motif ${pattern.code} – ${pattern.name}`}
            dimmed={pattern.availability === 'epuise'}
            sizes="(min-width: 640px) 384px, 100vw"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl absolute right-3 top-3 flex size-11 items-center justify-center bg-cream-50/90 text-brown-900"
            aria-label="Fermer"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="p-5">
          <PatternPurchase product={product} pattern={pattern} shareUrl={href} headingId="sheet-title" onAdded={onClose} />
        </div>
      </div>
    </dialog>
  )
}
