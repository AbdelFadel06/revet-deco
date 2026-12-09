import type { Metadata } from 'next'
import { CartView } from '@/components/cart/CartView'
import { getSettings } from '@/sanity/lib/data'

export const metadata: Metadata = {
  title: 'Panier',
  robots: { index: false },
}

export default async function CartPage() {
  const settings = await getSettings()
  return (
    // Page aussi haute que l'écran, même vide : le pied de page reste en bas, bien séparé.
    <div className="mx-auto min-h-[calc(100dvh-13rem)] w-full max-w-6xl px-4 pb-16 pt-10 sm:pt-14 lg:max-w-[100rem] lg:px-12 xl:px-20">
      <h1 className="font-serif text-4xl text-brown-900">Votre panier</h1>
      <div className="mt-16 sm:mt-20">
        <CartView shopName={settings?.shopName ?? 'Revêt & Déco'} whatsappNumber={settings?.whatsappNumber ?? null} />
      </div>
    </div>
  )
}
