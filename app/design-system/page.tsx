import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { designSystemAccess } from '@/lib/design-system-access';
import { designFonts } from './fonts';
import { Gallery } from './Gallery';
import './design.css';

export const metadata = {
  icons: { icon: 'data:,' }, robots: { index: false, follow: false }, title: 'Design System Vivo | UseRuah',
};

export default async function DesignSystem() {
  const access = designSystemAccess((await headers()).get('host'));
  if (!access) notFound();
  const label = access.working ? 'Trabalho local' : access.profile === 'preview' ? 'Prévia' : 'Visual local';
  return <div className={designFonts + ' ur-design'}>
    <Gallery status={label + ' · ' + access.sha.slice(0, 8)} />
  </div>;
}
