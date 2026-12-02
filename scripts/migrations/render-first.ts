/**
 * Met la photo de mise en situation (pièce décorée) en 1re position et la photo
 * du motif seul en 2e, pour les cartes « 1 rendu + 1 motif » (décision du 2026-12-02).
 *
 *   npx tsx scripts/migrations/render-first.ts
 *
 * Repère : la photo du motif seul n'a pas de légende, la mise en situation en a une.
 * Idempotent : ne touche que les motifs dont la 1re photo est encore le motif seul.
 */
import { createClient } from '@sanity/client'
import { config } from 'dotenv'

config({ path: '.env.local' })

type Photo = { _key: string; caption?: string | null }

async function main() {
  const token = process.env.SANITY_API_WRITE_TOKEN
  if (!token) throw new Error('SANITY_API_WRITE_TOKEN manquant dans .env.local')
  const client = createClient({
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
    token,
    apiVersion: '2025-01-01',
    useCdn: false,
  })

  const rows = await client.fetch<{ _id: string; code: string; photos: Photo[] }[]>(
    `*[_type == "pattern" && !(_id in path("drafts.**")) && count(photos) > 1]{ _id, code, photos }`,
  )
  const tx = client.transaction()
  const moved: string[] = []
  for (const r of rows) {
    const [first, ...rest] = r.photos
    const scene = rest.findIndex((p) => Boolean(p.caption))
    if (first.caption || scene === -1) continue // déjà dans le bon ordre
    const sceneKey = rest[scene]._key
    const ordered = [rest[scene], first, ...rest.filter((p) => p._key !== sceneKey)]
    tx.patch(r._id, (p) => p.set({ photos: ordered }))
    moved.push(r.code)
  }
  if (moved.length === 0) return console.log('Rien à faire : les mises en situation sont déjà en premier.')
  await tx.commit()
  console.log(`✓ Mise en situation en premier : ${moved.join(', ')}`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
