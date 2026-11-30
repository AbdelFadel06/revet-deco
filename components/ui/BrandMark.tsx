import type { CSSProperties } from 'react'

/**
 * Logo officiel (fichiers de la designer, vectorisés dans public/brand/).
 * Dessiné par masque CSS : il prend la couleur du texte (`currentColor`),
 * donc doré sur fond brun, blanc sur les photos, brun sur fond clair.
 * - `logo`       : monogramme + nom + slogan
 * - `monogramme` : R&D dans l'arche (favicon, loader)
 * - `nom`        : « Revêt & Déco » seul
 * Fixer la HAUTEUR (ex. `h-10`) : la largeur suit les proportions.
 */
const RATIO = { logo: 2671 / 822, monogramme: 597 / 822, nom: 1950 / 294 } as const

export type BrandVariant = keyof typeof RATIO

export function BrandMark({
  variant,
  className = '',
  label,
}: {
  variant: BrandVariant
  className?: string
  /** Texte lu par les lecteurs d'écran ; sans label, le logo est décoratif. */
  label?: string
}) {
  const url = `url(/brand/${variant}.svg)`
  const style: CSSProperties = {
    aspectRatio: RATIO[variant],
    maskImage: url,
    WebkitMaskImage: url,
    maskSize: 'contain',
    WebkitMaskSize: 'contain',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
  }
  return (
    <span
      className={`inline-block shrink-0 bg-current ${className}`}
      style={style}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  )
}
