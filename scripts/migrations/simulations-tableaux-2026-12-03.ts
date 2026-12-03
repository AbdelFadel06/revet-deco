/**
 * Choix de la boutique (2026-12-03) :
 * - simulations (photo « rendu ») retirées, sauf boisés PP-20/26/32/33/34 et
 *   intissés IN-01/03/04/05/06/07 ; la vraie photo du rouleau reste ;
 * - tableaux : un seul format par tableau (grand : TB75-05 Grind, TB75-07 Portrait
 *   encre ; moyen : TB60 pour les autres), doublons supprimés.
 *
 *   npx tsx scripts/migrations/simulations-tableaux-2026-12-03.ts
 * Idempotent.
 */
import { createClient } from '@sanity/client'
import { config } from 'dotenv'

config({ path: '.env.local' })

const KEEP_RENDER = new Set(['PP-20', 'PP-26', 'PP-32', 'PP-33', 'PP-34', 'IN-01', 'IN-03', 'IN-04', 'IN-05', 'IN-06', 'IN-07'])
const LARGE = new Set(['05', '07'])

async function main() {
  const client = createClient({
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
    token: process.env.SANITY_API_WRITE_TOKEN,
    apiVersion: '2025-01-01',
    useCdn: false,
  })

  // 1. Simulations.
  const rows = await client.fetch<{ _id: string; code: string; photos: { _key: string }[] }[]>(
    `*[_type == "pattern" && !(_id in path("drafts.**")) && product->slug.current in ["papier-peint-autocollant", "papier-peint-intisse"] && photos[0]._key == "rendu"]{ _id, code, photos }`,
  )
  const tx = client.transaction()
  const removed: string[] = []
  for (const r of rows) {
    if (KEEP_RENDER.has(r.code)) continue
    tx.patch(r._id, (p) => p.set({ photos: r.photos.filter((ph) => ph._key !== 'rendu') }))
    removed.push(r.code)
  }
  if (removed.length) await tx.commit()
  console.log(`✓ Simulation retirée : ${removed.length} motifs ; gardée : ${rows.length - removed.length}`)

  // 2. Tableaux : un seul format chacun.
  const doubles = await client.fetch<{ _id: string; code: string }[]>(
    `*[_type == "pattern" && product._ref in ["product-tableau-75x45", "product-tableau-60x35"]]{ _id, code }`,
  )
  const drop = doubles.filter(({ code }) => {
    const [prefix, n] = code.split('-')
    return prefix === 'TB75' ? !LARGE.has(n) : LARGE.has(n)
  })
  if (drop.length) {
    const t2 = client.transaction()
    for (const d of drop) t2.delete(d._id)
    await t2.commit()
  }
  console.log(`✓ Tableaux : ${drop.length} doublons supprimés (${drop.map((d) => d.code).join(' ')})`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
