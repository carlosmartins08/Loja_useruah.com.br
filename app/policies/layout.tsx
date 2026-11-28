import type { ReactNode } from 'react';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'Políticas de compra, trocas e devoluções',
  description: 'Consulte as regras operacionais de compra sob demanda, trocas, devoluções e atendimento da UseRuah.',
  path: '/policies',
});

export default function PoliciesLayout({ children }: { children: ReactNode }) {
  return children;
}
