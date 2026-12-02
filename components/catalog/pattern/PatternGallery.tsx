'use client'

import { useRef, useState } from 'react'
import { SanityImage, type SanityImageData } from '@/components/ui/SanityImage'

export interface GalleryPhoto extends SanityImageData {
  _key: string
  caption: string | null
  isRender: boolean
}

/**
 * Photos d'un motif, dans l'ordre choisi dans le Studio (la 1re est la
 * principale). Défilement au doigt, miniatures en dessous s'il y en a
 * plusieurs. Seules la photo affichée et la suivante se chargent tout de
 * suite ; les autres attendent qu'on fasse défiler.
 */
export function PatternGallery({
  photos,
  alt,
  dimmed = false,
  sizes,
  priority = false,
  rounded = false,
}: {
  photos: GalleryPhoto[]
  alt: string
  /** Motif épuisé : photos grisées */
  dimmed?: boolean
  sizes: string
  priority?: boolean
  /** Coins arrondis (page motif) ; pas dans la fenêtre, déjà arrondie. */
  rounded?: boolean
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const n = photos.length

  const goTo = (i: number) => {
    const track = trackRef.current
    if (!track) return
    track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' })
  }

  if (n === 0) return <div className="aspect-square w-full bg-cream-50" aria-hidden />

  return (
    <div>
      <div className="relative">
        <div
          ref={trackRef}
          onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className={`flex snap-x snap-mandatory overflow-x-auto scrollbar-none ${rounded ? 'rounded-2xl' : ''}`}
          aria-roledescription={n > 1 ? 'carrousel' : undefined}
          aria-label={n > 1 ? `Photos du motif (${n})` : undefined}
        >
          {photos.map((p, i) => (
            <figure
              key={p._key}
              className="relative aspect-square w-full shrink-0 snap-start"
              aria-label={n > 1 ? `Photo ${i + 1} sur ${n}` : undefined}
            >
              <SanityImage
                image={p}
                alt={p.caption ? `${alt} – ${p.caption}` : alt}
                aspect={1}
                sizes={sizes}
                className={`size-full object-cover ${dimmed ? 'opacity-50 grayscale' : ''}`}
                priority={priority && i === 0}
                loading={i <= index + 1 ? 'eager' : 'lazy'}
              />
              {/* Images simples : ni « Simulation indicative » ni légende posée dessus
                  (décision du 2026-12-02) ; la légende reste dans le texte alternatif. */}
            </figure>
          ))}
        </div>
        {/* Traits de défilement (comme sur les cartes) : plus de miniatures ni de compteur. */}
        {n > 1 && (
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-full bg-ink-900/35 px-1 py-0.5 backdrop-blur-sm">
            {photos.map((p, i) => (
              <button
                key={p._key}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Voir la photo ${i + 1} sur ${n}`}
                aria-current={i === index}
                className="flex h-5 items-center px-1"
              >
                <span className={`block h-1 rounded-full transition-all duration-300 ${i === index ? 'w-5 bg-white' : 'w-2 bg-white/60'}`} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
