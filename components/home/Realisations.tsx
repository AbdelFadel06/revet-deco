'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { BeforeAfter } from '@/components/home/BeforeAfter'
import { ExpandableGrid } from '@/components/ui/ExpandableGrid'
import { ChevronRightIcon, CloseIcon } from '@/components/ui/icons'
import { SanityImage, type SanityImageData } from '@/components/ui/SanityImage'
import { useSlowConnection } from '@/components/ui/useSlowConnection'
import { patternHref } from '@/lib/routes'
import { urlFor } from '@/sanity/lib/image'
import type { SanityImageSource } from '@sanity/image-url'
import type { HOME_QUERY_RESULT } from '@/sanity/types'

export type Realisation = HOME_QUERY_RESULT['realisations'][number]
type Media = Realisation['media'][number]

const monthYear = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' })
function formatDate(date: string | null): string | null {
  if (!date) return null
  const d = new Date(`${date}T12:00:00`)
  return Number.isNaN(d.getTime()) ? null : monthYear.format(d)
}

/** « Cotonou · nov. 2026 » pour une réalisation ; rien pour une inspiration. */
function subtitleOf(r: Realisation): string | null {
  if (r.kind === 'inspiration') return null
  return [r.place, formatDate(r.date)].filter(Boolean).join(' · ') || null
}

const PlayIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
  </svg>
)

/** Première vidéo d'une réalisation (aperçu animé de la carte). */
function firstVideo(r: Realisation) {
  for (const m of r.media) if (m._type === 'realisationVideo') return m
  return null
}

/** Image représentative d'un média (couverture, miniatures). */
function coverOf(m: Media | undefined): SanityImageData | null {
  if (!m) return null
  if (m._type === 'beforeAfter') return m.after
  if (m._type === 'realisationVideo') return m.poster
  return m
}

type KindFilter = 'tout' | 'realisation' | 'inspiration'
const FILTERS: { value: KindFilter; label: string }[] = [
  { value: 'tout', label: 'Tout voir' },
  { value: 'realisation', label: 'Réalisations' },
  { value: 'inspiration', label: 'Inspirations' },
]

/**
 * Réalisations / inspirations + fenêtre de visionnage (comparateur avant /
 * après, photos, vidéos, produits liés).
 * - `layout="rail"` : défilement horizontal au doigt (accueil), la carte
 *   suivante dépasse pour inviter à glisser ; dernière carte « Tout voir ».
 * - `layout="grid"` + `paginate` : grille, 8 cartes puis « Voir plus » (page dédiée).
 * - `filters` : boutons Tout · Réalisations · Inspirations (si les deux existent).
 */
export function RealisationGrid({
  items,
  layout = 'grid',
  paginate = false,
  filters = false,
  moreHref,
}: {
  items: Realisation[]
  layout?: 'grid' | 'rail'
  paginate?: boolean
  filters?: boolean
  /** Rail : lien de la carte finale « Tout voir ». */
  moreHref?: string
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [kind, setKind] = useState<KindFilter>('tout')
  const open = items.find((r) => r._id === openId) ?? null
  const bothKinds = new Set(items.map((r) => r.kind)).size > 1
  const shown = kind === 'tout' ? items : items.filter((r) => r.kind === kind)

  const cards = shown.map((r) => <RealisationCard key={r._id} realisation={r} onOpen={() => setOpenId(r._id)} />)
  const gridClass = 'mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4'

  return (
    <>
      {filters && bothKinds && (
        <div className="mt-6 flex gap-2 overflow-x-auto scrollbar-none" role="group" aria-label="Filtrer">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setKind(f.value)}
              aria-pressed={kind === f.value}
              className="rounded-xl min-h-11 shrink-0 border border-gold-400 px-4 text-sm font-medium text-brown-900 transition aria-pressed:border-brown-900 aria-pressed:bg-brown-900 aria-pressed:text-gold-200"
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
      {layout === 'rail' ? (
        // Pleine largeur sur mobile (-mx-4) pour que les cartes défilent jusqu'au bord.
        <div className="-mx-4 mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 scrollbar-none sm:gap-4">
          {shown.map((r) => (
            <div key={r._id} className="w-[62%] shrink-0 snap-start sm:w-[38%] lg:w-[calc((100%-3rem)/4)]">
              <RealisationCard realisation={r} onOpen={() => setOpenId(r._id)} />
            </div>
          ))}
          {moreHref && (
            <Link
              href={moreHref}
              className="flex aspect-9/16 w-[40%] shrink-0 snap-start flex-col items-center justify-center gap-3 rounded-2xl border border-gold-400 text-center text-brown-900 transition hover:bg-cream-50 sm:w-[24%] lg:w-[calc((100%-3rem)/6)]"
            >
              <span className="flex size-12 items-center justify-center rounded-full border border-gold-400">
                <ChevronRightIcon className="size-5" />
              </span>
              <span className="px-3 text-sm font-semibold">Tout voir</span>
            </Link>
          )}
        </div>
      ) : paginate ? (
        <ExpandableGrid key={kind} initial={8} step={8} className={gridClass} label="Voir plus">
          {cards}
        </ExpandableGrid>
      ) : (
        <div className={gridClass}>{cards}</div>
      )}
      {open && <RealisationViewer key={open._id} realisation={open} onClose={() => setOpenId(null)} />}
    </>
  )
}

// ---------------------------------------------------------------------------

/** Vrai quand l'élément est visible à au moins `threshold` (aperçus vidéo). */
function useInView<T extends Element>(threshold = 0.6) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return [ref, inView] as const
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Carte verticale (9:16, comme les vidéos) : titre posé sur l'image, produit
 * utilisé en étiquette. Les vidéos visibles à l'écran se lisent en boucle,
 * sans son, et s'arrêtent quand on fait défiler (rien sur réseau lent).
 * Badges seulement s'ils informent : « Avant / après », « Notre chantier ».
 */
function RealisationCard({ realisation: r, onOpen }: { realisation: Realisation; onOpen: () => void }) {
  const first = r.media[0]
  const video = firstVideo(r)
  const slow = useSlowConnection()
  const [ref, inView] = useInView<HTMLButtonElement>()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const canPreview = Boolean(video?.mp4) && !slow
  const sizes = '(min-width: 1024px) 270px, (min-width: 640px) 38vw, 62vw'
  const product = r.products[0]?.title ?? (r.patterns[0]?.code ? `Motif ${r.patterns[0].code}` : null)
  const subtitle = subtitleOf(r)

  // Lecture seulement quand la carte est visible (préserve les forfaits mobiles).
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (inView && !prefersReducedMotion()) v.play().catch(() => {})
    else v.pause()
  }, [inView])

  const imgClass = 'absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.03]'

  return (
    <button ref={ref} type="button" onClick={onOpen} className="group block w-full text-left">
      <div className="relative aspect-9/16 overflow-hidden rounded-2xl bg-cream-50">
        {first?._type === 'beforeAfter' ? (
          // Aperçu fendu : moitié avant à gauche, moitié après à droite.
          <>
            <SanityImage image={first.after} alt="" aspect={16 / 9} sizes={sizes} className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0" style={{ clipPath: 'inset(0 50% 0 0)' }}>
              <SanityImage image={first.before} alt="" aspect={16 / 9} sizes={sizes} className="absolute inset-0 size-full object-cover" />
            </div>
            <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white" aria-hidden />
          </>
        ) : (
          <SanityImage image={coverOf(video ?? first)} alt="" aspect={16 / 9} sizes={sizes} className={imgClass} />
        )}

        {/* Aperçu animé : ne se télécharge qu'une fois la carte visible. */}
        {canPreview && video?.mp4 && first?._type !== 'beforeAfter' && (
          <video
            ref={videoRef}
            muted
            loop
            playsInline
            preload="none"
            onPlaying={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            aria-hidden
            className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${playing ? 'opacity-100' : 'opacity-0'}`}
          >
            {video.av1 && <source src={video.av1} type='video/mp4; codecs="av01.0.05M.10"' />}
            <source src={video.mp4} type="video/mp4" />
          </video>
        )}

        {/* Dégradé pour la lisibilité du titre */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-ink-900/85 via-ink-900/30 to-transparent" />

        {/* Badges utiles uniquement */}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1">
          {r.kind === 'realisation' && (
            <span className="rounded-md bg-gold-400 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-brown-900">
              Notre chantier
            </span>
          )}
          {first?._type === 'beforeAfter' && (
            <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-brown-900">
              Avant / après
            </span>
          )}
        </div>
        {video && (
          <span className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-ink-900/45 text-white backdrop-blur-sm">
            <PlayIcon className="ml-0.5 size-4" />
          </span>
        )}

        {/* Titre, lieu, produit */}
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
          <p className="font-semibold leading-snug text-white">{r.title}</p>
          {subtitle && <p className="mt-0.5 truncate text-xs text-white/80">{subtitle}</p>}
          {product && (
            <span className="mt-2 inline-block max-w-full truncate rounded-md bg-white/15 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
              {product}
            </span>
          )}
        </div>
      </div>
    </button>
  )
}

// ---------------------------------------------------------------------------

function RealisationViewer({ realisation: r, onClose }: { realisation: Realisation; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const videoRefs = useRef<Record<number, HTMLVideoElement | null>>({})
  const [index, setIndex] = useState(0)
  const slow = useSlowConnection()
  const n = r.media.length

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
  }, [])

  // Seule la vidéo affichée est lue (pas de lecture auto sur réseau lent).
  useEffect(() => {
    Object.entries(videoRefs.current).forEach(([i, v]) => {
      if (!v) return
      if (Number(i) === index && !slow) v.play().catch(() => {})
      else v.pause()
    })
  }, [index, slow])

  const goTo = (i: number) => {
    const track = trackRef.current
    if (!track) return
    track.scrollTo({ left: Math.min(n - 1, Math.max(0, i)) * track.clientWidth, behavior: 'smooth' })
  }

  const sizes = '(min-width: 640px) 448px, 100vw'
  const current = r.media[index]
  const patterns = r.patterns.filter((p) => p.code && p.productSlug && p.categorySlug)
  const products = r.products.filter((p) => p.slug && p.categorySlug)

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      aria-labelledby="realisation-title"
      className="rounded-3xl mx-auto mb-[max(0.75rem,env(safe-area-inset-bottom))] mt-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-none overflow-y-auto bg-white p-0 shadow-2xl backdrop:bg-ink-900/70 sm:m-auto sm:w-full sm:max-w-4xl"
    >
      <div className="grid sm:grid-cols-[28rem_1fr]">
        {/* Médias */}
        <div className="relative bg-ink-900">
          <div
            ref={trackRef}
            onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
            className="flex snap-x snap-mandatory overflow-x-auto scrollbar-none"
          >
            {r.media.map((m, i) => (
              <div key={m._key} className="relative aspect-4/5 w-full shrink-0 snap-start">
                {m._type === 'beforeAfter' ? (
                  <BeforeAfter before={m.before} after={m.after} alt={r.title ?? 'Réalisation'} sizes={sizes} />
                ) : m._type === 'realisationVideo' ? (
                  <>
                    <SanityImage image={m.poster} alt="" sizes={sizes} className="absolute inset-0 size-full object-contain" />
                    {m.mp4 && (
                      <video
                        ref={(el) => {
                          videoRefs.current[i] = el
                        }}
                        poster={m.poster?.asset ? urlFor(m.poster as SanityImageSource).width(720).quality(70).url() : undefined}
                        muted
                        loop
                        playsInline
                        controls
                        preload={i === index && !slow ? 'auto' : 'none'}
                        aria-label={m.caption ?? `Vidéo – ${r.title}`}
                        className="absolute inset-0 size-full object-contain"
                      >
                        {/* AV1 d'abord (plus léger) ; H.264 lu partout. */}
                        {m.av1 && <source src={m.av1} type='video/mp4; codecs="av01.0.05M.10"' />}
                        <source src={m.mp4} type="video/mp4" />
                      </video>
                    )}
                  </>
                ) : (
                  <SanityImage
                    image={m}
                    alt={m.caption ?? r.title ?? ''}
                    sizes={sizes}
                    className="absolute inset-0 size-full object-contain"
                    loading={Math.abs(i - index) <= 1 ? 'eager' : 'lazy'}
                  />
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl absolute right-3 top-3 z-10 flex size-11 items-center justify-center bg-white/90 text-brown-900 sm:hidden"
            aria-label="Fermer"
          >
            <CloseIcon />
          </button>

          {n > 1 && (
            <>
              <button
                type="button"
                onClick={() => goTo(index - 1)}
                disabled={index === 0}
                aria-label="Média précédent"
                className="rounded-xl absolute left-2 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center bg-white/85 text-brown-900 disabled:opacity-0 sm:flex"
              >
                <ChevronRightIcon className="size-5 rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => goTo(index + 1)}
                disabled={index === n - 1}
                aria-label="Média suivant"
                className="rounded-xl absolute right-2 top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center bg-white/85 text-brown-900 disabled:opacity-0 sm:flex"
              >
                <ChevronRightIcon className="size-5" />
              </button>
              <span className="rounded-md pointer-events-none absolute left-3 top-3 bg-ink-900/70 px-2 py-0.5 text-xs font-medium text-white">
                {index + 1} / {n}
              </span>
            </>
          )}
        </div>

        {/* Infos */}
        <div className="relative flex flex-col p-5 sm:p-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl absolute right-3 top-3 hidden size-11 items-center justify-center text-brown-900 sm:flex"
            aria-label="Fermer"
          >
            <CloseIcon />
          </button>
          <h3 id="realisation-title" className="pr-10 font-serif text-2xl leading-tight text-brown-900">
            {r.title}
          </h3>
          {subtitleOf(r) && (
            <p className="mt-1 text-sm text-brown-700">{subtitleOf(r)}</p>
          )}
          <div className="mt-3 h-px w-12 bg-gold-400" aria-hidden />
          {current?.caption && <p className="mt-3 text-ink-900">{current.caption}</p>}

          {/* Miniatures */}
          {n > 1 && (
            <div className="mt-4 flex gap-2 overflow-x-auto scrollbar-none">
              {r.media.map((m, i) => (
                <button
                  key={m._key}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Média ${i + 1}`}
                  aria-current={i === index}
                  className={`rounded-xl relative size-14 shrink-0 overflow-hidden border-2 ${i === index ? 'border-brown-900' : 'border-transparent opacity-70'}`}
                >
                  <SanityImage image={coverOf(m)} alt="" aspect={1} sizes="56px" className="size-full object-cover" />
                  {m._type === 'realisationVideo' && (
                    <PlayIcon className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow" />
                  )}
                </button>
              ))}
            </div>
          )}

          {(patterns.length > 0 || products.length > 0) && (
            <div className="mt-6">
              <p className="text-sm font-medium uppercase tracking-[0.12em] text-brown-700">
                {r.kind === 'inspiration' ? 'Ce rendu avec nos produits' : 'Produits utilisés'}
              </p>
              <ul className="mt-3 flex flex-col gap-2">
                {patterns.map((p) => (
                  <LinkedItem
                    key={p._id}
                    href={patternHref(p.categorySlug!, p.productSlug!, p.code!)}
                    image={p.image}
                    title={p.code!}
                    subtitle={p.name}
                    isCode
                  />
                ))}
                {products.map((p) => (
                  <LinkedItem key={p._id} href={`/${p.categorySlug}/${p.slug}`} image={p.image} title={p.title ?? ''} />
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}

function LinkedItem({
  href,
  image,
  title,
  subtitle,
  isCode = false,
}: {
  href: string
  image: SanityImageData | null
  title: string
  subtitle?: string | null
  isCode?: boolean
}) {
  return (
    <li>
      <Link href={href} className="rounded-2xl flex min-h-14 items-center gap-3 border border-gold-200 p-1.5 pr-3 transition hover:border-gold-400">
        <SanityImage image={image} alt="" aspect={1} sizes="48px" className="rounded-xl size-12 shrink-0 object-cover" />
        <span className="min-w-0 flex-1">
          <span className={isCode ? 'pattern-code block text-brown-900' : 'block font-semibold text-brown-900'}>{title}</span>
          {subtitle && <span className="block truncate text-sm text-brown-700">{subtitle}</span>}
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-brown-700" />
      </Link>
    </li>
  )
}
