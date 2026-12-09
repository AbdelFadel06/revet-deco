/**
 * Corrections des intissés demandées par la boutique (2026-12-09), après l'import du catalogue :
 *  - IN-198, IN-222, IN-548, IN-915 (lames) sont en fait des papiers peints autocollants boisés :
 *    déplacés dans « Papier peint autocollant › Boisé » avec un nouveau code PP-.
 *  - IN-401 (Écorce graphite) : la photo du rouleau était la mauvaise, remplacée.
 *  - IN-909 (Vague sable) : ancien rendu retiré, nouveau rendu + photo du rouleau.
 *  - IN-438 « Fibre bleue » : son rendu bleu nuit garde le motif, renommé « Tissé bleu nuit » ;
 *    nouveau motif « Fibre bleu lagon » = nouveau rendu + photo du rouleau bleu lagon.
 *
 *   npx tsx scripts/migrations/intisse-corrections-2026-12-09.ts "<dossier des 4 images>" [--envoyer]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'
import sharp from 'sharp'

config({ path: '.env.local' })

const DIR = process.argv[2]
const SEND = process.argv.includes('--envoyer')
if (!DIR) throw new Error('Indiquez le dossier des images de correction')

const CODES_FILE = 'scripts/data/codes-2026-12-09.json'
const AUTOCOLLANT = 'demo-product-papier-peint-autocollant'
const BOISE = 'family-papier-peint-autocollant-boise'
const MOVED = ['IN-198', 'IN-222', 'IN-548', 'IN-915']

const ref = (_ref: string) => ({ _type: 'reference' as const, _ref })
type Photo = { _key: string; _type: 'image'; asset: { _ref: string } }
type Pattern = { _id: string; code: string; name: string; product: { _ref: string }; photos: Photo[]; isFeatured?: boolean }

async function main() {
  const client = createClient({
    projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
    token: process.env.SANITY_API_WRITE_TOKEN,
    apiVersion: '2025-01-01',
    useCdn: false,
  })
  const codes: Record<string, string> = JSON.parse(readFileSync(CODES_FILE, 'utf8'))
  const used = new Set(await client.fetch<string[]>(`*[_type == "pattern"].code`))
  const newCode = (prefix: string) => {
    let c: string
    do c = `${prefix}-${100 + Math.floor(Math.random() * 900)}`
    while (used.has(c))
    used.add(c)
    return c
  }
  const get = async (code: string) => {
    const p = await client.fetch<Pattern | null>(`*[_type == "pattern" && code == $code][0]`, { code })
    if (!p) throw new Error(`Motif ${code} introuvable`)
    return p
  }
  const upload = async (file: string, filename: string) => {
    const buf = await sharp(readFileSync(join(DIR, file))).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
    return (await client.assets.upload('image', buf, { filename, contentType: 'image/jpeg' }))._id
  }
  const photo = (asset: string, i: number): Photo => ({ _key: `p${i}`, _type: 'image', asset: ref(asset) })

  // Plan (contrôle)
  const moved = await Promise.all(MOVED.map(get))
  const plan = moved.map((p) => ({ p, code: newCode('PP') }))
  const lagonCode = newCode('IN')
  for (const { p, code } of plan) console.log(`${p.code} « ${p.name} » → ${code} (autocollant, Boisé)`)
  console.log('IN-401 : photo du rouleau remplacée')
  console.log('IN-909 : [nouveau rendu, photo du rouleau]')
  console.log(`IN-438 → « Tissé bleu nuit » (rendu seul) ; nouveau ${lagonCode} « Fibre bleu lagon »`)
  if (!SEND) return console.log('\nContrôle uniquement. Relancer avec --envoyer.')

  // 1. Lames → autocollant boisé
  for (const { p, code } of plan) {
    await client.createOrReplace({
      _id: `pattern-${code.toLowerCase()}`,
      _type: 'pattern',
      code,
      name: p.name,
      product: ref(AUTOCOLLANT),
      family: ref(BOISE),
      photos: p.photos,
      availability: 'disponible',
      isFeatured: Boolean(p.isFeatured),
    })
    await client.delete(p._id)
    delete codes[`demo-product-papier-peint-intisse|${p.name}`]
    codes[`${AUTOCOLLANT}|${p.name}`] = code
  }

  // 2. Écorce graphite : bonne photo du rouleau
  const ecorce = await get('IN-401')
  await client.patch(ecorce._id).set({ photos: [ecorce.photos[0], photo(await upload('ecorce-graphite-photo.jpg', 'in-401-2-ecorce-graphite.jpg'), 1)] }).commit()

  // 3. Vague sable : nouveau rendu + photo
  const vague = await get('IN-909')
  await client
    .patch(vague._id)
    .set({ photos: [photo(await upload('vague-sable-rendu.jpg', 'in-909-1-vague-sable.jpg'), 0), photo(await upload('vague-sable-photo.jpg', 'in-909-2-vague-sable.jpg'), 1)] })
    .commit()

  // 4. Fibre bleue → Tissé bleu nuit (rendu seul) + nouveau Fibre bleu lagon
  const fibre = await get('IN-438')
  const [nightRender, lagonPhoto] = fibre.photos
  await client.patch(fibre._id).set({ name: 'Tissé bleu nuit', photos: [nightRender] }).commit()
  await client.createOrReplace({
    _id: `pattern-${lagonCode.toLowerCase()}`,
    _type: 'pattern',
    code: lagonCode,
    name: 'Fibre bleu lagon',
    product: fibre.product,
    family: ref('family-papier-peint-intisse-uni-texture'),
    photos: [photo(await upload('fibre-bleu-lagon-rendu.jpg', `${lagonCode.toLowerCase()}-1-fibre-bleu-lagon.jpg`), 0), { ...lagonPhoto, _key: 'p1' }],
    availability: 'disponible',
    isFeatured: false,
  })
  delete codes['demo-product-papier-peint-intisse|Fibre bleue']
  codes['demo-product-papier-peint-intisse|Tissé bleu nuit'] = 'IN-438'
  codes['demo-product-papier-peint-intisse|Fibre bleu lagon'] = lagonCode

  writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2) + '\n')
  console.log('\n✓ Corrections appliquées.')
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
