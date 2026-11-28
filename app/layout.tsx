import type { Metadata, Viewport } from 'next';
import { DEFAULT_OPEN_GRAPH_IMAGE } from '@/lib/seo/metadata';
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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
       <body className="font-sans antialiased bg-white text-gray-900 overflow-x-hidden">
        <MotionPreferenceProvider>
          <Suspense fallback={null}>
            <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID || ''} />
          </Suspense>
          <UserProvider>
            <CartProvider>
              <StyleGuideProvider>
                <PageTransition>
                  <div className="mobile-app-shell">
                    {children}
                  </div>
                </PageTransition>
                <CartDrawer />
                <BottomNav />
                <WhatsAppSticky />
                <ExitIntent />
              </StyleGuideProvider>
            </CartProvider>
          </UserProvider>
        </MotionPreferenceProvider>
      </body>
    </html>
  );
}

