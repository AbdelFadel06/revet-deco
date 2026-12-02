import { CatalogCard } from '@/components/catalog/CatalogCard'
import Link from 'next/link'
import { PER_UNIT_SHORT, getPriceLabel } from '@/lib/display'
import type { PriceTier, Unit } from '@/lib/types'
import { SanityImage, type SanityImageData } from '@/components/ui/SanityImage'

export interface CategoryCardData {
  _id: string
  title: string | null
  slug: string | null
  description?: string | null
  image: SanityImageData | null
  productCount?: number
}

/** Carte catégorie : photo réelle, nom posé sur l'image, format peu haut. */
export function CategoryCard({
  category,
  priority,
  wideOnMobile = false,
}: {
  category: CategoryCardData
  priority?: boolean
  /** Sur mobile, occupe toute la largeur (grille de 2 avec 5 catégories). */
  wideOnMobile?: boolean
}) {
  return (
    <Link
      href={`/${category.slug}`}
      className={`rounded-2xl group relative block overflow-hidden bg-brown-900 ${
        wideOnMobile ? 'col-span-2 aspect-2/1 sm:col-span-1 sm:aspect-4/3' : 'aspect-4/3'
      }`}
    >
      <SanityImage
        image={category.image}
        alt=""
        sizes={wideOnMobile ? '(min-width: 1024px) 300px, (min-width: 640px) 33vw, 100vw' : '(min-width: 1024px) 300px, (min-width: 640px) 33vw, 50vw'}
        className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-[1.05]"
        priority={priority}
      />
      <div className="absolute inset-0 bg-linear-to-t from-ink-900/75 via-ink-900/10 to-transparent" />
      <h3 className="absolute inset-x-0 bottom-0 p-3 font-serif text-lg leading-tight text-white sm:text-xl">
        {category.title}
      </h3>
    </Link>
  )
}

export interface ProductCardData {
  _id: string
  title: string | null
  slug: string | null
  categorySlug: string | null
  unit: string | null
  priceTiers: { minQty: number | null; unitPrice: number | null }[]
  priceRange: { min?: number | null; max?: number | null } | null
  features: string[]
  mainImage: SanityImageData | null
  patternCount: number
  hasPatterns: boolean
}

export function toPricing(p: Pick<ProductCardData, 'unit' | 'priceTiers' | 'priceRange'>) {
  return {
    unit: (p.unit ?? 'piece') as Unit,
    priceTiers: p.priceTiers.filter((t): t is PriceTier => t.minQty != null && t.unitPrice != null),
    priceRange: p.priceRange,
  }
}

/**
 * Carte produit : photo, nom, prix. Toutes les cartes ont la même taille
 * (photo carrée, titre sur 2 lignes réservées). Les caractéristiques, l'unité
 * et les paliers sont sur la page produit.
 */
export function ProductCard({ product }: { product: ProductCardData }) {
  const price = getPriceLabel(toPricing(product))
  return (
    <CatalogCard
      href={`/${product.categorySlug}/${product.slug}`}
      photos={product.mainImage ? [product.mainImage] : []}
      alt={product.title ?? ''}
      kicker={product.hasPatterns && product.patternCount > 0 ? `${product.patternCount} motifs` : null}
      title={product.title ?? ''}
      price={price.main}
      priceSuffix={price.per ? PER_UNIT_SHORT[toPricing(product).unit] : null}
    />
  )
}
