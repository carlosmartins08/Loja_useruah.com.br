import type { TermType } from '@/lib/terms-acceptance-store';

export function normalizeTermVersion(termType: TermType) {
  if (termType === 'artist_base') return process.env.TERM_VERSION_ARTIST_BASE?.trim() || 'v1';
  if (termType === 'industry_base') return process.env.TERM_VERSION_INDUSTRY_BASE?.trim() || 'v1';
  return process.env.TERM_VERSION_CONSUMER_BASE?.trim() || 'v1';
}
