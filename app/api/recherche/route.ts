import type { NextRequest } from 'next/server'
import { PER_UNIT_SHORT, getPriceLabel } from '@/lib/display'
import { formatPrice } from '@/lib/format'
import { patternHref } from '@/lib/routes'
import type { Unit } from '@/lib/types'
import { search } from '@/sanity/lib/data'

/**
 * Recherche instantanée (bloc sous l'en-tête) : résultats compacts en JSON.
 * GET /api/recherche?q=marbre
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (q.length < 2) return Response.json({ patterns: [], products: [] })
  const { patterns, products } = await search(q)

  return Response.json(
    {
      patterns: patterns
        .filter((p) => p.code && p.categorySlug && p.productSlug)
        .slice(0, 8)
        .map((p) => ({
          id: p._id,
          href: patternHref(p.categorySlug!, p.productSlug!, p.code!),
          kicker: p.productTitle,
          code: p.code,
          title: p.name,
          price: (p.priceOverride ?? p.basePrice ?? 0) > 0
            ? `${formatPrice(p.priceOverride ?? p.basePrice ?? 0)}${p.unit ? ` ${PER_UNIT_SHORT[p.unit as Unit]}` : ''}`
            : 'Prix sur demande',
          image: p.photos[0] ?? p.image,
        })),
      products: products.slice(0, 4).map((p) => {
        const priceTiers = p.priceTiers.flatMap((t) =>
          t.minQty != null && t.unitPrice != null ? [{ minQty: t.minQty, unitPrice: t.unitPrice }] : [],
        )
        const price = getPriceLabel({ unit: (p.unit ?? 'piece') as Unit, priceTiers, priceRange: p.priceRange })
        return {
          id: p._id,
          href: `/${p.categorySlug}/${p.slug}`,
          kicker: p.hasPatterns && p.patternCount > 0 ? `${p.patternCount} motifs` : 'Produit',
          code: null,
          title: p.title,
          price: price.main,
          image: p.mainImage,
        }
      }),
    },
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  )
}
