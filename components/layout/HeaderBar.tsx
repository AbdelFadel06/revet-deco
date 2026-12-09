'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { ChevronRightIcon, PhoneIcon, SearchIcon, TikTokIcon, WhatsAppIcon } from '@/components/ui/icons'
import { BrandMark } from '@/components/ui/BrandMark'
import { formatBeninPhone } from '@/lib/format'
import { CartButton } from './CartButton'
import { SearchPanel } from './SearchPanel'

export interface NavLink {
  href: string
  /** Nom court (« Mur ») */
  label: string
  /** Nom complet (« Revêtement mural ») */
  title: string
  /** Produits de la catégorie (sous-menu du menu mobile) */
  children?: { href: string; label: string }[]
}

/** Vrai dès que la page a défilé de quelques pixels. */
function useScrolled(threshold = 24) {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('scroll', cb, { passive: true })
      return () => window.removeEventListener('scroll', cb)
    },
    () => window.scrollY > threshold,
    () => false,
  )
}

/**
 * En-tête transparent sur tout le site :
 * - sur les photos du hero (accueil, en haut) : fond transparent, texte blanc ;
 * - ailleurs ou dès qu'on défile : couleurs d'identité du footer
 *   (brun espresso légèrement translucide, logo or, liens crème).
 * Logo à gauche ; menus + panier à droite ; burger sur mobile.
 */
export function HeaderBar({ shopName, links, contact }: { shopName: string; links: NavLink[]; contact: MenuContact }) {
  const pathname = usePathname()
  const scrolled = useScrolled()
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const closeSearch = useCallback(() => setSearchOpen(false), [])
  // Recherche ouverte : l'en-tête prend son fond plein (lisible au-dessus du bloc).
  const overPhoto = pathname === '/' && !scrolled && !menuOpen && !searchOpen

  return (
    // Barre pleine largeur, collée en haut (la version « flottante » a été essayée puis abandonnée).
    <header
      className={`sticky top-0 z-40 transition-[background-color,color,box-shadow] duration-300 ${
        overPhoto
          ? 'bg-linear-to-b from-ink-900/45 to-transparent text-white'
          : 'bg-brown-900/95 text-cream-50 shadow-[0_1px_0_0_var(--color-gold-400)] backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:max-w-[100rem] lg:px-12 xl:px-20">
        <Link
          href="/"
          className={`flex items-center gap-2.5 ${overPhoto ? 'text-white' : 'text-gold-400'}`}
          aria-label={`${shopName} – accueil`}
        >
          <BrandMark variant="monogramme" className="h-10" />
          <BrandMark variant="nom" className="h-[1.1rem] sm:h-5" />
        </Link>

        <div className="flex items-center gap-1">
          <nav aria-label="Catégories" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {links.map((l) => {
                const active = pathname === l.href || pathname.startsWith(`${l.href}/`)
                return (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      title={l.title}
                      aria-current={active ? 'page' : undefined}
                      className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                        overPhoto
                          ? `text-white ${active ? 'bg-white/20' : 'hover:bg-white/15'}`
                          : active
                            ? 'bg-white/10 text-gold-400'
                            : 'text-cream-50/90 hover:bg-white/5 hover:text-gold-400'
                      }`}
                    >
                      {l.label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
          <button
            type="button"
            onClick={() => setSearchOpen((o) => !o)}
            aria-label="Rechercher un motif ou un produit"
            aria-expanded={searchOpen}
            className={`flex size-11 items-center justify-center rounded-xl transition ${
              overPhoto ? 'text-white hover:bg-white/15' : 'text-gold-400 hover:bg-white/5'
            }`}
          >
            <SearchIcon className="size-6" />
          </button>
          <CartButton tone={overPhoto ? 'light' : 'gold'} />
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className={`rounded-xl -mr-2 flex size-11 items-center justify-center transition duration-200 active:scale-90 md:hidden ${
              overPhoto ? 'hover:bg-white/15' : 'text-gold-400 hover:bg-white/5'
            }`}
            aria-label="Ouvrir le menu"
            aria-expanded={menuOpen}
            aria-controls="menu-mobile"
          >
            <BurgerIcon />
          </button>
        </div>
      </div>

      <SearchPanel open={searchOpen} onClose={closeSearch} />
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} links={links} shopName={shopName} contact={contact} />
    </header>
  )
}

/** Durée de l'animation d'ouverture / fermeture du menu (ms), alignée sur duration-300. */
const MENU_DURATION = 300

/**
 * Trois traits qui forment la croix (avec un demi-tour) quand le menu est ouvert,
 * c'est-à-dire quand un parent `group` porte data-state="open". Hors du menu, burger simple.
 */
function BurgerIcon() {
  const bar =
    'absolute left-0 h-0.5 w-6 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none'
  return (
    <span
      aria-hidden
      className="relative block size-6 transition-transform duration-300 ease-[cubic-bezier(0.65,0,0.35,1)] group-data-[state=open]:rotate-180 motion-reduce:transition-none"
    >
      <span className={`${bar} top-[5px] group-data-[state=open]:translate-y-[6px] group-data-[state=open]:rotate-45`} />
      <span className={`${bar} top-[11px] transition-[transform,opacity] group-data-[state=open]:scale-x-0 group-data-[state=open]:opacity-0`} />
      <span className={`${bar} top-[17px] group-data-[state=open]:-translate-y-[6px] group-data-[state=open]:-rotate-45`} />
    </span>
  )
}

export interface MenuContact {
  /** Numéro au format 229XXXXXXXXXX */
  whatsappNumber: string | null
  tiktok: string | null
  tagline: string | null
}

/**
 * Menu mobile qui descend du haut sur toute la largeur (2026-12-09) : fond brun espresso,
 * texte crème presque blanc (meilleur contraste), accents or ; catégories en accordéon
 * avec leurs produits, puis un bloc contact en bas.
 */
function MobileMenu({
  open,
  onClose,
  links,
  shopName,
  contact,
}: {
  open: boolean
  onClose: () => void
  links: NavLink[]
  shopName: string
  contact: MenuContact
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  // Catégorie dépliée (accordéon) : celle de la page en cours au départ.
  const [expanded, setExpanded] = useState<string | null>(
    () => links.find((l) => pathname === l.href || pathname.startsWith(`${l.href}/`))?.href ?? null,
  )

  // Animation pilotée en JS (fiable sur tous les téléphones, y compris les Safari
  // qui ignorent @starting-style) : la modale native s'ouvre d'abord, puis l'état
  // « open » est posé deux images plus tard pour que la transition se joue ;
  // à la fermeture, l'état repasse à « closed » et la modale ne se ferme
  // qu'une fois l'animation terminée.
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      if (!d.open) d.showModal()
      // showModal() place le focus dans le panneau encore hors écran : le navigateur
      // ferait défiler la modale pour le montrer (le panneau partait trop loin puis
      // revenait). overflow: clip l'en empêche ; on remet aussi le défilement à zéro.
      d.scrollLeft = 0
      d.scrollTop = 0
      let raf2 = 0
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => (d.dataset.state = 'open'))
      })
      return () => {
        cancelAnimationFrame(raf1)
        cancelAnimationFrame(raf2)
      }
    }
    d.dataset.state = 'closed'
    const t = window.setTimeout(() => d.open && d.close(), MENU_DURATION)
    return () => window.clearTimeout(t)
  }, [open])

  const phone = contact.whatsappNumber
  const contactLink = 'flex min-h-11 items-center gap-3 text-sm text-cream-50/90 transition hover:text-gold-400'
  // Apparition en cascade des éléments à l'ouverture (rien à la fermeture).
  const stagger = (i: number) => ({ '--d': `${150 + i * 50}ms` }) as CSSProperties
  const item =
    '-translate-y-3 opacity-0 transition duration-500 ease-out group-data-[state=open]:translate-y-0 group-data-[state=open]:opacity-100 group-data-[state=open]:[transition-delay:var(--d)] motion-reduce:transition-none'

  return (
    <dialog
      id="menu-mobile"
      ref={ref}
      data-state="closed"
      onClose={onClose}
      // Échap : on ferme avec l'animation au lieu de la fermeture immédiate.
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      aria-label="Menu"
      className="group fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-clip bg-transparent p-0 backdrop:bg-transparent md:hidden"
    >
      {/* Fond assombri, en fondu */}
      <div
        aria-hidden
        onClick={onClose}
        className="absolute inset-0 bg-ink-900/45 opacity-0 transition-opacity duration-300 ease-out group-data-[state=open]:opacity-100 motion-reduce:transition-none"
      />
      {/* Panneau plein écran qui descend du haut */}
      <div className="absolute inset-0 flex -translate-y-full flex-col overflow-clip bg-brown-900 text-cream-50 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[state=open]:translate-y-0 motion-reduce:transition-none">
        {/* En-tête du panneau (le bouton croix est posé au-dessus, à la place du burger) */}
        <div className="flex h-16 shrink-0 items-center px-4 sm:px-6">
          <span className="flex items-center gap-2.5 text-gold-400">
            <BrandMark variant="monogramme" className="h-10" />
            <BrandMark variant="nom" className="h-[1.1rem]" label={shopName} />
          </span>
        </div>
        <div className="mx-5 h-px bg-gold-400/40" aria-hidden />

        {/* Catégories */}
        <nav aria-label="Catégories" className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-4">
          <p className={`text-[0.7rem] uppercase tracking-[0.3em] text-gold-400 ${item}`} style={stagger(0)}>
            Nos univers
          </p>
          <ul className="mt-2">
            {links.map((l, i) => {
              const current = pathname === l.href || pathname.startsWith(`${l.href}/`)
              const heading = (
                <span className="min-w-0">
                  <span className={`block font-serif text-2xl leading-tight ${current ? 'text-gold-400' : 'text-cream-50'}`}>
                    {l.label}
                  </span>
                  {l.label !== l.title && <span className="block text-xs text-cream-50/70">{l.title}</span>}
                </span>
              )
              // Catégorie sans produit : simple lien.
              if (!l.children?.length) {
                return (
                  <li key={l.href} className={`border-b border-white/15 ${item}`} style={stagger(i + 1)}>
                    <Link href={l.href} onClick={onClose} className="flex min-h-16 items-center justify-between gap-3 py-2">
                      {heading}
                      <ChevronRightIcon className="size-5 shrink-0 text-gold-400" />
                    </Link>
                  </li>
                )
              }
              // Catégorie avec produits : accordéon qui se déplie en douceur.
              const isOpen = expanded === l.href
              const panelId = `sous-menu-${i}`
              return (
                <li key={l.href} className={`border-b border-white/15 ${item}`} style={stagger(i + 1)}>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : l.href)}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    className="flex min-h-16 w-full items-center justify-between gap-3 py-2 text-left"
                  >
                    {heading}
                    <ChevronRightIcon
                      className={`size-5 shrink-0 text-gold-400 transition-transform duration-300 ease-out ${isOpen ? 'rotate-90' : ''}`}
                    />
                  </button>
                  <div
                    id={panelId}
                    inert={!isOpen}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <ul className="ml-1 overflow-hidden border-l-2 border-gold-400/50 pl-4">
                      {l.children.map((c) => (
                        <li key={c.href}>
                          <Link
                            href={c.href}
                            onClick={onClose}
                            aria-current={pathname === c.href ? 'page' : undefined}
                            className="flex min-h-11 items-center text-[0.95rem] text-cream-50/90 transition hover:text-gold-400 aria-[current=page]:font-semibold aria-[current=page]:text-gold-400"
                          >
                            {c.label}
                          </Link>
                        </li>
                      ))}
                      <li className="pb-4">
                        <Link
                          href={l.href}
                          onClick={onClose}
                          className="flex min-h-11 items-center gap-1 text-sm font-semibold text-gold-400"
                        >
                          Tout voir <ChevronRightIcon className="size-4" />
                        </Link>
                      </li>
                    </ul>
                  </div>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Contact */}
        {(phone || contact.tiktok) && (
          <div style={stagger(links.length + 1)} className={`${item} shrink-0 border-t border-white/15 bg-ink-900/25 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4`}>
            <p className="text-[0.7rem] uppercase tracking-[0.3em] text-gold-400">Contact</p>
            <ul className="mt-1">
              {phone && (
                <>
                  <li>
                    <a href={`tel:+${phone}`} className={contactLink}>
                      <PhoneIcon className="size-5 text-gold-400" />
                      {formatBeninPhone(phone)}
                    </a>
                  </li>
                  <li>
                    <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener" className={contactLink}>
                      <WhatsAppIcon className="size-5 text-gold-400" />
                      Écrire sur WhatsApp
                    </a>
                  </li>
                </>
              )}
              {contact.tiktok && (
                <li>
                  <a href={contact.tiktok} target="_blank" rel="noopener" className={contactLink}>
                    <TikTokIcon className="size-5 text-gold-400" />
                    Suivez-nous sur TikTok
                  </a>
                </li>
              )}
            </ul>
            {contact.tagline && <p className="mt-2 font-serif text-sm italic text-cream-50/60">{contact.tagline}</p>}
          </div>
        )}
      </div>

      {/* Bouton fixe, exactement à la place du burger de l'en-tête : le burger se change en croix */}
      <div className="pointer-events-none absolute inset-x-0 top-0">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-end px-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto rounded-xl -mr-2 flex size-11 items-center justify-center text-gold-400 transition active:scale-90 hover:bg-white/5"
            aria-label="Fermer le menu"
          >
            <BurgerIcon />
          </button>
        </div>
      </div>
    </dialog>
  )
}
