'use client'

import { useRef, useState } from 'react'
import { SanityImage, type SanityImageData } from '@/components/ui/SanityImage'

/** Nombre d'images par carte (rendu + motif). */
const MAX_PHOTOS = 2

/**
 * Photos d'une carte motif (grilles) : 1re photo seule (mise en situation),
 * les suivantes en carrousel DANS le cadre, sans rien qui déborde.
 * - Mobile : glisser au doigt.
 * - Ordinateur : la 2e photo apparaît au survol.
 * - Traits de position bien visibles en bas, seulement s'il y a plusieurs photos.
 * Aucun texte sur les images (décision du 2026-12-02).
 */
export function CardPhotos({
  photos,
  alt,
  sizes,
  dimmed = false,
  ratio = 1,
}: {
  photos: SanityImageData[]
  alt: string
  sizes: string
  /** Motif épuisé : photos grisées */
  dimmed?: boolean
  /** Hauteur / largeur de l'image : 1 (carré) ou 1.25 (vertical 4:5). */
  ratio?: number
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  // Pour l'instant 2 images par carte : 1 rendu (pièce décorée) puis le motif seul.
  const list = photos.filter((p) => p?.asset).slice(0, MAX_PHOTOS)
  const n = list.length
  const imgClass = `w-full object-cover ${ratio === 1 ? 'aspect-square' : 'aspect-4/5'} ${dimmed ? 'opacity-50 grayscale' : ''}`

  if (n <= 1) {
    return <SanityImage image={list[0] ?? null} alt={alt} aspect={ratio} sizes={sizes} className={imgClass} />
  }

  const goTo = (i: number) => {
    const t = trackRef.current
    if (t) t.scrollTo({ left: i * t.clientWidth, behavior: 'smooth' })
  }
  // Survol (souris uniquement) : montre la 2e photo, revient à la 1re en sortant.
  const hoverable = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches

  return (
    <div
      className="relative"
      onMouseEnter={() => hoverable() && goTo(1)}
      onMouseLeave={() => hoverable() && goTo(0)}
    >
      <div
        ref={trackRef}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scrollbar-none"
      >
        {list.map((p, i) => (
          <div key={p.asset?._ref ?? i} className="w-full shrink-0 snap-start">
            <SanityImage
              image={p}
              alt={i === 0 ? alt : `${alt} (photo ${i + 1})`}
              aspect={ratio}
              sizes={sizes}
              className={imgClass}
              // Toutes en différé : le navigateur ne charge que les cartes proches de l'écran
              // (la 2e photo, juste à côté dans le carrousel, arrive avec la 1re).
              loading="lazy"
            />
          </div>
        ))}
      </div>

      {/* Traits de position : pastille sombre translucide, visible sur toute image. */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-full bg-ink-900/35 px-1.5 py-1 backdrop-blur-sm"
      >
        {list.map((p, i) => (
          <span
            key={p.asset?._ref ?? i}
            className={`block h-1 rounded-full transition-all duration-300 ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
          />
        ))}
      </div>
    </div>
  )
}
