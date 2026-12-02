import Link from 'next/link'
import type { MouseEventHandler, ReactNode } from 'react'
import { CardPhotos } from '@/components/catalog/CardPhotos'
import type { SanityImageData } from '@/components/ui/SanityImage'

/**
 * Carte du catalogue (motif ou produit), décision du 2026-12-02 :
 * format vertical (4:5), angles droits, SANS bordure ; bloc d'infos sur fond crème,
 * hiérarchisé pour le client :
 *   PAPIER PEINT AUTOCOLLANT            ← produit (petit)
 *   PP-M01                              ← code motif (gras, toujours visible)
 *   Marbre blanc & losanges or          ← nom du motif
 *   2 500 F                             ← prix
 * Les arrondis restent réservés au hero, aux catégories « Nos univers » et aux boutons.
 */
export function CatalogCard({
  href,
  onClick,
  photos,
  alt,
  kicker,
  code,
  title,
  price,
  priceSuffix,
  badge,
  overlay,
  dimmed = false,
  sizes = '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw',
}: {
  href: string
  onClick?: MouseEventHandler<HTMLAnchorElement>
  photos: SanityImageData[]
  alt: string
  /** Ligne du haut : nom du produit (« Papier peint autocollant »). */
  kicker?: string | null
  /** Code motif, sur sa propre ligne (toujours visible, même sur mobile). */
  code?: string | null
  /** Nom du motif ou du produit. */
  title: string
  price: string
  /** Ex. « / rouleau », « le rouleau ». */
  priceSuffix?: string | null
  /** Badge de disponibilité, en haut à gauche de l'image. */
  badge?: ReactNode
  /** Étiquette en bas à gauche de l'image (ex. « 19 motifs »). */
  overlay?: ReactNode
  dimmed?: boolean
  sizes?: string
}) {
  return (
    <Link href={href} onClick={onClick} className="group flex h-full flex-col bg-cream-50 focus-visible:outline-2 focus-visible:outline-brown-900">
      <div className="relative overflow-hidden">
        <CardPhotos photos={photos} alt={alt} sizes={sizes} ratio={1.25} dimmed={dimmed} />
        {badge && <div className="absolute left-2 top-2">{badge}</div>}
        {overlay && <div className="absolute bottom-3 left-2">{overlay}</div>}
      </div>
      <div className="flex flex-1 flex-col px-3 pb-4 pt-3 sm:px-4">
        {kicker && (
          <p className="truncate text-[0.7rem] font-medium uppercase tracking-[0.12em] text-brown-700">{kicker}</p>
        )}
        {code && <p className="pattern-code mt-0.5 text-base text-brown-900">{code}</p>}
        <h3 className="mt-0.5 line-clamp-2 text-[0.95rem] leading-snug text-ink-900 sm:text-base">{title}</h3>
        <p className="mt-auto pt-3 text-base font-semibold text-ink-900">
          {price}
          {priceSuffix && <span className="ml-1 text-sm font-normal text-brown-700">{priceSuffix}</span>}
        </p>
      </div>
    </Link>
  )
}
