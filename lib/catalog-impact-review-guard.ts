import type { ImpactReviewRecord } from '@/lib/impact-review-store';

export interface CatalogImpactReviewReader {
  getPendingImpactReviewByEntity(entityType: 'CatalogItem', entityId: string): Promise<ImpactReviewRecord | null>;
  getLatestImpactReviewByEntity(entityType: 'CatalogItem', entityId: string): Promise<ImpactReviewRecord | null>;
}

export type CatalogImpactReviewBlocker =
  | { detail: 'impact_review_pending'; reviewId: string; dueAt: string }
  | { detail: 'impact_review_rejected'; reviewId: string };

export async function getCatalogImpactReviewBlocker(entityId: string, reader: CatalogImpactReviewReader) {
  const pendingReview = await reader.getPendingImpactReviewByEntity('CatalogItem', entityId);
  if (pendingReview) {
    return {
      detail: 'impact_review_pending',
      reviewId: pendingReview.reviewId,
      dueAt: pendingReview.dueAt,
    } satisfies CatalogImpactReviewBlocker;
  }

  const latestReview = await reader.getLatestImpactReviewByEntity('CatalogItem', entityId);
  if (latestReview?.status === 'rejected') {
    return {
      detail: 'impact_review_rejected',
      reviewId: latestReview.reviewId,
    } satisfies CatalogImpactReviewBlocker;
  }

  return null;
}
