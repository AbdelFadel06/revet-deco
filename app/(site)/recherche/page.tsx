import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { CardPhotos } from '@/components/catalog/CardPhotos'
import { ProductCard } from '@/components/catalog/cards'
import { SearchIcon } from '@/components/ui/icons'
import { BrandLoader } from '@/components/ui/BrandLoader'
import { formatPrice, normalizeCode } from '@/lib/format'
import { patternHref } from '@/lib/routes'
import { search } from '@/sanity/lib/data'

export const metadata: Metadata = {
  title: 'Recherche',
  description: 'Trouvez un motif par son code (ex. PP-M12) ou un produit par son nom.',
  robots: { index: false },
}

type Props = { searchParams: Promise<{ q?: string | string[] }> }

/** Champ de recherche (formulaire GET : fonctionne même sans JavaScript). */
function SearchForm({ q }: { q: string }) {
  return (
    <form action="/recherche" role="search" className="mt-5 flex max-w-2xl gap-2">
      <label htmlFor="q" className="sr-only">
        Rechercher un motif ou un produit
      </label>
      <div className="relative flex-1">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-brown-700" />
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          autoFocus={!q}
          placeholder="Code (ex. M12) ou nom (ex. marbre)"
          className="min-h-12 w-full rounded-xl bg-cream-50 pl-11 pr-4 text-base text-ink-900 outline-none ring-1 ring-gold-200 placeholder:text-brown-700/60 focus:ring-2 focus:ring-brown-900"
        />
      </div>
      <button type="submit" className="min-h-12 rounded-xl bg-brown-900 px-5 font-semibold text-gold-200 transition hover:bg-brown-700">
        Rechercher
      </button>
    </form>
  )
}

async function Results({ q }: { q: string }) {
  const { patterns, products } = await search(q)
  const code = normalizeCode(q)
  // Code exact (« PP-M12 », ou « M12 » s'il n'y a qu'un motif qui se termine ainsi) → page du motif.
  const exact =
    patterns.find((p) => p.code === code) ??
    (patterns.filter((p) => p.code?.endsWith(`-${code}`)).length === 1 ? patterns.find((p) => p.code?.endsWith(`-${code}`)) : undefined)
  if (exact?.code && exact.categorySlug && exact.productSlug) {
    redirect(patternHref(exact.categorySlug, exact.productSlug, exact.code))
  }

  const found = patterns.filter((p) => p.code && p.categorySlug && p.productSlug)
  if (found.length === 0 && products.length === 0) {
    return (
      <p className="mt-10 text-brown-700">
        Aucun résultat pour « {q} ». Essayez un autre mot, ou{' '}
        <Link href="/revetement-mural" className="font-semibold text-brown-900 underline underline-offset-4">
          parcourez le catalogue
        </Link>
        .
      </p>
    )
  }

  return (
    <>
      {products.length > 0 && (
        <section className="mt-10" aria-labelledby="res-produits">
          <h2 id="res-produits" className="font-serif text-2xl text-brown-900">
            Produits <span className="text-base text-brown-700">({products.length})</span>
          </h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {products.map((p) => (
              <li key={p._id}>
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {found.length > 0 && (
        <section className="mt-12" aria-labelledby="res-motifs">
          <h2 id="res-motifs" className="font-serif text-2xl text-brown-900">
            Motifs <span className="text-base text-brown-700">({found.length})</span>
          </h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {found.map((p) => (
              <li key={p._id}>
                <Link
                  href={patternHref(p.categorySlug!, p.productSlug!, p.code!)}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-gold-200 bg-white transition hover:border-gold-400"
                >
                  <CardPhotos
                    photos={(p.photos.length > 0 ? p.photos : [p.image]).filter((x): x is NonNullable<typeof x> => Boolean(x))}
                    alt={`Motif ${p.code} – ${p.name}`}
                    sizes="(min-width: 1024px) 300px, (min-width: 640px) 33vw, 50vw"
                    dimmed={p.availability === 'epuise'}
                  />
                  <div className="flex flex-1 flex-col p-3">
                    <p className="truncate text-xs uppercase tracking-wide text-brown-700/80">{p.productTitle}</p>
                    <p className="pattern-code text-base text-brown-900">{p.code}</p>
                    <p className="truncate text-sm text-brown-700">{p.name}</p>
                    {p.priceOverride != null && (
                      <p className="mt-auto pt-1 text-sm font-semibold text-ink-900">{formatPrice(p.priceOverride)}</p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

async function SearchContent({ searchParams }: Props) {
  const raw = (await searchParams).q
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? ''
  return (
    <>
      <SearchForm q={q} />
      {q ? (
        <Results q={q} />
      ) : (
        <p className="mt-6 text-sm text-brown-700">Astuce : tapez simplement le code noté en boutique, par exemple « M12 ».</p>
      )}
    </>
  )
}

export default function SearchPage(props: Props) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-6 lg:max-w-[100rem] lg:px-12 xl:px-20">
      <h1 className="font-serif text-4xl text-brown-900">Recherche</h1>
      <div className="mt-2 h-px w-16 bg-gold-400" aria-hidden />
      <Suspense fallback={<BrandLoader compact />}>
        <SearchContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  )
}
