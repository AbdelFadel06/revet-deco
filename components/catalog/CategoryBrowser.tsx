'use client'

import Link from 'next/link'
import { useCallback, useMemo, useState } from 'react'
import type { SanityImageData } from '@/components/ui/SanityImage'
import { useUrlState } from '@/components/ui/useUrlState'
import { getPriceLabel } from '@/lib/display'
import { priceOrAsk } from '@/lib/format'
import { getTierPrice } from '@/lib/pricing'
import type { PriceTier, Unit } from '@/lib/types'
import { AvailabilityBadge, FeatureChips } from './badges'
import { CatalogCard } from '@/components/catalog/CatalogCard'
import { PER_UNIT_SHORT } from '@/lib/display'
import { FilterSelect } from '@/components/ui/FilterSelect'
import { PatternSheet, type BrowserPattern } from './PatternBrowser'
import { usePatternRoute } from './pattern/usePatternRoute'

export interface CategoryProduct {
  id: string
  slug: string
  href: string
  title: string
  unit: Unit
  priceTiers: PriceTier[]
  priceRange: { min?: number | null; max?: number | null } | null
  features: string[]
  hasPatterns: boolean
  familyLabel: string
  image: SanityImageData | null
  patterns: (BrowserPattern & { familyTitle: string | null })[]
}

type Item =
  | { kind: 'pattern'; key: string; product: CategoryProduct; pattern: CategoryProduct['patterns'][number] }
  | { kind: 'product'; key: string; product: CategoryProduct }

const PAGE_SIZE = 24 // multiple de 2 (mobile), 3 (tablette) et 4 (ordinateur)
const ALL = 'tous'

/**
 * Tout le contenu d'une catégorie sur une seule page : chaque motif de chaque
 * produit, plus les produits sans motifs. Filtres par produit (puis par
 * famille), chargement progressif, et fenêtre du motif directement ici :
 * on peut ajouter au panier sans passer par la page produit.
 * État dans l'URL : ?produit=…&famille=…#CODE (liens partageables).
 */
export function CategoryBrowser({ products, categoryPath }: { products: CategoryProduct[]; categoryPath: string }) {
  const { search, update } = useUrlState()

  const requestedProduct = search.get('produit')
  const activeProduct = products.find((p) => p.slug === requestedProduct) ?? null

  const families = useMemo(() => {
    if (!activeProduct) return []
    const map = new Map<string, { slug: string; title: string; count: number }>()
    for (const p of activeProduct.patterns) {
      if (!p.familySlug) continue
      const f = map.get(p.familySlug) ?? { slug: p.familySlug, title: p.familyTitle ?? p.familySlug, count: 0 }
      f.count++
      map.set(p.familySlug, f)
    }
    return [...map.values()]
  }, [activeProduct])
  const requestedFamily = search.get('famille')
  const activeFamily = families.some((f) => f.slug === requestedFamily) ? requestedFamily : null

  const allItems = useMemo<Item[]>(
    () =>
      products.flatMap((product): Item[] =>
        product.hasPatterns && product.patterns.length > 0
          ? product.patterns.map((pattern) => ({ kind: 'pattern', key: pattern._id, product, pattern }))
          : [{ kind: 'product', key: product.id, product }],
      ),
    [products],
  )

  const items = allItems.filter(
    (it) =>
      (!activeProduct || it.product.id === activeProduct.id) &&
      (!activeFamily || (it.kind === 'pattern' && it.pattern.familySlug === activeFamily)),
  )

  // Chargement progressif, remis à zéro à chaque changement de filtre.
  const filterKey = `${activeProduct?.id ?? ALL}/${activeFamily ?? ALL}`
  const [paging, setPaging] = useState({ key: filterKey, visible: PAGE_SIZE })
  const visible = paging.key === filterKey ? paging.visible : PAGE_SIZE

  // Motif ouvert = adresse de sa page (/categorie/produit/CODE), cherché dans toute la catégorie.
  const productOfCode = useMemo(() => {
    const map = new Map<string, CategoryProduct>()
    for (const product of products) for (const p of product.patterns) map.set(p.code, product)
    return map
  }, [products])
  const codes = useMemo(() => [...productOfCode.keys()], [productOfCode])
  const hrefOf = useCallback(
    (code: string) => `${productOfCode.get(code)?.href ?? categoryPath}/${encodeURIComponent(code)}`,
    [productOfCode, categoryPath],
  )
  const { selectedCode, open, close } = usePatternRoute(codes, hrefOf)
  const selectedProduct = selectedCode ? productOfCode.get(selectedCode) : undefined
  const selected =
    selectedCode && selectedProduct
      ? { product: selectedProduct, pattern: selectedProduct.patterns.find((p) => p.code === selectedCode)! }
      : null

  const chooseProduct = (slug: string | null) => update({ params: { produit: slug, famille: null } })
  const chooseFamily = (slug: string | null) => update({ params: { famille: slug } })

  const countOf = (p: CategoryProduct) => (p.hasPatterns && p.patterns.length > 0 ? p.patterns.length : 1)

  return (
    <section aria-label="Produits et motifs">
      {/* Filtres en listes déroulantes : produit, puis famille du produit choisi */}
      <div className="flex items-center justify-between gap-3 border-y border-gold-200 py-5">
        <FilterSelect
          label="Filtrer"
          className="min-w-0 max-w-[55%] sm:max-w-sm"
          value={activeProduct?.slug ?? ''}
          onChange={(v) => chooseProduct(v || null)}
          options={[
            { value: '', label: 'Tout', count: allItems.length },
            ...products.map((p) => ({ value: p.slug, label: p.title, count: countOf(p) })),
          ]}
        />
        {families.length > 1 && (
          <FilterSelect
            label={activeProduct?.familyLabel ?? 'Famille'}
            variant="outline"
            className="min-w-0 flex-1 sm:max-w-xs sm:flex-none"
            value={activeFamily ?? ''}
            onChange={(v) => chooseFamily(v || null)}
            options={[{ value: '', label: 'Toutes' }, ...families.map((f) => ({ value: f.slug, label: f.title, count: f.count }))]}
          />
        )}
      </div>

      {/* Rappel du produit choisi : prix, caractéristiques, fiche complète */}
      {activeProduct && <ProductSummary product={activeProduct} />}

      <p className="mt-5 text-sm text-brown-700" aria-live="polite">
        {items.length} {items.length > 1 ? 'résultats' : 'résultat'}
      </p>

      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4">
        {items.slice(0, visible).map((it) => (
          <li key={it.key} id={it.kind === 'pattern' ? it.pattern.code : undefined}>
            {it.kind === 'pattern' ? (
              <PatternTile item={it} showProduct={!activeProduct} href={hrefOf(it.pattern.code)} onOpen={() => open(it.pattern.code)} />
            ) : (
              <ProductTile product={it.product} />
            )}
          </li>
        ))}
      </ul>

      {visible < items.length && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setPaging({ key: filterKey, visible: visible + PAGE_SIZE })}
            className="rounded-xl inline-flex min-h-11 items-center border border-brown-900 px-6 text-sm font-semibold text-brown-900 transition hover:bg-brown-900 hover:text-gold-200"
          >
            Voir plus ({items.length - visible})
          </button>
        </div>
      )}

      {selected && (
        <PatternSheet
          key={selected.pattern.code}
          product={{
            id: selected.product.id,
            title: selected.product.title,
            unit: selected.product.unit,
            priceTiers: selected.product.priceTiers,
            features: selected.product.features,
          }}
          pattern={selected.pattern}
          href={hrefOf(selected.pattern.code)}
          onClose={close}
        />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------

function ProductSummary({ product }: { product: CategoryProduct }) {
  const price = getPriceLabel({ unit: product.unit, priceTiers: product.priceTiers, priceRange: product.priceRange })
  return (
    <div className="flex flex-col gap-3 border-b border-gold-200 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-2">
        <p className="text-ink-900">
          <span className="font-semibold">{price.main}</span> <span className="text-brown-700">{price.per}</span>
          {price.tierHint && <span className="ml-2 text-sm font-medium text-status-ok">· {price.tierHint}</span>}
        </p>
        <FeatureChips features={product.features} />
      </div>
      <Link href={product.href} className="shrink-0 text-sm font-semibold text-brown-900 underline underline-offset-4">
        Fiche complète →
      </Link>
    </div>
  )
}

function PatternTile({
  item,
  showProduct,
  href,
  onOpen,
}: {
  item: Extract<Item, { kind: 'pattern' }>
  showProduct: boolean
  href: string
  onOpen: () => void
}) {
  const { pattern: p, product } = item
  const price = p.priceOverride ?? getTierPrice(product.priceTiers, 1)
  return (
    <CatalogCard
      href={href}
      onClick={(e) => {
        e.preventDefault()
        onOpen()
      }}
      photos={(p.photos.length > 0 ? p.photos : [p.image]).filter((x): x is NonNullable<typeof x> => Boolean(x))}
      alt={`Motif ${p.code} – ${p.name}`}
      kicker={showProduct ? product.title : product.title}
      code={p.code}
      title={p.name}
      price={priceOrAsk(price)}
      priceSuffix={price > 0 ? PER_UNIT_SHORT[product.unit] : null}
      badge={<AvailabilityBadge availability={p.availability} />}
      dimmed={p.availability === 'epuise'}
    />
  )
}

function ProductTile({ product }: { product: CategoryProduct }) {
  const price = getPriceLabel({ unit: product.unit, priceTiers: product.priceTiers, priceRange: product.priceRange })
  return (
    <CatalogCard
      href={product.href}
      photos={product.image ? [product.image] : []}
      alt={product.title}
      kicker="Produit"
      title={product.title}
      price={price.main}
      priceSuffix={price.per ? PER_UNIT_SHORT[product.unit] : null}
    />
  )
}

