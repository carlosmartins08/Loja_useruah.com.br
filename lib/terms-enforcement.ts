import { hasAcceptedTerms, type TermType } from '@/lib/terms-acceptance-store';
import { normalizeTermVersion } from '@/lib/term-version';
import { isTermPublished } from '@/lib/term-publication';

function isEnabled(envVar: string) {
  return process.env[envVar]?.toLowerCase() === 'true';
}

export function isTermsGateEnabledFor(stage: 'artist' | 'industry' | 'consumer') {
  if (stage === 'artist') return isEnabled('TERMS_ENFORCE_ARTIST');
  if (stage === 'industry') return isEnabled('TERMS_ENFORCE_INDUSTRY');
  return isEnabled('TERMS_ENFORCE_CONSUMER');
}

export async function validateTermsAcceptance(input: {
  userId: string;
  termType: TermType;
}): Promise<boolean> {
  if (!isTermPublished(input.termType)) return false;
  return hasAcceptedTerms({
    userId: input.userId,
    termType: input.termType,
    termVersion: normalizeTermVersion(input.termType),
  });
}
