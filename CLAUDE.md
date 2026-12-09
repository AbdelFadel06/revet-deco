# CLAUDE.md — Revêt & Déco · Site catalogue e-commerce

> Ce fichier résume le projet pour tout assistant de code (Claude) ou développeur qui rejoint le projet.
> Lis-le en entier avant d'écrire du code. En cas de doute sur une règle métier, demande avant de supposer.

---

## 1. Le projet en bref

**Revêt & Déco** est une boutique de décoration et rénovation (Bénin, prix en **FCFA**).
Slogan : **« La rénovation à petit budget »**.

On construit un **site catalogue avec panier**, **sans paiement en ligne** :

1. Le client parcourt le catalogue sur son téléphone.
2. Il ajoute des articles au panier (avec le **code du motif** quand il y en a un).
3. Il clique sur **« Commander sur WhatsApp »** : WhatsApp s'ouvre avec un message déjà rédigé (articles, codes, quantités, total estimé).
4. Le vendeur confirme la **disponibilité**, le **total** et le **paiement** sur WhatsApp.

### Ce que le site n'est PAS (phase 1)
- Pas de paiement en ligne.
- Pas de comptes clients.
- Pas de quantités en stock affichées. Le stock réel est peu fiable (ventes notées sur papier, saisies dans l'app **Shopm** tous les 1 à 2 jours, pas d'inventaire récent, certains stocks négatifs).
- Pas de synchronisation avec Shopm pour l'instant (prévue plus tard, voir §10).

Décision du 2026-11-24 : **aucune mention « Disponibilité confirmée sur WhatsApp »** sur le site ni dans le message (cela freinait l'achat). L'équipe tient les motifs à jour dans le Studio : ce qui est affiché est disponible, sauf badge « Sur commande » ou « Épuisé ». On n'affiche toujours **jamais** de quantité en stock.

---

## 2. Stack technique

| Élément | Choix |
|---|---|
| Framework | **Next.js** (App Router, TypeScript, Server Components par défaut) |
| CMS / back-office | **Sanity** (Studio intégré sur `/studio` via `next-sanity`) |
| Requêtes | **GROQ** + `next-sanity` client, types générés avec **Sanity TypeGen** |
| Images | CDN Sanity + `@sanity/image-url` + `next/image` |
| Style | **Tailwind CSS** (tokens de marque dans la config, voir §8) |
| Panier | **Zustand** avec `persist` (localStorage), clé `rd-cart-v1` |
| Revalidation | Webhook Sanity → `POST /api/revalidate` → `revalidateTag()` |
| Déploiement | **Cloudflare Workers** via `@opennextjs/cloudflare` (`wrangler.jsonc`, `open-next.config.ts`). ⚠️ **Pas de `cacheComponents`** : incompatible avec le runtime Workers (requêtes bloquées, erreur 1101, constaté le 2026-11-26). Cache classique : `client.fetch(…, { next: { tags } })` dans `sanity/lib/fetch.ts`. Variables publiques dans `.env.production` (versionné) ; secrets dans Cloudflare. Le chemin local contient une apostrophe (`2026's Projects`) qui casse le build OpenNext en local : tester dans un dossier sans apostrophe. **Cache (2026-12-09)** : pages dans Workers KV (`NEXT_INC_CACHE_KV`), invalidation par tags dans D1 (`NEXT_TAG_CACHE_D1`, base `revet-deco-tag-cache`), voir `open-next.config.ts` ; ~0,1–0,2 s côté serveur au lieu de 1–2,7 s. Filet de sécurité : `revalidate: 3600` dans `sanity/lib/fetch.ts`. ⚠️ Le webhook Sanity répondait 401 (secret différent de `SANITY_REVALIDATE_SECRET`) : à corriger dans sanity.io/manage. |
| Analytics | Plausible ou Umami + événement `whatsapp_click` |
| Hébergement | Netlify ou Cloudflare Pages (le plan Hobby de Vercel est réservé à un usage **non commercial**, donc Vercel Pro si on choisit Vercel) |

**Pas de backend ni de base de données dédiés en phase 1.** Sanity sert de back-office, et les routes API Next.js suffisent pour les petits besoins serveur (revalidation, plus tard enregistrement des demandes et synchronisation Shopm).

### Variables d'environnement
```
NEXT_PUBLIC_SANITY_PROJECT_ID=
NEXT_PUBLIC_SANITY_DATASET=production
NEXT_PUBLIC_SANITY_API_VERSION=2025-01-01
SANITY_API_READ_TOKEN=          # seulement si dataset privé / preview
SANITY_REVALIDATE_SECRET=       # secret du webhook
SANITY_API_WRITE_TOKEN=         # uniquement pour le script d'import, jamais côté client
```
Le numéro WhatsApp n'est **pas** dans le `.env` : il est dans `siteSettings` (Sanity), pour que le client puisse le changer.

---

## 3. Catalogue : ce que vend la boutique

### Catégories (niveau 1)
| Catégorie | Produits |
|---|---|
| **Murs** | Papier peint autocollant, papier peint intissé (non autocollant), feuilles marbrées (plusieurs formats), panneaux 3D, tasseaux, autocollants image, pustone |
| **Sols** | Revêtement PVC, faux carreaux, plancher à clic, lamelles |
| **Plafonds** | Faux staff |
| **Peinture & finitions** | Sprays de peinture, rubans décoratifs |
| **Noël** *(saisonnière)* | Sapins / arbres, fleurs, boules de Noël |

La catégorie Noël doit pouvoir être **mise en avant ou masquée** depuis le Studio (`isSeasonal` + `isVisible`).

### Prix connus
| Produit | Unité | Prix |
|---|---|---|
| Papier peint autocollant | Rouleau **5 m × 60 cm** (= **3 m²**) | **2 500 F** l'unité, **2 000 F dès 6 rouleaux** |
| Papier peint intissé | Rouleau | **4 000 à 7 000 F** selon le motif |
| Autres | — | À fournir par le client |

---

## 4. Règles métier (à respecter strictement)

### 4.1 Motifs et codes
- Beaucoup de produits ont **des dizaines de motifs**, chacun avec un **code unique** (ex. `PP-M12`). C'est le cas du papier peint, des feuilles marbrées, des autocollants image et des panneaux 3D.
- Le **code motif** est l'identifiant que le vendeur utilise. Il doit apparaître partout : vignette, panier, message WhatsApp.
- Les motifs sont regroupés en **familles de motifs** (ressemblance visuelle) :
  - Marbre (blanc/or, rose/or, blanc/noir…)
  - Lambris / effet bois à lattes (chêne clair, orange, gris, noir, terracotta…)
  - Bois
  - Floral
  - Géométrique / Art déco
  - Brique & pierre
  - Uni & texturé
  - Enfants
  *(liste indicative, gérée dans Sanity)*

### 4.2 Navigation (décidée le 2026-11-18)
1. **Catégorie** (ex. « Revêtement mural », révisé le 2026-11-24) → **tous les motifs et produits de la catégorie** sur une seule page, filtres « Tout voir » + un par produit (puis par famille), « Voir plus » par 24, en-tête léger sur fond blanc. Toucher un motif ouvre directement sa fenêtre (ajout au panier sans passer par la page produit). URL : `?produit=…&famille=…#CODE`. La page produit reste accessible (« Fiche complète »).
2. **Page produit** (ex. « Papier peint autocollant ») → **tous les motifs directement**, avec des boutons de **famille** pour filtrer (Tous · Marbre · Lambris…). Chaque vignette : photo + **code** bien lisible + nom + prix + badge de disponibilité.
3. Toucher un motif ouvre une **fenêtre** (bottom sheet sur mobile) : grande photo, code, caractéristiques du produit, prix avec palier, quantité, « Ajouter ».
- **Décision du 2026-12-02 : plus de fenêtre.** Toucher un motif dans une grille **ouvre sa page** `/categorie/produit/CODE` (navigation client, `usePatternRoute` → `router.push`) ; les anciens liens `#CODE` y redirigent. Page motif : galerie (rendu puis motif), achat, « Dans la même famille », et d'autres sections à venir. Page produit : « Vous aimerez aussi » (même catégorie, puis incontournables). Le paragraphe suivant (fenêtre) est **historique**.
- **Motif = vraie page** `/categorie/produit/CODE` (décision du 2026-11-24). Depuis une grille, la fenêtre s'ouvre par-dessus avec cette adresse (`pushState`, sans rechargement ; retour = fermeture, filtres conservés). Accès direct (lien partagé, Google) = page dédiée avec galerie, achat, motifs similaires et image d'aperçu WhatsApp/Facebook. Les anciens liens `#CODE` restent compris. Filtres : `?produit=…&famille=…`.
- Les **caractéristiques** (`features` sur le produit, ex. « 5 m × 60 cm (3 m²) », « Autocollant », « Imperméable ») s'affichent sur le produit et sur chaque motif.
- Une **recherche par code** est obligatoire : taper `M12` ou `PP-M12` mène directement au motif.

### 4.3 Disponibilité
Trois états seulement, modifiables par le client dans le Studio :
- `disponible` → pas de badge, ou un badge discret « Disponible »
- `sur_commande` → badge « Sur commande »
- `epuise` → vignette **grisée** avec « Épuisé ». Le motif reste **visible** mais ne peut pas être ajouté au panier.

On n'affiche **jamais** de quantité en stock.

### 4.4 Prix dégressifs (paliers)
- Chaque produit possède un tableau `priceTiers` : `[{ minQty: 1, unitPrice: 2500 }, { minQty: 6, unitPrice: 2000 }]`.
- **Le palier se calcule sur la quantité TOTALE du produit dans le panier, tous motifs confondus.** Exemple : 4 × Marbre + 2 × Bois = 6 rouleaux → 2 000 F chacun → 12 000 F.
  ⚠️ *Règle à confirmer avec le client.* Elle doit rester facile à changer (fonction `getUnitPrice()` isolée).
- Un motif peut avoir un `priceOverride`, utilisé pour l'intissé dont le prix varie par motif.
- Le panier affiche l'économie réalisée (« Vous économisez 3 000 F ») et une incitation (« Plus que 2 rouleaux pour passer à 2 000 F l'unité »).
- Ne jamais coder `6` ou `2000` en dur.

### 4.5 Calculateur de quantité
- Sur les produits qui ont `coveragePerUnit` (m² couverts par unité) :
  - Murs : largeur × hauteur (m), moins les ouvertures (optionnel)
  - Sols / plafonds : longueur × largeur (m)
  - `unités = ceil( surface × (1 + marge) / coveragePerUnit )`, avec une marge par défaut de **10 %** (`wasteMargin` modifiable par produit)
- Papier peint autocollant : `coveragePerUnit = 3` (5 m × 0,6 m).
- Bouton « Ajouter X rouleaux au panier ».
- Afficher que c'est une **estimation**.

### 4.6 Message WhatsApp
- Lien : `https://wa.me/<numero>?text=<encodeURIComponent(message)>`
- Numéro au format international **sans `+` ni espaces** : `229` + numéro béninois à 10 chiffres (`01XXXXXXXX`), par exemple `22901XXXXXXXX`.
- Format du message :
```
Bonjour Revêt & Déco 👋
Je souhaite commander :

• Papier peint autocollant
  - PP-M12 (Marbre blanc & or) × 4
  - PP-L03 (Lambris chêne clair) × 2
  → 6 rouleaux × 2 000 F = 12 000 F

• Spray peinture or × 2 → 3 000 F

Total estimé : 15 000 F
```
- **Pas de nom ni de quartier** dans le message ni dans le panier (décision du 2026-11-24) : l'équipe les demande dans la conversation au moment du paiement et de la livraison, pour ne pas freiner l'envoi.
- Le message doit rester lisible si le panier est long. Au-delà d'environ 1 500 caractères, abréger les noms et garder les codes.
- Envoyer l'événement analytics `whatsapp_click` avec le nombre d'articles et le total.
- Ne pas vider le panier automatiquement après le clic. Proposer « Vider le panier » ensuite.

---

## 5. Schémas Sanity

Fichiers dans `sanity/schemaTypes/`. Tous les libellés du Studio sont **en français**. Le Studio doit rester simple pour un commerçant : cacher les champs techniques dans un groupe « Avancé ».

### `siteSettings` (singleton)
- `shopName`, `tagline`
- `whatsappNumber` (string, validation regex `^229\d{10}$`)
- `address`, `openingHours`, `mapUrl`
- `socials` (Facebook, Instagram, TikTok)
- `announcement` (bandeau en haut du site : texte + actif oui/non)
- `defaultWasteMargin` (nombre, défaut 0,10)

### `category`
- `title`, `slug`, `description`, `image`, `order`
- `isSeasonal` (bool), `isVisible` (bool)

### `product`
- `title`, `slug`, `category` → ref `category`
- `shortDescription`, `description` (portable text)
- `mainImage`, `gallery[]` (photos posées / avant-après en priorité)
- `unit` : `rouleau | m2 | paquet | piece | feuille | bombe | metre`
- `dimensions` (texte, ex. « 5 m × 60 cm »)
- `coveragePerUnit` (nombre, m², optionnel → active le calculateur)
- `wasteMargin` (optionnel, sinon valeur de `siteSettings`)
- `priceTiers[]` : `{ minQty: number, unitPrice: number }` (validation : trié, premier `minQty = 1`)
- `priceRange` : `{ min, max }` (optionnel, pour afficher « 4 000 – 7 000 F »)
- `hasPatterns` (bool)
- `installTips` (portable text, conseils de pose)
- `isFeatured`, `order`
- `availability` (même enum que les motifs, utilisé si `hasPatterns = false`)
- `shopmRef` (string, groupe Avancé, pour la future synchro)

### `patternFamily`
- `title`, `slug`, `product` → ref `product`
- `coverImage`, `order`

### `pattern`
- `code` (string, **unique, requis**, en majuscules), validation d'unicité via un validateur custom
- `name` (ex. « Marbre blanc & or »)
- `product` → ref `product`, `family` → ref `patternFamily`
- `photos[]` (décision du 2026-11-24) : une ou plusieurs photos, **la 1re est la photo principale** (grilles, panier) ; ordre modifiable par glisser-déposer ; légende facultative ; `isRender` (« Simulation indicative ») coché automatiquement pour les rendus générés. Les anciens champs `image` / `roomImage` sont masqués, migrés par `scripts/migrations/pattern-photos.ts`.
- `availability` : `disponible | sur_commande | epuise` (défaut `disponible`)
- `priceOverride` (optionnel)
- `isFeatured`
- `shopmRef` (Avancé)
- Aperçu dans le Studio : `code — name` + image + couleur selon la disponibilité

### `realisation` (ajouté le 2026-11-26) — « Réalisations & inspirations »
- `kind` : `realisation` (chantier de la boutique) | `inspiration` (idée venue d'ailleurs, badge « Inspiration »)
- `title`, `place` (masqué pour une inspiration), `date` (tri : plus récentes d'abord), `isVisible`
- `media[]` : `beforeAfter` (`before`, `after`), `image` ou `realisationVideo` (`mp4`, `av1` optionnel, `poster`) ; le 1er = couverture
- `patterns[]` et `products[]` → liens « Produits utilisés » / « Ce rendu avec nos produits »
- Accueil : les 4 plus récentes + « Tout voir » ; page `/realisations` (lien « Inspirations » du menu) avec filtres Tout · Réalisations · Inspirations, 8 puis « Voir plus »
- Vidéos : `media-source/encode-inspirations.sh` puis `npm run media:inspirations` (AV1 gardé seulement s'il gagne ≥ 15 %). Studio : avertissement au-delà de 8 Mo

### Structure du Studio (Structure Builder)
```
Revêt & Déco
├─ ⚙️ Réglages du site
├─ 📂 Catégories
├─ 📦 Produits
├─ 🎨 Motifs
│   ├─ Par produit → Par famille
│   └─ Tous les motifs épuisés   ← vue filtrée, pratique au quotidien
└─ 🗂️ Familles de motifs
```
Prévoir une **action rapide** (document action) pour changer la disponibilité d'un motif en un clic.

---

## 6. Import initial des données

Saisir des centaines de motifs à la main est irréaliste. On importe depuis un tableau :

`data/motifs.csv` (ou .xlsx) : `code, produit, famille, nom, disponibilite, prix_override, shopm_ref`
Photos : `data/photos/<CODE>.jpg` (le nom du fichier = le code du motif).

Script `scripts/import.ts` :
1. Lit le CSV.
2. Crée ou met à jour les `product`, `patternFamily` et `pattern` (IDs déterministes : `pattern-<code>`, `family-<slug>`). Le script est **idempotent** et peut être relancé.
3. Uploade les images via le client Sanity (`assets.upload`) et les associe par code.
4. Produit un rapport : motifs sans photo, photos sans motif, codes en double.

Utilise `SANITY_API_WRITE_TOKEN` (jamais exposé au client).

---

## 7. Pages et routes

```
app/
├─ (site)/
│  ├─ page.tsx                          # Accueil : hero, catégories, mises en avant, Noël (saisonnier)
│  ├─ [category]/page.tsx               # Liste des produits de la catégorie
│  ├─ [category]/[product]/page.tsx     # Produit : tous les motifs + filtres famille, OU fiche simple + calculateur
│  ├─ [category]/[product]/[code]/page.tsx  # Page d'un motif (accès direct / partage)
│  ├─ recherche/page.tsx                # Recherche par nom ou code motif
│  ├─ panier/page.tsx                   # Panier + bouton WhatsApp
│  └─ a-propos/page.tsx                 # Boutique, adresse, horaires, carte
├─ studio/[[...tool]]/page.tsx          # Sanity Studio
└─ api/revalidate/route.ts              # Webhook Sanity (vérifie la signature)
```
- Utiliser `generateStaticParams` + `revalidateTag` par type de document.
- Le panier est accessible partout : icône dans l'en-tête avec compteur. **Pas de barre fixe en bas sur mobile** (retirée le 2026-11-30, commentée dans `app/(site)/layout.tsx` et `QuestionButton.tsx`).
- Un bouton WhatsApp flottant « Une question ? » ouvre une conversation simple, sans panier.
- **Menu mobile (2026-12-09)** : panneau plein écran qui descend du haut (brun espresso, texte crème), le burger se change en croix avec un demi-tour, animations de 0,3 s.
- **Panier (2026-12-09)** : vide = texte simple aligné à gauche + bouton « Voir le catalogue » ; « Vérifiez votre sélection… » seulement s'il y a des articles ; page haute comme l'écran.
- **Motifs similaires** : même produit (et même famille si le motif en a une). Filtre de familles renommable par produit (`familyLabel`, ex. « Taille » pour les tableaux).

---

## 8. Identité visuelle

Inspirée du logo et de la boutique réelle (rouleaux de marbre blanc veiné d'or, lambris effet bois à lattes, tons chauds terracotta, orange, gris et noir).

### Couleurs (charte de la designer, reçue le 2026-11-30 : brun #42210B, caramel #C69C6D, blanc, noir)
| Token | Hex | Usage |
|---|---|---|
| `brown-900` (espresso) | `#42210B` | Fond principal du logo, en-tête, pied de page, sections fortes |
| `brown-700` | `#5A3219` | Survols, cartes sur fond sombre |
| `gold-400` (caramel doré) | `#C69C6D` | Logo, titres sur fond sombre, accents, boutons secondaires |
| `gold-200` | `#E6CFAE` | Bordures fines, séparateurs |
| `cream-50` | `#FAF6F0` | Fond des pages catalogue (les motifs doivent ressortir) |
| `ink-900` | `#1F140C` | Texte principal sur fond clair |
| `whatsapp` | `#25D366` | **Uniquement** pour le bouton « Commander sur WhatsApp » |
| `status-ok / warn / out` | vert sourd / ambre / gris | Badges de disponibilité |

Décisions du 2026-11-18 (demande de la boutique) :
- **Fond des pages en blanc** (`#ffffff`) pour un rendu plus luxueux ; `cream-50` reste pour les accents.
- **En-tête** (révisé le 2026-11-23) : « Revêt & Déco » à gauche ; à droite les liens courts (Mur · Sol · Plafond · Déco · Noël, champ `navLabel`) et le **chariot**. Mobile : **menu burger** avec sous-menus par catégorie (produits). Transparent sur les photos du hero ; quand il prend un fond, il reprend les **couleurs du footer** (brun espresso, logo or, liens crème).
- **Pied de page** : nom + slogan, téléphone, WhatsApp, TikTok, adresse écrite + bouton « Voir sur la carte » (champs `address` et `mapUrl`), et le texte « Commander ». Pas de mentions « Prix en FCFA / Disponibilité… » dans le pied.
- **Hero = carrousel pleine largeur** des réalisations (`siteSettings.heroSlides`, modifiable dans le Studio), grand titre en majuscules, bouton blanc arrondi.
- **Vidéos du hero** (2026-11-24) : clips courts (5 à 8 s), sans son, sans la page de fin Instagram. Encodage avec `media-source/encode.sh` : AV1 (`libsvtav1`, CRF 33) + H.264 (`libopenh264`, 2,6 Mb/s) + image d'attente ; qualité vérifiée par SSIM ≥ 0,98. Envoi dans Sanity avec `npm run media:boutique`. Les filigranes des créateurs (autorisation obtenue par la boutique) sont **conservés**. Vidéos verticales : plein écran sur mobile, cadre vertical à droite sur ordinateur.
- **Hero (2026-11-30)** : 4 clips de la **nouvelle boutique** (installations murales), tirés des vidéos iPhone HEVC HDR. `media-source/encode-hero.sh` (ffmpeg complet RPM Fusion requis : décodeur HEVC, libx264, zscale) : HDR → SDR (tonemap mobius), 720×1280, AV1 CRF 31 + H.264 x264 CRF 21 + image d'attente, SSIM ≥ 0,98 mesuré contre une référence **MP4** (vidéos iPhone à fréquence variable : comparer MP4 à MP4). Envoi : `npm run media:hero` (remplace uniquement `heroSlides`).
- **Hero final (2026-11-30)** : **vidéo unique en boucle**, visite montée du nouveau showroom (`media-source/originaux/revet-deco-final.mp4`, 47 s, SDR). `video_sdr` dans `encode-hero.sh` : 720×1280, H.264 x264 CRF 23 plafonné à 2,5 Mb/s (12,4 Mo, SSIM 0,966 : compromis poids / qualité assumé pour le mobile ; 0,98 demanderait 23,5 Mo). AV1 non retenu (plus lourd que le H.264 sur cette vidéo). Pas de légende ni de points affichés avec une seule vidéo.
- **Section « Pourquoi nous choisir »** (7 prestations) après les produits ; photo dans `siteSettings.whyUsImage`.
- **Coups de cœur et incontournables** : toujours un nombre pair (`evenSlice`), 4 affichés puis « Voir plus ».
- **Catégories** : cartes photo au format paysage, nom posé sur l'image. **Cartes produits** : même taille partout, photo + nom + prix uniquement.

Principe : **les produits sont colorés, donc l'interface reste sobre.** Les grilles de motifs sont sur fond crème ou blanc, et le brun et l'or encadrent la page (en-tête, pied, hero).

### Typographie
- **Titres** : serif élégant à fort contraste, proche du logo, par exemple *Gloock*, *Cormorant Garamond* ou *Playfair Display* (Google Fonts, via `next/font`).
- **Texte et interface** : sans-serif ronde et lisible, proche du slogan, par exemple *Outfit*, *Jost* ou *Nunito Sans*.
- **Codes motif** : la même sans-serif en `font-semibold` avec `tracking-wide`, ou une mono discrète. Le code doit être très lisible.

### Éléments graphiques
- Le **cadre ovale / arche** du logo peut servir de motif récurrent : masque arrondi en haut sur les images de catégories, badge.
- Filets fins dorés (1px `gold-400`) plutôt que des ombres lourdes.
- **Arrondis** (décision du 2026-11-30, référence envoyée par la designer, remplace les angles droits) : badges `rounded-md` · boutons, filtres, champs `rounded-xl` · cartes, images, encadrés `rounded-2xl` · fenêtres et grandes sections `rounded-3xl`. Restent ronds : bulle WhatsApp, pastilles, cercles numérotés. Pas d'effets brillants.
- **Logo officiel** (fichiers de la designer, vectorisés avec potrace) dans `public/brand/` : `logo.svg` (monogramme + nom + slogan, pied de page), `monogramme.svg` (en-tête, loader, icônes), `nom.svg`. Composant `components/ui/BrandMark.tsx` : masque CSS, prend la couleur du texte (blanc sur le hero, or sur brun). Icônes : `app/icon.png`, `app/apple-icon.png`.
- **Décision du 2026-12-08 : plus de génération de rendus par script.** La boutique fournit elle-même, pour chaque motif, **le rendu (généré par IA de son côté) + la photo réelle**, ajoutés dans le Studio (1re photo = rendu, 2e = photo). `scripts/media/rendus-motifs.ts` et `poser-motif.py` sont **mis de côté** : ne plus les lancer. Le paragraphe suivant est historique.
- **Catalogue remplacé le 2026-12-09** (`scripts/import-catalogue-2026-12-09.ts`, dossier « revet-deco » de la boutique) : 106 motifs, chacun = rendu IA puis photo produit. Noms de fichiers aléatoires → association rendu/photo faite à l'œil et figée dans le script. **Codes aléatoires** (`PP-482`…), conservés dans `scripts/data/codes-2026-12-09.json`. Nouveaux produits : Pustone, Horloge & miroirs, tableaux citation (moyen, petit) ; tasseaux, plancher, ruban, spray, sapin passent en motifs. Supprimés : feuille marbrée, sol PVC, faux staff, spray noir mat, boules et fleurs de Noël ; catégorie Plafond masquée. Sauvegarde JSON avant import : `~/Documents/revet-deco-sauvegarde-sanity-2026-12-09.json`. Corrections du même jour : `scripts/migrations/intisse-corrections-2026-12-09.ts` (4 « lames » intissé → autocollant Boisé, photos IN-401 / IN-909, nouveau IN-858 « Fibre bleu lagon »).
- **Rendus « mise en situation »** (2026-12-02) : chaque motif mural a 2 photos, **le rendu d'abord** (pièce décorée), puis le motif seul. Cartes (`components/catalog/CardPhotos.tsx`) : 2 images max, carrousel dans le cadre, traits de position, survol sur ordinateur, **aucun texte** sur les images. Pièces générées **une fois** par IA (Figma, crédits payants) dans `media-source/pieces/*.png` + réglage par pièce `*.json` (objets à protéger, zones de mur, `plan` = 4 coins du mur pour les vues de biais). Pose du motif sans IA : `scripts/media/poser-motif.py` (détection du mur, échelle lé 60 cm, perspective, lumière d'origine). Production : `npx tsx scripts/media/rendus-motifs.ts` (contrôle) puis `--envoyer` (Sanity, idempotent). Pièce choisie selon la famille du motif.
- **Grilles sur ordinateur** (2026-12-02) : pages catégorie et produit en pleine largeur (`lg:max-w-[112rem]`), 4 grandes cartes par ligne ; mobile inchangé.
- Polices du logo : non fournies par la designer (à lui demander) ; le site garde Gloock + Outfit.

### Ton éditorial
Français simple, chaleureux, orienté « petit budget, grand effet ». Exemples : « Transformez votre salon pour moins de 20 000 F », « Sans colle, sans travaux ».

---

## 9. Performance, mobile, accessibilité

- **Mobile d'abord.** La majorité des clients sont sur téléphone, avec parfois une connexion moyenne.
- Images : `next/image` avec `sizes` correct, qualité 70 à 75, placeholder `blur` (LQIP Sanity). Les vignettes de motifs ne doivent pas dépasser environ 400 px de large.
- Grilles (catégories, produits, motifs) : 2 colonnes sur mobile, 3 sur tablette, **4 sur desktop** (décision du 2026-11-19).
- Pagination ou chargement progressif au-delà de 40 motifs.
- Cibles tactiles d'au moins 44 px, contrastes AA (attention à l'or sur crème : utiliser `brown-900` pour le texte sur fond clair).
- SEO : métadonnées par page, Open Graph avec l'image du produit (partage WhatsApp et Facebook), `sitemap.xml`, données structurées `Product` **sans** `availability` exacte.

---

## 10. Feuille de route

| Phase | Contenu |
|---|---|
| **1 — Lancement** | Schémas Sanity, import CSV, catalogue à 2 niveaux, recherche par code, panier avec paliers, calculateur, message WhatsApp, Studio simplifié |
| **2** | Route `POST /api/demande` qui enregistre le panier envoyé (document `orderRequest` dans Sanity) avant d'ouvrir WhatsApp, pour les statistiques (motifs les plus demandés). Page « Réalisations » avant/après |
| **3** | Synchronisation **Shopm → Sanity** (cron ou route planifiée) qui met à jour `availability` via `shopmRef`, **seulement après un inventaire complet** |
| **4 (option)** | Paiement Mobile Money (FedaPay / Kkiapay), comptes clients, suivi de commande. Un vrai backend devient nécessaire à ce stade |

Dès la phase 1, chaque produit et chaque motif doit avoir un champ `shopmRef` pour préparer la phase 3.

---

## 11. Conventions de code

- TypeScript strict, pas de `any`.
- Logique métier **pure et testée** dans `lib/` :
  - `lib/pricing.ts` → `getUnitPrice(product, totalQty, pattern?)`, `getCartTotals(cart, catalog)`
  - `lib/calculator.ts` → `unitsNeeded(surface, coverage, margin)`
  - `lib/whatsapp.ts` → `buildWhatsAppMessage(cart, settings)`, `buildWhatsAppUrl(...)`
  - Tests unitaires (Vitest) pour ces trois fichiers.
- Requêtes GROQ dans `sanity/lib/queries.ts`, typées avec TypeGen. Ne pas écrire de GROQ dans les composants.
- Le panier stocke `productId`, `patternCode` et `qty`. **Les prix sont recalculés** à partir des données actuelles, jamais repris tels quels du localStorage.
- Prix toujours formatés avec `Intl.NumberFormat('fr-FR')` + « F » (ex. `12 000 F`).
- Interface 100 % en français. Code (variables, fonctions) en anglais.
- Composants : `components/catalog/`, `components/cart/`, `components/ui/`.

---

## 12. Questions ouvertes (à confirmer avec le client)

- [x] Numéro WhatsApp de la boutique : 01 97 84 34 24 (`2290197843424`, saisi dans Sanity). TikTok : https://www.tiktok.com/@revet.deco
- [ ] Le palier « dès 6 » s'applique-t-il au total des rouleaux tous motifs confondus ? (hypothèse actuelle : oui)
- [ ] Format exact des codes motif existants (garder les codes actuels ou les renommer en `PP-M12`).
- [ ] Prix, unités et formats des autres produits (feuilles marbrées, sols, faux staff, panneaux 3D, tasseaux, pustone, sprays, rubans, articles de Noël).
- [ ] Les paliers existent-ils pour d'autres produits ?
- [ ] Adresse, horaires, réseaux sociaux, date d'ouverture.
- [ ] Fichiers sources du logo (SVG) et codes couleur exacts.
- [ ] Livraison : proposée ? Zones et frais à mentionner dans le message ?
