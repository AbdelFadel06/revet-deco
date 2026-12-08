/**
 * ⚠️ MIS DE CÔTÉ le 2026-12-08 : la boutique fournit désormais ses rendus (IA) avec
 * la photo réelle de chaque motif. Ne plus lancer ce script (il recréerait des rendus).
 *
 * Rendus « mise en situation » pour tous les motifs muraux : chaque motif est posé
 * sur le mur d'une pièce décorée (media-source/pieces, générées une fois par IA),
 * puis le rendu devient la 1re photo du motif (le motif seul passe en 2e).
 *
 *   npx tsx scripts/media/rendus-motifs.ts            # génère les images (contrôle)
 *   npx tsx scripts/media/rendus-motifs.ts --envoyer  # génère puis envoie dans Sanity
 *   … --code PP-M01                                   # un seul motif
 *   … --refaire                                       # régénère aussi les rendus existants
 *
 * Idempotent : un motif qui a déjà une mise en situation en 1re photo (rendu ou
 * photo de pose légendée) est ignoré.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'

config({ path: '.env.local' })

const ROOT = 'media-source'
const SEND = process.argv.includes('--envoyer')
/** Refait aussi les rendus déjà générés (photo clé « rendu »), pas les vraies photos de pose. */
const REDO = process.argv.includes('--refaire')
const ONLY = process.argv.includes('--code') ? process.argv[process.argv.indexOf('--code') + 1] : null

type Room = 'chambre' | 'salon' | 'couloir' | 'salle-a-manger'

/** Pièces par famille de motifs (le style de la pièce va avec le motif) ; on alterne. */
/** Pièces validées par la boutique (2026-12-03) : chambre et salon, en alternance. */
const ROOMS_BY_FAMILY: Record<string, Room[]> = {}
const DEFAULT_ROOMS: Room[] = ['chambre', 'salon']

/** Marbres « en une pièce » (pas de répétition visible), sauf motifs géométriques. */
const COVER_FAMILIES = new Set(['marbre', 'marbre-fluide', 'boise'])
/** Textures unies : centre de la photo, répété en miroir (raccords invisibles). */
const MIRROR_FAMILIES = new Set(['uni-texture'])
/** Motifs dessinés : répétés tels quels (le miroir déformerait le dessin), bords recadrés. */
const CROP_FAMILIES = new Set(['floral', 'geometrique-lames'])
const REPEAT_CODES = new Set<string>()
/** Photos de motif en gros plan (flou, éclairage inégal) : une seule pièce, sinon quadrillage. */
const COVER_CODES = new Set<string>()
/** Largeur réelle d'une répétition du motif (m) : lé de 60 cm par défaut. */
const TILE_BY_FAMILY: Record<string, number> = { relief: 0.5 }

type Photo = { _key: string; _type: string; caption?: string | null; isRender?: boolean | null; asset?: { _ref: string } }
type Row = { _id: string; code: string; family: string | null; photos: Photo[]; swatch: string | null }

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

  const rows = await client.fetch<Row[]>(
    `*[_type == "pattern" && !(_id in path("drafts.**")) && product->category->slug.current == "revetement-mural"
      && product->slug.current in ["papier-peint-autocollant", "papier-peint-intisse"]]
      | order(code asc){
        _id, code, "family": family->slug.current, photos,
        "swatch": photos[!defined(caption) && isRender != true][0].asset->url
      }`,
  )
  mkdirSync(join(ROOT, 'motifs'), { recursive: true })
  mkdirSync(join(ROOT, 'rendus'), { recursive: true })

  const used: Record<string, number> = {}
  let done = 0
  for (const r of rows) {
    if (ONLY && r.code !== ONLY) continue
    const first = r.photos?.[0]
    if (!first || first.caption) continue // vraie photo de pose : on n'y touche pas
    if (first.isRender && !(REDO && first._key === 'rendu')) continue // rendu déjà fait
    if (!r.swatch) {
      console.warn(`  ⚠ ${r.code} : pas de photo du motif seul`)
      continue
    }
    const fam = r.family ?? ''
    const rooms = ROOMS_BY_FAMILY[fam] ?? DEFAULT_ROOMS
    const room = rooms[(used[fam] = (used[fam] ?? -1) + 1) % rooms.length]
    const mode =
      COVER_CODES.has(r.code) || (COVER_FAMILIES.has(fam) && !REPEAT_CODES.has(r.code)) ? 'couvrir' : 'repeter'

    const swatch = join(ROOT, 'motifs', `${r.code}.jpg`)
    if (!existsSync(swatch)) {
      const res = await fetch(`${r.swatch}?w=1400&fm=jpg&q=92`)
      writeFileSync(swatch, Buffer.from(await res.arrayBuffer()))
    }
    const out = join(ROOT, 'rendus', `${room}-${r.code}.jpg`)
    execFileSync('python3', [
      '-I', 'scripts/media/poser-motif.py',
      join(ROOT, 'pieces', `${room}.png`), swatch, out,
      '--mode', mode, '--le', String(TILE_BY_FAMILY[fam] ?? 0.6),
      ...(MIRROR_FAMILIES.has(fam) ? ['--miroir', '--recadrage', '0.12'] : []),
      ...(CROP_FAMILIES.has(fam) ? ['--recadrage', '0.08'] : []),
    ], { stdio: 'inherit' })

    if (SEND) {
      const asset = await client.assets.upload('image', readFileSync(out), {
        filename: `rendu-${room}-${r.code.toLowerCase()}.jpg`,
        contentType: 'image/jpeg',
      })
      const rendu: Photo = { _key: 'rendu', _type: 'image', isRender: true, asset: { _ref: asset._id } }
      await client
        .patch(r._id)
        .set({ photos: [rendu, ...r.photos.filter((p) => p._key !== 'rendu')] })
        .commit()
      console.log(`  ✓ ${r.code} → ${room} (envoyé)`)
    }
    done++
  }
  console.log(`${done} rendu(s) ${SEND ? 'générés et envoyés' : 'générés (contrôle, rien envoyé)'}.`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
