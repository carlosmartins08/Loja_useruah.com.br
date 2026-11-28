import type { ReactNode } from 'react';
import { createPublicPageMetadata } from '@/lib/seo/metadata';

export const metadata = createPublicPageMetadata({
  title: 'Journal: direção criativa, produto e fé',
  description: 'Leituras da UseRuah sobre direção criativa, produto, fé e atmosfera da marca.',
  path: '/journal',
});

export default function JournalLayout({ children }: { children: ReactNode }) {
  return children;
}
