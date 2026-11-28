import type { ReactNode } from 'react';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'Central de ajuda e atendimento',
  description: 'Encontre orientações sobre pedidos, prazos, trocas e atendimento da UseRuah.',
  path: '/help-center',
});

export default function HelpCenterLayout({ children }: { children: ReactNode }) {
  return children;
}
