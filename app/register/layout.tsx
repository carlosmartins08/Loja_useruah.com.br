import type { ReactNode } from 'react';
import { createNonIndexablePageMetadata } from '@/lib/seo/metadata';

export const metadata = createNonIndexablePageMetadata({
  title: 'Criar conta',
  description: 'Crie uma conta UseRuah para iniciar seu cadastro.',
});

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return children;
}
