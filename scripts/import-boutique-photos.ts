/**
 * Import des vraies photos de la boutique (dossier « Revêt Déco », 2026-12-03) :
 * remplace les motifs de démonstration du papier peint autocollant, de l'intissé
 * et du panneau 3D, et crée le produit « Tableaux décoratifs » dans Déco.
 *
 *   npx tsx scripts/import-boutique-photos.ts "<dossier Revêt Déco>"            # contrôle (rien n'est écrit)
 *   npx tsx scripts/import-boutique-photos.ts "<dossier Revêt Déco>" --envoyer  # import réel
 *
 * Code motif = préfixe produit + numéro du fichier (« 45-marbre-blanc-noir.jpg » → PP-45).
 * Nom = nom du fichier, accents rétablis. Famille = sous-dossier, ou mot-clé pour
 * l'intissé et le panneau 3D. Idempotent (IDs fixes : pattern-<code>, family-<produit>-<famille>).
 * Les prix restent ceux du produit (modifiables dans le Studio).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'
import sharp from 'sharp'

config({ path: '.env.local' })

const ROOT = process.argv[2]
const SEND = process.argv.includes('--envoyer')
if (!ROOT) throw new Error('Indiquez le dossier « Revêt Déco »')

/** Accents absents des noms de fichiers. */
const ACCENTS: Record<string, string> = {
  ceruse: 'cérusé', ecorce: 'écorce', tisse: 'tissé', craquele: 'craquelé', geometrique: 'géométrique',
  nacre: 'nacré', chene: 'chêne', rainures: 'rainuré', creme: 'crème', fluide: 'fluide', bleute: 'bleuté',
  beton: 'béton', noeuds: 'nœuds', 'vert-de-gris': 'vert-de-gris', abstrait: 'abstrait', geometrique_: 'géométrique',
}

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

function prettyName(file: string): string {
  const words = basename(file, '.jpg').replace(/^\d+-/, '').split('-')
  const out = words.map((w) => ACCENTS[w] ?? w).join(' ')
  return capitalize(out)
}

type Fam = { slug: string; title: string }
type Item = { file: string; code: string; name: string; product: string; family: Fam | null }

const intisseFamily = (n: string): Fam =>
  /marbre|fluide|veines|craquele/.test(n)
    ? { slug: 'marbre-fluide', title: 'Marbre & fluide' }
    : /pivoine|plume|arum/.test(n)
      ? { slug: 'floral', title: 'Floral' }
      : /geometrique|lames|cercles/.test(n)
        ? { slug: 'geometrique-lames', title: 'Géométrique & lames' }
        : { slug: 'uni-texture', title: 'Uni & texturé' }

const panneauFamily = (n: string): Fam =>
  /chevron/.test(n)
    ? { slug: 'chevron', title: 'Chevron rainuré' }
    : /marbre/.test(n)
      ? { slug: 'marbre', title: 'Marbre rainuré' }
      : { slug: 'bois', title: 'Bois rainuré' }

const AUTOCOLLANT_FAMILIES: Record<string, Fam> = {
  boisee: { slug: 'boise', title: 'Boisé' },
  'effet-tasseau': { slug: 'effet-tasseau', title: 'Effet tasseau' },
  marbre: { slug: 'marbre', title: 'Marbre' },
}

const jpgs = (dir: string) =>
  readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.jpg'))
    .sort()
    .map((f) => join(dir, f))
const num = (f: string) => basename(f).match(/^(\d+)/)?.[1] ?? '00'

function collect(): Item[] {
  const items: Item[] = []
  const pp = join(ROOT, 'Papier peint')
  const auto = join(pp, 'autocollant-2500')
  for (const sub of readdirSync(auto).filter((d) => statSync(join(auto, d)).isDirectory())) {
    for (const f of jpgs(join(auto, sub)))
      items.push({ file: f, code: `PP-${num(f)}`, name: prettyName(f), product: 'demo-product-papier-peint-autocollant', family: AUTOCOLLANT_FAMILIES[sub] ?? null })
  }
  for (const f of jpgs(join(pp, 'intissee')))
    items.push({ file: f, code: `IN-${num(f)}`, name: prettyName(f), product: 'demo-product-papier-peint-intisse', family: intisseFamily(basename(f)) })
  for (const f of jpgs(join(pp, 'panneau 3d')))
    items.push({ file: f, code: `P3D-${num(f)}`, name: prettyName(f), product: 'demo-product-panneau-3d', family: panneauFamily(basename(f)) })
  for (const f of jpgs(join(ROOT, 'Tableau')))
    items.push({ file: f, code: `TB-${num(f)}`, name: capitalize(prettyName(f).replace(/^Tableau /, '')), product: 'product-tableau-decoratif', family: null })
  return items
}

/** Motifs mis en avant sur l'accueil (« Motifs coup de cœur »). */
const FEATURED = new Set(['PP-45', 'PP-43', 'PP-21', 'PP-36', 'IN-11', 'IN-10', 'P3D-50', 'PP-51'])

async function main() {
  const items = collect()
  const counts = items.reduce<Record<string, number>>((a, i) => ((a[i.product] = (a[i.product] ?? 0) + 1), a), {})
  console.log(`${items.length} photos :`, counts)
  for (const i of items) console.log(`  ${i.code.padEnd(7)} ${i.name.padEnd(32)} ${i.family?.title ?? '-'}`)
  if (!SEND) return console.log('\nContrôle uniquement. Relancer avec --envoyer pour importer.')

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

  // 1. Produit « Tableaux décoratifs » (Déco), sans prix pour l'instant.
  await client.createIfNotExists({
    _id: 'product-tableau-decoratif',
    _type: 'product',
    title: 'Tableaux décoratifs',
    slug: { _type: 'slug', current: 'tableaux-decoratifs' },
    category: ref('demo-category-deco'),
    unit: 'piece',
    hasPatterns: true,
    shortDescription: 'Tableaux encadrés pour habiller vos murs : abstraits, bois, portraits…',
    priceTiers: [],
    order: 20,
  })

  // 2. Anciens motifs de démonstration des 3 papiers peints : supprimés, puis leurs familles.
  const replaced = ['demo-product-papier-peint-autocollant', 'demo-product-papier-peint-intisse', 'demo-product-panneau-3d']
  const oldPatterns = await client.fetch<string[]>(
    `*[_type == "pattern" && product._ref in $p && string::startsWith(_id, "demo-")]._id`,
    { p: replaced },
  )
  const oldFamilies = await client.fetch<string[]>(
    `*[_type == "patternFamily" && product._ref in $p && string::startsWith(_id, "demo-")]._id`,
    { p: replaced },
  )
  if (oldPatterns.length) {
    const tx = client.transaction()
    for (const id of oldPatterns) tx.delete(id)
    await tx.commit()
  }
  if (oldFamilies.length) {
    const tx = client.transaction()
    for (const id of oldFamilies) tx.delete(id)
    await tx.commit()
  }
  console.log(`\nSupprimés : ${oldPatterns.length} motifs et ${oldFamilies.length} familles de démonstration.`)

  // 3. Familles.
  const fams = new Map<string, { product: string; fam: Fam; order: number }>()
  for (const i of items) if (i.family) fams.set(`family-${i.product.replace(/^demo-product-|^product-/, '')}-${i.family.slug}`, { product: i.product, fam: i.family, order: fams.size })
  for (const [id, f] of fams) {
    await client.createOrReplace({
      _id: id,
      _type: 'patternFamily',
      title: f.fam.title,
      slug: { _type: 'slug', current: f.fam.slug },
      product: ref(f.product),
      order: f.order,
    })
  }

  // 4. Motifs : photo réduite à 1600 px de haut, JPEG 86 (qualité préservée).
  for (const i of items) {
    const buf = await sharp(readFileSync(i.file)).rotate().resize({ height: 1600, withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
    const asset = await client.assets.upload('image', buf, { filename: `${i.code.toLowerCase()}.jpg`, contentType: 'image/jpeg' })
    const famId = i.family ? `family-${i.product.replace(/^demo-product-|^product-/, '')}-${i.family.slug}` : undefined
    await client.createOrReplace({
      _id: `pattern-${i.code.toLowerCase()}`,
      _type: 'pattern',
      code: i.code,
      name: i.name,
      product: ref(i.product),
      ...(famId ? { family: ref(famId) } : {}),
      photos: [{ _key: 'photo', _type: 'image', asset: ref(asset._id) }],
      availability: 'disponible',
      isFeatured: FEATURED.has(i.code),
    })
    process.stdout.write(`${i.code} `)
  }
  console.log(`\n✓ ${items.length} motifs importés.`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
