/**
 * Carrousel d'accueil (hero) → Sanity : remplace `siteSettings.heroSlides`.
 *
 *   ./media-source/encode-hero.sh   (d'abord : découpe, HDR → SDR, AV1 + H.264 + image d'attente)
 *   npm run media:hero
 *
 * Ne touche à rien d'autre dans les Réglages du site.
 * Idempotent : Sanity déduplique les fichiers identiques.
 */
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'

config({ path: '.env.local' })

const DIR = 'media-source/optimise/hero'

/** Ordre du carrousel = ordre de ce tableau (H.264 seul si aucun fichier AV1). */
const HERO_CLIPS = [
  // Clips de la vidéo du showroom (2026-11-30), sans le début CapCut ni la vitrine finale.
  { file: 'showroom-panneaux', caption: 'Panneaux muraux', alt: 'Mur du showroom couvert de panneaux 3D, rouleaux de papier peint au premier plan' },
  { file: 'showroom-papiers-peints', caption: 'Papiers peints', alt: 'Présentoirs de papiers peints aux motifs variés dans le showroom' },
  { file: 'showroom-rouleaux', caption: 'Rouleaux effet marbre', alt: 'Vue large du showroom avec des rangées de rouleaux effet marbre' },
]

/** AV1 envoyé seulement s'il fait gagner au moins 15 % sur le H.264. */
const AV1_MIN_GAIN = 0.85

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
    const [h264Size, av1Size] = await Promise.all([stat(`${base}.h264.mp4`), stat(`${base}.av1.mp4`).catch(() => null)])
    const av1 =
      av1Size && av1Size.size <= h264Size.size * AV1_MIN_GAIN ? await upload('file', `${base}.av1.mp4`, 'video/mp4') : null
    const poster = await upload('image', `${base}.poster.jpg`, 'image/jpeg')
    slides.push({
      _key: clip.file,
      _type: 'heroVideo',
      mp4: { _type: 'file', asset: ref(mp4) },
      ...(av1 ? { av1: { _type: 'file', asset: ref(av1) } } : {}),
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
