import type { TermType } from '@/lib/terms-acceptance-store';

// A term is available for acceptance only after users can read its approved version.
// No role-specific instrument has an approved, versioned source available to users yet.
const PUBLISHED_TERM_TYPES: ReadonlySet<TermType> = new Set();

export function isTermPublished(termType: TermType) {
  return PUBLISHED_TERM_TYPES.has(termType);
}
