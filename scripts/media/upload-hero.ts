/**
 * Carrousel d'accueil (hero) → Sanity : remplace `siteSettings.heroSlides`.
 *
 *   ./media-source/encode-hero.sh   (d'abord : découpe, HDR → SDR, AV1 + H.264 + image d'attente)
 *   npm run media:hero
 *
 * Ne touche à rien d'autre dans les Réglages du site.
 * Idempotent : Sanity déduplique les fichiers identiques.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'

config({ path: '.env.local' })

const DIR = 'media-source/optimise/hero'

/** Ordre du carrousel = ordre de ce tableau. */
const HERO_CLIPS = [
  { file: 'boutique-panneaux-3d', caption: 'Panneaux 3D & lames', alt: 'Mur de la boutique couvert de panneaux 3D dorés, hexagonaux et moulurés' },
  { file: 'boutique-marbre', caption: 'Rouleaux effet marbre', alt: 'Présentoirs de rouleaux effet marbre devant des arches blanches' },
  { file: 'boutique-reliefs', caption: 'Panneaux en relief', alt: 'Panneaux muraux en relief et effet pierre exposés en boutique' },
  { file: 'boutique-accueil', caption: 'Notre nouvelle boutique', alt: 'Accueil de la nouvelle boutique Revêt & Déco, l’équipe salue derrière le comptoir' },
]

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
  const ref = (_ref: string) => ({ _type: 'reference' as const, _ref })
  const upload = async (kind: 'file' | 'image', path: string, contentType: string) => {
    const asset = await client.assets.upload(kind, await readFile(path), { filename: path.split('/').pop(), contentType })
    process.stdout.write('.')
    return asset._id
  }

  const slides: Record<string, unknown>[] = []
  for (const clip of HERO_CLIPS) {
    const base = join(DIR, clip.file)
    const mp4 = await upload('file', `${base}.h264.mp4`, 'video/mp4')
    const av1 = await upload('file', `${base}.av1.mp4`, 'video/mp4')
    const poster = await upload('image', `${base}.poster.jpg`, 'image/jpeg')
    slides.push({
      _key: clip.file,
      _type: 'heroVideo',
      mp4: { _type: 'file', asset: ref(mp4) },
      av1: { _type: 'file', asset: ref(av1) },
      poster: { _type: 'image', asset: ref(poster) },
      caption: clip.caption,
      alt: clip.alt,
    })
    console.log(` ${clip.file}`)
  }

  await client.patch('siteSettings').set({ heroSlides: slides }).commit()
  console.log(`✓ Carrousel remplacé : ${slides.length} clips.`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
