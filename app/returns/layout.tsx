import type { ReactNode } from 'react';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'Trocas e devoluções com pedido autenticado',
  description: 'Veja como iniciar uma solicitação de troca ou devolução usando seu pedido e o atendimento autenticado da UseRuah.',
  path: '/returns',
});

export default function ReturnsLayout({ children }: { children: ReactNode }) {
  return children;
}
