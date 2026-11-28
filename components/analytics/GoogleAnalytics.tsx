'use client';

import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { isPrivateRoleNamespacePath } from '@/lib/role-routing/role-namespaces';

export function GoogleAnalytics({ gaId }: { gaId: string }) {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);
  const [gaReady, setGaReady] = useState(false);
  const isPrivatePath = isPrivateRoleNamespacePath(pathname);
  const gaIdLiteral = JSON.stringify(gaId).replace(/</g, `${String.fromCharCode(92)}u003c`);
  const initialPathLiteral = JSON.stringify(pathname).replace(/</g, `${String.fromCharCode(92)}u003c`);

  useEffect(() => {
    if (!gaId || !gaReady || !window.gtag) return;

    const currentPath = window.location.pathname;
    if (isPrivateRoleNamespacePath(currentPath)) {
      lastTrackedPath.current = currentPath;
      return;
    }
    if (lastTrackedPath.current === currentPath) return;

    lastTrackedPath.current = currentPath;
    window.gtag('event', 'page_view', {
      page_path: currentPath,
      page_location: new URL(currentPath, window.location.origin).href,
      page_title: document.title,
    });
  }, [pathname, gaId, gaReady]);

  if (!gaId || isPrivatePath) return null;

  return (
    <>
      <Script
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
      />
      <Script
        id="google-analytics"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', ${gaIdLiteral}, {
              send_page_view: false,
              page_path: ${initialPathLiteral},
              page_location: window.location.origin + ${initialPathLiteral},
              page_title: 'UseRuah',
            });
          `,
        }}
        onReady={() => queueMicrotask(() => setGaReady(true))}
      />
    </>
  );
}

// Global declaration for TypeScript
declare global {
  type GTagCommand = 'config' | 'event' | 'js' | 'set';
  type GTagOptions = Record<string, string | number | boolean | undefined>;

  interface Window {
    gtag: (
      command: GTagCommand,
      targetId: string,
      options?: GTagOptions
    ) => void;
    dataLayer: unknown[];
  }
}

// Utility to track events
export const trackEvent = (action: string, category: string, label?: string, value?: number) => {
  if (typeof window !== 'undefined' && !isPrivateRoleNamespacePath(window.location.pathname) && window.gtag) {
    window.gtag('event', action, {
      event_category: category,
      event_label: label,
      value: value,
    });
  }
};
