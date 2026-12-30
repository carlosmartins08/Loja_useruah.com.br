import { isVisualRuntime } from '@/components/shop/VisualCatalog';
import type { Metadata, Viewport } from 'next';
import { DEFAULT_OPEN_GRAPH_IMAGE } from '@/lib/seo/metadata';
import Link from 'next/link';
import Image from 'next/image';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FFFFFF',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://useruah.com.br'),
  title: {
    default: 'UseRuah | Moda Cristã com Propósito',
    template: '%s | UseRuah'
  },
  description: 'Conectando a comunidade cristã através da moda autoral e design com propósito. O sopro da criação em cada detalhe.',
  keywords: ['moda cristã', 'UseRuah', 'lifestyle cristão', 'roupas cristãs', 'design autoral', 'comunidade cristã'],
  authors: [{ name: 'UseRuah' }],
  creator: 'UseRuah',
  publisher: 'UseRuah',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    url: 'https://useruah.com.br',
    title: 'UseRuah | Moda Cristã com Propósito',
    description: 'Conectando a comunidade cristã através da moda autoral e design com propósito.',
    siteName: 'UseRuah',
    images: [DEFAULT_OPEN_GRAPH_IMAGE],
  },
  icons: {
    icon: [
      { url: '/brand/92ppi/logo-mark-dark16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/brand/92ppi/logo-mark-dark32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    shortcut: ['/brand/92ppi/logo-mark-dark32x32.png'],
    apple: [{ url: '/brand/92ppi/logo-mark-dark180x180.png', sizes: '180x180', type: 'image/png' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'UseRuah | Moda Cristã com Propósito',
    description: 'Conectando a comunidade cristã através da moda autoral e design com propósito.',
    images: ['https://useruah.com.br/brand/92ppi/logo-wordmark-dark1200x630.jpg'],
  },
};

import { Suspense } from 'react';
import { KProvider } from '@/context/KProvider';
import { isKRuntime } from '@/lib/k-runtime';
import { CartProvider } from '@/context/CartContext';
import { UserProvider } from '@/context/UserContext';
import { CartDrawer } from '@/components/commerce/CartDrawer';
import { WhatsAppSticky } from '@/components/commerce/ProductInteractive';
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics';
import { ExitIntent } from '@/components/commerce/ExitIntent';

import { PageTransition } from '@/components/navigation/PageTransition';
import { BottomNav } from '@/components/navigation/BottomNav';
import { StyleGuideProvider } from '@/context/StyleGuideContext';
import { MotionPreferenceProvider } from '@/components/providers/MotionPreferenceProvider';

import { headers } from 'next/headers';

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (process.env.USERUAH_DS || (process.env.USERUAH_DESIGN_VISUAL === '1' &&
      (await headers()).get('x-useruah-design') === '1')) {
    return <html lang="pt-BR"><body className="font-sans antialiased">{children}</body></html>;
  }
  const cart = isKRuntime();
  const visual = isVisualRuntime();
  const sha = visual ? process.env.USERUAH_VISUAL_SHA : undefined;
  const Provider = cart ? KProvider : CartProvider;
  const experimental = process.env.USERUAH_C2 === '1';
  return (
    <html lang="pt-BR">
       <body className="font-sans antialiased bg-white text-gray-900 overflow-x-hidden">
        <MotionPreferenceProvider>
          <Suspense fallback={null}>
            {!experimental && <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID || ''} />}
          </Suspense>
          <UserProvider>
            <Provider {...(cart && process.env.USERUAH_04A === '1' ? { simulation: true, recovery: process.env.USERUAH_04B === '1' } : {})}>
              <StyleGuideProvider>
                <PageTransition>
                  <div className="mobile-app-shell">
                    {visual && (
                      <header className="border-b border-ruah-100 bg-white text-ruah-950">
                        <div className="section-container flex flex-wrap items-center justify-between gap-3 py-3">
                          <Link href="/" aria-label="UseRuah · Início">
                            <Image src="/brand/SVG/logo-wordmark-dark.svg" width={96} height={40} alt="UseRuah" />
                          </Link>
                          <nav aria-label="Loja experimental" className="flex gap-4 text-sm underline underline-offset-4">
                            <Link className="py-3" href="/">Início</Link>
                            <Link className="py-3" href="/shop">Vitrine</Link>
                            <Link className="py-3" href="/cart">Carrinho</Link>
                          </nav>
                        </div>
                        <p className="bg-ruah-950 px-4 py-2 text-center text-xs text-white">
                          Ambiente de testes · Visual local · Commit{' '}
                          <code className="break-all">{sha && /^[a-f0-9]{40}$/.test(sha) ? sha : 'indisponível'}</code>
                        </p>
                      </header>
                    )}
                    {experimental && !visual && (
                      <header className="border-b border-ruah-100 bg-white">
                        <div className="section-container flex items-center justify-between py-4">
                          <Link href="/shop" aria-label="UseRuah · Voltar à vitrine">
                            <Image src="/brand/SVG/logo-wordmark-dark.svg" width={96} height={40} alt="UseRuah" />
                          </Link>
                          <span className="text-sm text-ruah-700">Ambiente de testes</span>
                          {cart && <Link className="p-2 underline" href="/cart">Carrinho</Link>}
                        </div>
                      </header>
                    )}
                    {children}
                  </div>
                </PageTransition>
                {(!experimental || cart) && <CartDrawer />}
                {!experimental && <BottomNav />}
                {!experimental && <WhatsAppSticky />}
                {!experimental && <ExitIntent />}
              </StyleGuideProvider>
            </Provider>
          </UserProvider>
        </MotionPreferenceProvider>
      </body>
    </html>
  );
}

