import type { ReactNode } from 'react';
import { createNonIndexablePageMetadata } from '@/lib/seo/metadata';

export const metadata = createNonIndexablePageMetadata({
  title: 'Entrar na conta',
  description: 'Acesse sua conta UseRuah.',
});

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
