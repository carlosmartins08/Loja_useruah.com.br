import type { ReactNode } from 'react';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'Quem somos: a marca',
  description: 'Conheça a proposta, a direção criativa e a operação atual da UseRuah.',
  path: '/quem-somos',
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
