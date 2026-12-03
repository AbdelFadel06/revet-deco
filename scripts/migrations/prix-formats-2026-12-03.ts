/**
 * Prix et formats donnés par la boutique le 2026-12-03, et tableaux en 2 produits.
 *
 *   npx tsx scripts/migrations/prix-formats-2026-12-03.ts
 *
 * - Intissé : 53 cm × 10 m, 8 000 F (fourchette 4 000 – 8 000 F, à ajuster par motif).
 * - Autocollant : 60 cm × 5 m, autocollant, imperméable, 2 500 F puis 2 000 F dès 6.
 * - Panneau 3D : autocollant épais, 60 cm × 3 m, 9 000 F.
 * - Tableaux : « Tableau 75 × 45 cm » (20 000 F, codes TB75-xx) et
 *   « Tableau 60 × 35 cm » (15 000 F, codes TB60-xx), mêmes photos.
 *   L'ancien produit « Tableaux décoratifs » (codes TB-xx) est supprimé.
 * Idempotent.
 */
import { createClient } from '@sanity/client'
import { config } from 'dotenv'

config({ path: '.env.local' })

const tier = (minQty: number, unitPrice: number) => ({ _key: `t${minQty}`, _type: 'priceTier', minQty, unitPrice })

async function main() {
  const client = createClient({
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
    token: process.env.SANITY_API_WRITE_TOKEN,
    apiVersion: '2025-01-01',
    useCdn: false,
  })
  const ref = (_ref: string) => ({ _type: 'reference' as const, _ref })

  // 1. Papiers peints : prix, formats, caractéristiques, calculateur.
  await client
    .transaction()
    .patch('demo-product-papier-peint-intisse', (p) =>
      p.set({
        unit: 'rouleau',
        dimensions: '53 cm × 10 m',
        features: ['53 cm × 10 m (5,3 m²)', 'Intissé (non autocollant)'],
        priceTiers: [tier(1, 8000)],
        priceRange: { min: 4000, max: 8000 },
        coveragePerUnit: 5.3,
      }),
    )
    .patch('demo-product-papier-peint-autocollant', (p) =>
      p.set({
        unit: 'rouleau',
        dimensions: '60 cm × 5 m',
        features: ['60 cm × 5 m (3 m²)', 'Autocollant', 'Imperméable'],
        priceTiers: [tier(1, 2500), tier(6, 2000)],
        coveragePerUnit: 3,
      }),
    )
    .patch('demo-product-panneau-3d', (p) =>
      p
        .set({
          unit: 'rouleau',
          dimensions: '60 cm × 3 m',
          features: ['60 cm × 3 m (1,8 m²)', 'Autocollant épais', 'Effet 3D'],
          priceTiers: [tier(1, 9000)],
          coveragePerUnit: 1.8,
        })
        .unset(['priceRange']),
    )
    .commit()
  console.log('✓ Prix et formats : intissé, autocollant, panneau 3D')

  // 2. Tableaux : deux produits (tailles), motifs copiés avec les mêmes photos.
  const old = await client.fetch<{ code: string; name: string; photos: unknown[]; isFeatured?: boolean }[]>(
    `*[_type == "pattern" && product._ref == "product-tableau-decoratif"] | order(code asc){ code, name, photos, isFeatured }`,
  )
  const sizes = [
    { id: 'product-tableau-75x45', slug: 'tableau-75x45', title: 'Tableau 75 × 45 cm', prefix: 'TB75', price: 20000, dim: '75 × 45 cm', order: 20 },
    { id: 'product-tableau-60x35', slug: 'tableau-60x35', title: 'Tableau 60 × 35 cm', prefix: 'TB60', price: 15000, dim: '60 × 35 cm', order: 21 },
  ]
  for (const s of sizes) {
    await client.createOrReplace({
      _id: s.id,
      _type: 'product',
      title: s.title,
      slug: { _type: 'slug', current: s.slug },
      category: ref('demo-category-deco'),
      unit: 'piece',
      hasPatterns: true,
      dimensions: s.dim,
      features: [s.dim, 'Encadré'],
      shortDescription: `Tableaux décoratifs encadrés, format ${s.dim}.`,
      priceTiers: [tier(1, s.price)],
      availability: 'disponible',
      order: s.order,
    })
    for (const p of old) {
      const n = p.code.replace(/^TB-/, '')
      const code = `${s.prefix}-${n}`
      await client.createOrReplace({
        _id: `pattern-${code.toLowerCase()}`,
        _type: 'pattern',
        code,
        name: p.name,
        product: ref(s.id),
        photos: p.photos,
        availability: 'disponible',
        isFeatured: false,
      })
    }
    console.log(`✓ ${s.title} : ${old.length} tableaux (${s.prefix}-xx), ${s.price} F`)
  }

  // 3. Suppression de l'ancien produit unique et de ses motifs TB-xx.
  if (old.length) {
    const ids = await client.fetch<string[]>(`*[_type == "pattern" && product._ref == "product-tableau-decoratif"]._id`)
    const tx = client.transaction()
    for (const id of ids) tx.delete(id)
    await tx.commit()
  }
  const exists = await client.fetch<string | null>(`*[_id == "product-tableau-decoratif"][0]._id`)
  if (exists) await client.delete('product-tableau-decoratif')
  console.log('✓ Ancien produit « Tableaux décoratifs » supprimé')
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
