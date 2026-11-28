import type { UserRole } from '@/lib/auth-session';
import type { ImpactReviewDomain, ImpactReviewEntityType, ImpactReviewRecord } from '@/lib/impact-review-store';

const DOMAIN_BY_ENTITY_TYPE: Record<ImpactReviewEntityType, ImpactReviewDomain> = {
  CatalogItem: 'supplier_catalog',
  Campaign: 'campaign_growth',
  Payout: 'payout_finance',
  Refund: 'payout_finance',
  Chargeback: 'payout_finance',
};

export function getReadableImpactReviewDomains(role: UserRole | null | undefined): readonly ImpactReviewDomain[] | null {
  if (role === 'platform_admin') return null;
  if (role === 'finance_admin') return ['payout_finance'];
  if (role === 'curator') return ['supplier_catalog', 'campaign_growth'];
  return [];
}

export function canReadImpactReviewDomain(role: UserRole | null | undefined, domain: ImpactReviewDomain) {
  const readableDomains = getReadableImpactReviewDomains(role);
  return readableDomains === null || readableDomains.includes(domain);
}

export function canReadImpactReview(role: UserRole | null | undefined, review: ImpactReviewRecord) {
  if (role === 'platform_admin') return true;
  const entityDomain = DOMAIN_BY_ENTITY_TYPE[review.entityType];
  return entityDomain === review.domain && canReadImpactReviewDomain(role, entityDomain);
}

export function canReadImpactReviewRole(role: UserRole | null | undefined) {
  const readableDomains = getReadableImpactReviewDomains(role);
  return readableDomains === null || readableDomains.length > 0;
}
