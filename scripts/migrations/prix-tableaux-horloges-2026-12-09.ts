/**
 * Retours de la boutique du 2026-12-09 (après le nouveau catalogue) :
 *  - prix et formats : horloges 8 000 F ; faux carreaux 20 000 F le carton de 5 m² ;
 *    plancher 23 000 F le carton de 2,7 m² (emboîtement, non autocollant) ;
 *    ruban 2 cm × 50 m à 3 000 F ; sapins 1,50 m 15 000 F · 1,80 m 20 000 F · 2,10 m 27 000 F · 2,40 m 30 000 F ;
 *  - tous les tableaux dans un seul produit, filtre « Taille » (familles = formats) ;
 *  - horloges : photos élargies (fond prolongé) pour que les miroirs des extrémités restent visibles
 *    dans les cartes au format portrait ;
 *  - PP-637 : nouveau rendu ;
 *  - « Pourquoi nous choisir » : photo de la vitrine (IMG_4297).
 *
 *   npx tsx scripts/migrations/prix-tableaux-horloges-2026-12-09.ts "<dossier revet-deco>" "<dossier corrections>"
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'
import sharp from 'sharp'

config({ path: '.env.local' })

const [ROOT, FIXES] = process.argv.slice(2)
if (!ROOT || !FIXES) throw new Error('Indiquez le dossier revet-deco puis le dossier des corrections')

const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET,
  token: process.env.SANITY_API_WRITE_TOKEN,
  apiVersion: '2025-01-01',
  useCdn: false,
})
const ref = (_ref: string) => ({ _type: 'reference' as const, _ref })
const tiers = (...t: [number, number][]) => t.map(([minQty, unitPrice], i) => ({ _key: `t${i}`, _type: 'priceTier', minQty, unitPrice }))

function find(dir: string, name: string): string {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) {
      try {
        return find(p, name)
      } catch {}
    } else if (f.includes(name)) return p
  }
  throw new Error(`${name} introuvable`)
}

async function upload(buf: Buffer, filename: string) {
  const out = await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
  return (await client.assets.upload('image', out, { filename, contentType: 'image/jpeg' }))._id
}

/** Prolonge le fond (pixels du bord répétés) pour obtenir un format 4:5 sans rien couper. */
async function toPortrait(file: string) {
  const img = sharp(readFileSync(file)).rotate()
  const { width = 0, height = 0 } = await img.metadata()
  const target = Math.round((width * 5) / 4)
  const pad = Math.max(0, target - height)
  const top = Math.floor(pad / 2)
  const original = await img.toBuffer()
  // Bords répétés puis floutés (pas de traînées), photo d'origine reposée nette au centre.
  const background = await sharp(original).extend({ top, bottom: pad - top, extendWith: 'copy' }).blur(40).toBuffer()
  return sharp(background).composite([{ input: original, top, left: 0 }]).jpeg({ quality: 95 }).toBuffer()
}

const patternId = async (code: string) => {
  const id = await client.fetch<string | null>(`*[_type == "pattern" && code == $code][0]._id`, { code })
  if (!id) throw new Error(`Motif ${code} introuvable`)
  return id
}

async function main() {
  if (process.argv.includes('--horloges')) return clocks()
  // 1. Prix et formats
  await client.patch('product-horloge-miroirs').set({ priceTiers: tiers([1, 8000]) }).commit()
  await client
    .patch('demo-product-faux-carreaux-autocollants')
    .set({
      unit: 'paquet',
      dimensions: 'Carton de 5 m²',
      coveragePerUnit: 5,
      features: ['Carton de 5 m²', 'Autocollant', 'Effet marbre'],
      priceTiers: tiers([1, 20000]),
    })
    .commit()
  await client
    .patch('demo-product-plancher-a-clic')
    .set({
      unit: 'paquet',
      dimensions: 'Carton de 2,7 m²',
      coveragePerUnit: 2.7,
      features: ['Carton de 2,7 m²', 'Lames à emboîter', 'Non autocollant'],
      priceTiers: tiers([1, 23000]),
    })
    .commit()
  await client
    .patch('demo-product-ruban-decoratif-dore')
    .set({ unit: 'rouleau', dimensions: '2 cm × 50 m', features: ['2 cm × 50 m', 'Autocollant'], priceTiers: tiers([1, 3000]) })
    .commit()
  await client
    .patch('demo-product-sapin-de-noel')
    .set({ priceTiers: tiers([1, 15000]), priceRange: { min: 15000, max: 30000 } })
    .commit()
  for (const [code, price] of [['SN-943', 15000], ['SN-109', 20000], ['SN-152', 27000], ['SN-530', 30000]] as const)
    await client.patch(await patternId(code)).set({ priceOverride: price }).commit()
  console.log('✓ Prix et formats')

  // 2. Tableaux : un seul produit, une famille par format
  const TABLEAU = 'product-tableau-decoratif'
  await client.createOrReplace({
    _id: TABLEAU,
    _type: 'product',
    title: 'Tableaux décoratifs',
    slug: { _type: 'slug', current: 'tableaux-decoratifs' },
    category: ref('demo-category-deco'),
    unit: 'piece',
    hasPatterns: true,
    familyLabel: 'Taille',
    shortDescription: 'Tableaux encadrés pour habiller vos murs : abstraits, bois, portraits, citations…',
    features: ['Encadré'],
    priceTiers: [],
    priceRange: { min: 15000, max: 20000 },
    order: 20,
  })
  const sizes: { old: string; slug: string; title: string; price?: number; codes: string[] }[] = [
    { old: 'product-tableau-75x45', slug: 'grand-75x45', title: 'Grand · 75 × 45 cm', price: 20000, codes: ['TB-354', 'TB-927', 'TB-579'] },
    { old: 'product-tableau-60x35', slug: 'moyen-60x35', title: 'Moyen · 60 × 35 cm', price: 15000, codes: ['TB-493', 'TB-936', 'TB-446', 'TB-945', 'TB-588', 'TB-299'] },
    { old: 'product-tableau-moyen-citations', slug: 'citations-moyen', title: 'Citations · format moyen', codes: ['TB-706', 'TB-657', 'TB-781'] },
    { old: 'product-tableau-petit', slug: 'citations-petit', title: 'Citations · petit format', codes: ['TB-644', 'TB-870', 'TB-562'] },
  ]
  let mainImage: unknown
  for (const [order, s] of sizes.entries()) {
    const fam = `family-tableau-decoratif-${s.slug}`
    await client.createOrReplace({ _id: fam, _type: 'patternFamily', title: s.title, slug: { _type: 'slug', current: s.slug }, product: ref(TABLEAU), order })
    for (const code of s.codes) {
      const id = await patternId(code)
      const patch = client.patch(id).set({ product: ref(TABLEAU), family: ref(fam) })
      await (s.price ? patch.set({ priceOverride: s.price }) : patch.unset(['priceOverride'])).commit()
    }
    mainImage ??= await client.fetch(`*[_id == $id][0].mainImage`, { id: s.old })
    await client.delete(s.old)
  }
  if (mainImage) await client.patch(TABLEAU).set({ mainImage }).commit()
  console.log('✓ Tableaux regroupés')

  await clocks()
  await more()
}

async function clocks() {
  // Horloges : photos au format portrait, fond prolongé
  let first: string | undefined
  for (const [code, file] of [['HO-147', '4355'], ['HO-946', '4356'], ['HO-959', '4357'], ['HO-182', '4358']] as const) {
    const asset = await upload(await toPortrait(find(ROOT, file)), `${code.toLowerCase()}-1.jpg`)
    first ??= asset
    await client.patch(await patternId(code)).set({ photos: [{ _key: 'p0', _type: 'image', asset: ref(asset) }] }).commit()
  }
  await client.patch('product-horloge-miroirs').set({ mainImage: { _type: 'image', asset: ref(first!) } }).commit()
  console.log('✓ Horloges')
}

async function more() {

  // 4. PP-637 : nouveau rendu (la photo du rouleau reste en 2e)
  const pp = await client.fetch<{ _id: string; photos: { _key: string }[] }>(`*[_type == "pattern" && code == "PP-637"][0]{_id, photos}`)
  const render = await upload(readFileSync(join(FIXES, 'pp-637-rendu.jpg')), 'pp-637-1-lattes-creme-noir.jpg')
  await client.patch(pp._id).set({ photos: [{ _key: 'p0', _type: 'image', asset: ref(render) }, ...pp.photos.slice(1)] }).commit()
  console.log('✓ PP-637')

  // 5. Pourquoi nous choisir : photo de la vitrine
  const why = await upload(readFileSync(find(ROOT, '4297')), 'pourquoi-nous-choisir.jpg')
  await client.patch('siteSettings').set({ whyUsImage: { _type: 'image', asset: ref(why) } }).commit()
  console.log('✓ Pourquoi nous choisir')
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
