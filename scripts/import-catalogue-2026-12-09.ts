/**
 * Catalogue complet remplacé par les nouvelles photos de la boutique (dossier « revet-deco »,
 * 2026-12-09) : pour chaque motif, le rendu (IA, fourni par la boutique) puis la photo du produit.
 *
 *   npx tsx scripts/import-catalogue-2026-12-09.ts "<dossier revet-deco>"            # contrôle
 *   npx tsx scripts/import-catalogue-2026-12-09.ts "<dossier revet-deco>" --envoyer  # import réel
 *
 * Les noms de fichiers des photos étant aléatoires, l'association rendu ↔ photo ↔ produit a été
 * faite à l'œil et figée ci-dessous (numéros IMG_xxxx). Les codes sont tirés au hasard une fois,
 * puis gardés dans scripts/data/codes-2026-12-09.json : relancer le script les conserve.
 *
 * Effets : sauvegarde JSON de tous les documents (hors dépôt), suppression des anciens motifs et
 * familles, des produits absents des nouvelles photos (feuille marbrée, sol PVC, faux staff,
 * spray noir mat, boules et fleurs de Noël), catégorie Plafond masquée, puis création des motifs.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createClient } from '@sanity/client'
import { config } from 'dotenv'
import sharp from 'sharp'

config({ path: '.env.local' })

const ROOT = process.argv[2]
const SEND = process.argv.includes('--envoyer')
if (!ROOT) throw new Error('Indiquez le dossier « revet-deco »')

const CODES_FILE = 'scripts/data/codes-2026-12-09.json'
const BACKUP_FILE = join(process.env.HOME ?? '.', 'Documents', 'revet-deco-sauvegarde-sanity-2026-12-09.json')

type Fam = { slug: string; title: string }
/** [nom, photos (rendu(s) d'abord, puis photo produit), famille?] */
type Row = [name: string, files: string[], family?: string]
type ProductDef = {
  id: string
  prefix: string
  families?: Record<string, Fam>
  /** Champs du produit à créer ou mettre à jour. */
  set?: Record<string, unknown>
  rows: Row[]
}

const ref = (_ref: string) => ({ _type: 'reference' as const, _ref })
const tiers = (...t: [number, number][]) =>
  t.map(([minQty, unitPrice], i) => ({ _key: `t${i}`, _type: 'priceTier', minQty, unitPrice }))

const PRODUCTS: ProductDef[] = [
  {
    id: 'demo-product-papier-peint-autocollant',
    prefix: 'PP',
    families: {
      boise: { slug: 'boise', title: 'Boisé' },
      marbre: { slug: 'marbre', title: 'Marbre' },
      tasseau: { slug: 'effet-tasseau', title: 'Effet tasseau' },
    },
    rows: [
      ['Bois blanc cérusé', ['4236', '4276'], 'boise'],
      ['Bois acajou', ['4239', '4273'], 'boise'],
      ['Bois rose cerise', ['4237', '4275'], 'boise'],
      ['Bois miel', ['4238', '4274'], 'boise'],
      ['Bois gris beige', ['4240', '4272'], 'boise'],
      ['Bois gris nœuds', ['4241', '4271'], 'boise'],
      ['Bois pin clair', ['4242', '4270'], 'boise'],
      ['Bois noyer', ['4243', '4269'], 'boise'],
      ['Marbre blanc noir & or', ['4224', '4260'], 'marbre'],
      ['Marbre blanc veines noires', ['4225', '4251'], 'marbre'],
      ['Marbre vert tendre', ['4226', '4252'], 'marbre'],
      ['Marbre blanc cuivré', ['4227', '4253'], 'marbre'],
      ['Marbre blanc gris', ['4228', '4254'], 'marbre'],
      ['Marbre gris veines blanches', ['4229', '4255', '4230'], 'marbre'],
      ['Marbre gris veines or', ['4231', '4256'], 'marbre'],
      ['Marbre gris cuivré', ['4222', '4261'], 'marbre'],
      ['Lattes crème & brun', ['4232', '4262'], 'tasseau'],
      ['Lattes crème & noir', ['4244', '4263'], 'tasseau'],
      ['Lattes mauve & noir', ['4233', '4264'], 'tasseau'],
      ['Lattes blanc cassé & noir', ['4248', '4265'], 'tasseau'],
      ['Lattes gris & noir', ['4246', '4267'], 'tasseau'],
      ['Lattes beige & noir', ['4245', '4268'], 'tasseau'],
      ['Lattes caramel & noir', ['4247', '4266'], 'tasseau'],
    ],
  },
  {
    id: 'demo-product-papier-peint-intisse',
    prefix: 'IN',
    families: {
      marbre: { slug: 'marbre-fluide', title: 'Marbre & fluide' },
      floral: { slug: 'floral', title: 'Floral' },
      geo: { slug: 'geometrique-lames', title: 'Géométrique & lames' },
      uni: { slug: 'uni-texture', title: 'Uni & texturé' },
    },
    rows: [
      ['Écorce graphite', ['4214', '01f71d7c'], 'uni'],
      ['Géométrique or beige', ['4197', '4144', '4198'], 'geo'],
      ['Veines blanc bleuté', ['4200', '4145'], 'marbre'],
      ['Cercles blanc béton', ['4199', '4146'], 'geo'],
      ['Lames noir cuivre', ['4201', '4147'], 'geo'],
      ['Fluide noir & blanc', ['4202', '4149'], 'marbre'],
      ['Lames noir gris', ['4203', '4150'], 'geo'],
      ['Fluide caramel or', ['4204', '4151'], 'marbre'],
      ['Marbre rose or', ['4205', '4152'], 'marbre'],
      ['Craquelé turquoise or', ['4192', '4153'], 'marbre'],
      ['Arum blanc argent', ['4206', '4154'], 'floral'],
      ['Plume vert sauge', ['4207', '4155'], 'floral'],
      ['Uni ocre', ['4208', '4156'], 'uni'],
      ['Fibre bleue', ['4212', '4157'], 'uni'],
      ['Pivoine blanc nacré', ['4195', '4158'], 'floral'],
      ['Lames gris perle', ['4277', '4278'], 'geo'],
      ['Vague sable', ['4213'], 'uni'],
      ['Lames mauve & noir', ['4162'], 'geo'],
      ['Lames crème & noir', ['4163'], 'geo'],
      ['Lames blanc & noir', ['4164'], 'geo'],
      ['Lames gris & noir', ['4165'], 'geo'],
    ],
  },
  {
    id: 'demo-product-panneau-3d',
    prefix: 'P3D',
    families: { bois: { slug: 'bois', title: 'Bois' }, marbre: { slug: 'marbre', title: 'Marbre' } },
    set: { title: 'Panneau 3D effet acoustique' },
    rows: [
      ['Lames chêne doré', ['4351', '4343'], 'bois'],
      ['Lames noyer', ['4352', '4345'], 'bois'],
      ['Lames blanc crème', ['4353', '4346'], 'bois'],
      ['Lames marbre noir', ['4354', '4344'], 'marbre'],
    ],
  },
  {
    id: 'demo-product-tasseaux-bois',
    prefix: 'TS',
    set: { hasPatterns: true },
    rows: [
      ['Blanc', ['4319', '4318']],
      ['Gris', ['4321', '4320']],
      ['Noir', ['4323', '4322']],
      ['Noyer', ['4325', '4324']],
      ['Chêne clair', ['4327', '4326']],
    ],
  },
  {
    id: 'product-pustone',
    prefix: 'PU',
    set: {
      title: 'Pustone',
      slug: { _type: 'slug', current: 'pustone' },
      category: ref('demo-category-revetement-mural'),
      unit: 'piece',
      hasPatterns: true,
      shortDescription: 'Panneaux effet pierre en relief, légers et faciles à poser.',
      features: ['Effet pierre en relief', 'Léger'],
      priceTiers: [],
      order: 6,
    },
    rows: [
      ['Rainuré blanc', ['4363', '4382']],
      ['Arches vert sauge', ['4364', '4381']],
      ['Demi-lunes anthracite', ['4365', '4380']],
      ['Cercles pierre', ['4366', '4379']],
      ['Facettes sable', ['4367', '4378']],
      ['Pierre encadrée sable', ['4368', '4377']],
      ['Roche sable', ['4369', '4376']],
      ['Roche blanche', ['4370', '4375']],
    ],
  },
  {
    id: 'demo-product-plancher-a-clic',
    prefix: 'PL',
    set: { hasPatterns: true },
    rows: [
      ['Chêne noir', ['4299', '4298']],
      ['Chêne blanchi', ['4301', '4300']],
      ['Merisier', ['4303', '4302']],
      ['Chêne doré', ['4305', '4304']],
      ['Wengé', ['4307', '4306']],
      ['Chêne gris', ['4309', '4308']],
      ['Chêne miel', ['4311', '4310']],
      ['Chêne naturel', ['4313', '4312']],
      ['Chêne clair', ['4316', '4314']],
      ['Chêne taupe', ['4317', '4315']],
    ],
  },
  {
    id: 'demo-product-faux-carreaux-autocollants',
    prefix: 'FC',
    rows: [
      ['Marbre gris perle', ['4280', '4279', '4285']],
      ['Marbre blanc', ['4281', '4282']],
      ['Marbre blanc veiné', ['4287', '4286']],
      ['Marbre gris anthracite', ['4289', '4288']],
      ['Marbre noir', ['4291', '4290']],
    ],
  },
  {
    id: 'product-tableau-75x45',
    prefix: 'TB',
    rows: [
      ['Grind', ['4334']],
      ['Portrait encre', ['4335']],
      ['Execution', ['4336']],
    ],
  },
  {
    id: 'product-tableau-60x35',
    prefix: 'TB',
    rows: [
      ['Cercles bois 1', ['4337']],
      ['Cercles bois 2', ['4338']],
      ['Géométrique bleu or', ['4339']],
      ['Petit footballeur', ['4340']],
      ['Vase oranges', ['4341']],
      ['Géométrique or marbre', ['4342']],
    ],
  },
  {
    id: 'product-tableau-moyen-citations',
    prefix: 'TB',
    set: {
      title: 'Tableau citation, format moyen',
      slug: { _type: 'slug', current: 'tableau-citation-moyen' },
      category: ref('demo-category-deco'),
      unit: 'piece',
      hasPatterns: true,
      features: ['Encadré'],
      priceTiers: [],
      order: 22,
    },
    rows: [
      ['Believe in yourself', ['4328']],
      ['Be positive', ['4329']],
      ['Work hard', ['4330']],
    ],
  },
  {
    id: 'product-tableau-petit',
    prefix: 'TB',
    set: {
      title: 'Tableau citation, petit format',
      slug: { _type: 'slug', current: 'tableau-citation-petit' },
      category: ref('demo-category-deco'),
      unit: 'piece',
      hasPatterns: true,
      features: ['Encadré'],
      priceTiers: [],
      order: 23,
    },
    rows: [
      ['Focus on where you want to go', ['4331']],
      ['The weight of failure', ['4332']],
      ['More of what makes you happy', ['4333']],
    ],
  },
  {
    id: 'product-horloge-miroirs',
    prefix: 'HO',
    set: {
      title: 'Horloge & miroirs (set de 3)',
      slug: { _type: 'slug', current: 'horloge-miroirs' },
      category: ref('demo-category-deco'),
      unit: 'piece',
      hasPatterns: true,
      shortDescription: 'Une horloge et deux miroirs assortis, cadres dorés.',
      features: ['Set de 3', 'Cadres dorés'],
      priceTiers: [],
      order: 13,
    },
    rows: [
      ['Fleur rotin', ['4355']],
      ['Soleil doré', ['4356']],
      ['Perles dorées', ['4357']],
      ['Étoile dorée', ['4358']],
    ],
  },
  {
    id: 'demo-product-ruban-decoratif-dore',
    prefix: 'RB',
    set: { title: 'Ruban décoratif', hasPatterns: true, features: ['Autocollant', 'Effet miroir'] },
    rows: [
      ['Doré', ['4383', '4386']],
      ['Argent', ['4384']],
      ['Noir', ['4385']],
    ],
  },
  {
    id: 'demo-product-spray-peinture-or',
    prefix: 'SP',
    set: {
      title: 'Spray peinture Pico',
      slug: { _type: 'slug', current: 'spray-peinture' },
      dimensions: '450 ml',
      features: ['450 ml', 'Séchage rapide'],
      hasPatterns: true,
    },
    rows: [
      ['Or', ['4371']],
      ['Transparent', ['4372']],
      ['Noir', ['4373']],
      ['Blanc', ['4374']],
    ],
  },
  {
    id: 'demo-product-sapin-de-noel',
    prefix: 'SN',
    set: { hasPatterns: true, dimensions: null, features: ['Pied inclus', 'Réutilisable'], priceTiers: [] },
    rows: [
      ['1,50 m', ['4362']],
      ['1,80 m', ['4361']],
      ['2,10 m', ['4360']],
      ['2,40 m', ['4359']],
    ],
  },
]

/** Produits sans nouvelles photos : supprimés. */
const REMOVED_PRODUCTS = [
  'demo-product-feuille-marbree',
  'demo-product-revetement-pvc',
  'demo-product-faux-staff',
  'demo-product-spray-peinture-noir-mat',
  'demo-product-boules-de-noel',
  'demo-product-fleurs-de-noel',
]

/** Motifs « coup de cœur » de l'accueil (nom du motif). */
const FEATURED = new Set(['Marbre blanc noir & or', 'Bois noyer', 'Lattes caramel & noir', 'Marbre rose or', 'Craquelé turquoise or', 'Roche sable', 'Chêne doré', 'Lames chêne doré'])

// ---------------------------------------------------------------------------

function indexFiles(dir: string, out = new Map<string, string>()) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) indexFiles(p, out)
    else if (/\.jpe?g$/i.test(f)) out.set(f.replace(/^IMG_/, '').replace(/[_.].*$/, '').slice(0, 8), p)
  }
  return out
}

function loadCodes(): Record<string, string> {
  return existsSync(CODES_FILE) ? JSON.parse(readFileSync(CODES_FILE, 'utf8')) : {}
}

/** Code aléatoire unique par motif (clé = produit + nom), gardé d'une exécution à l'autre. */
function assignCodes(codes: Record<string, string>) {
  const used = new Set(Object.values(codes))
  for (const p of PRODUCTS)
    for (const [name] of p.rows) {
      const key = `${p.id}|${name}`
      if (codes[key]) continue
      let code: string
      do code = `${p.prefix}-${100 + Math.floor(Math.random() * 900)}`
      while (used.has(code))
      used.add(code)
      codes[key] = code
    }
  return codes
}

const slugify = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function main() {
  const files = indexFiles(ROOT)
  const codes = assignCodes(loadCodes())
  let missing = 0
  let total = 0
  for (const p of PRODUCTS) {
    console.log(`\n${p.id}`)
    for (const [name, fs, fam] of p.rows) {
      total++
      const lost = fs.filter((f) => !files.has(f))
      missing += lost.length
      console.log(`  ${codes[`${p.id}|${name}`].padEnd(8)} ${name.padEnd(32)} ${(fam ?? '-').padEnd(8)} ${fs.join(' + ')}${lost.length ? `  ✗ introuvable : ${lost}` : ''}`)
    }
  }
  const usedFiles = new Set(PRODUCTS.flatMap((p) => p.rows.flatMap((r) => r[1])))
  const unused = [...files.keys()].filter((k) => !usedFiles.has(k))
  console.log(`\n${total} motifs. Photos non utilisées : ${unused.join(', ') || 'aucune'}`)
  if (missing) throw new Error(`${missing} photo(s) introuvable(s)`)

  mkdirSync(dirname(CODES_FILE), { recursive: true })
  writeFileSync(CODES_FILE, JSON.stringify(codes, null, 2) + '\n')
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

  // 0. Sauvegarde de tous les documents (les images restent dans Sanity).
  const all = await client.fetch(`*[!(_id in path("_.**"))]`)
  writeFileSync(BACKUP_FILE, JSON.stringify(all))
  console.log(`\nSauvegarde : ${BACKUP_FILE} (${all.length} documents)`)

  // 1. Réalisations : retirer les liens vers les produits supprimés.
  const reals = await client.fetch<{ _id: string; products?: { _key: string; _ref: string }[] }[]>(
    `*[_type == "realisation" && count(products[_ref in $ids]) > 0]{_id, products}`,
    { ids: REMOVED_PRODUCTS },
  )
  for (const r of reals)
    await client.patch(r._id).set({ products: (r.products ?? []).filter((x) => !REMOVED_PRODUCTS.includes(x._ref)) }).commit()

  // 2. Anciens motifs et familles (tous), puis produits supprimés.
  const oldPatterns = await client.fetch<string[]>(`*[_type == "pattern"]._id`)
  const oldFamilies = await client.fetch<string[]>(`*[_type == "patternFamily"]._id`)
  for (const ids of [oldPatterns, oldFamilies, REMOVED_PRODUCTS]) {
    const tx = client.transaction()
    for (const id of ids) tx.delete(id)
    await tx.commit()
  }
  await client.patch('demo-category-plafond').set({ isVisible: false }).commit()
  console.log(`Supprimés : ${oldPatterns.length} motifs, ${oldFamilies.length} familles, ${REMOVED_PRODUCTS.length} produits. Plafond masqué.`)

  // 3. Produits, familles, motifs.
  const upload = async (key: string, filename: string) => {
    const buf = await sharp(readFileSync(files.get(key)!))
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer()
    return (await client.assets.upload('image', buf, { filename, contentType: 'image/jpeg' }))._id
  }

  for (const p of PRODUCTS) {
    await client.createIfNotExists({ _id: p.id, _type: 'product', title: String(p.set?.title ?? p.id) })
    const famIds = new Map<string, string>()
    let order = 0
    for (const [key, fam] of Object.entries(p.families ?? {})) {
      const id = `family-${p.id.replace(/^demo-product-|^product-/, '')}-${fam.slug}`
      famIds.set(key, id)
      await client.createOrReplace({ _id: id, _type: 'patternFamily', title: fam.title, slug: { _type: 'slug', current: fam.slug }, product: ref(p.id), order: order++ })
    }
    let mainImage: string | undefined
    for (const [name, fs, fam] of p.rows) {
      const code = codes[`${p.id}|${name}`]
      const assets: string[] = []
      for (const [i, f] of fs.entries()) assets.push(await upload(f, `${code.toLowerCase()}-${i + 1}-${slugify(name)}.jpg`))
      mainImage ??= assets[0]
      await client.createOrReplace({
        _id: `pattern-${code.toLowerCase()}`,
        _type: 'pattern',
        code,
        name,
        product: ref(p.id),
        ...(fam ? { family: ref(famIds.get(fam)!) } : {}),
        photos: assets.map((a, i) => ({ _key: `p${i}`, _type: 'image', asset: ref(a) })),
        availability: 'disponible',
        isFeatured: FEATURED.has(name),
      })
      process.stdout.write(`${code} `)
    }
    const set = { ...(p.set ?? {}), hasPatterns: true, mainImage: { _type: 'image', asset: ref(mainImage!) } }
    const unset = Object.entries(set).filter(([, v]) => v === null).map(([k]) => k)
    await client.patch(p.id).set(Object.fromEntries(Object.entries(set).filter(([, v]) => v !== null))).unset(unset).commit()
    console.log(`\n✓ ${p.id}`)
  }
  console.log(`\n✓ ${total} motifs importés.`)
}

main().catch((err) => {
  console.error('✗', err instanceof Error ? err.message : err)
  process.exit(1)
})
