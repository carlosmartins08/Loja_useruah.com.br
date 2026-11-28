import type { CampaignProductRecord } from '@/lib/campaign-product-store';
import type { CatalogItemRecord } from '@/lib/catalog-item-store';
import type { CampaignDateWindowState } from '@/lib/campaign-availability';

export interface CampaignReadinessBlocker {
  code: 'NO_LINKED_PRODUCTS' | 'NO_PUBLISHED_LINKED_PRODUCTS' | 'IMPACT_REVIEW_PENDING' | 'IMPACT_REVIEW_REJECTED' | 'PUBLIC_STOREFRONT_OFFLINE';
  message: string;
}

export interface CampaignProductReadinessDependencies {
  listCampaignProducts(campaignId: string): Promise<CampaignProductRecord[]>;
  getCatalogItem(catalogItemId: string): Promise<CatalogItemRecord | null>;
}

export interface CampaignProductRequirementGuardDependencies {
  getPublishedProductCount(campaignId: string): Promise<number>;
  json(body: unknown, init?: ResponseInit): Response;
}

export function isCampaignSubmitStatus(status: string) {
  return status === 'draft' || status === 'rejected';
}

export function isCampaignActivationStatus(status: string) {
  return status === 'pending_review' || status === 'paused';
}

export function hasPublishedLinkedCampaignProduct(publishedProductCount: number) {
  return publishedProductCount > 0;
}

export function canSubmitCampaign(status: string, publishedProductCount: number) {
  return isCampaignSubmitStatus(status) && hasPublishedLinkedCampaignProduct(publishedProductCount);
}

export function canActivateCampaign(
  status: string,
  publishedProductCount: number,
  hasPendingImpactReview: boolean,
  latestImpactRejected: boolean
) {
  return (
    isCampaignActivationStatus(status) &&
    hasPublishedLinkedCampaignProduct(publishedProductCount) &&
    !hasPendingImpactReview &&
    !latestImpactRejected
  );
}

export function createCampaignProductRequirementGuard(deps: CampaignProductRequirementGuardDependencies) {
  return async function requirePublishedProduct(input: {
    campaignId: string;
    action: 'submit' | 'activate';
    campaignStatus: string;
  }): Promise<Response | null> {
    const statusIsEligible = input.action === 'submit'
      ? isCampaignSubmitStatus(input.campaignStatus)
      : isCampaignActivationStatus(input.campaignStatus);
    if (!statusIsEligible) return null;

    const publishedProductCount = await deps.getPublishedProductCount(input.campaignId);
    if (hasPublishedLinkedCampaignProduct(publishedProductCount)) return null;

    return deps.json(
      { error: 'invalid_transition', detail: 'campaign_requires_published_product' },
      { status: 409 }
    );
  };
}

export function createCampaignProductReadinessReader(deps: CampaignProductReadinessDependencies) {
  return async function getCampaignProductReadiness(campaignId: string) {
    const links = await deps.listCampaignProducts(campaignId);
    const linkedProducts = await Promise.all(
      links.map(async (link) => ({
        link,
        item: await deps.getCatalogItem(link.catalogItemId),
      }))
    );

    return {
      linkedProducts,
      linkedProductCount: links.length,
      publishedProductCount: linkedProducts.filter((row) => row.item?.publicationStatus === 'published').length,
    };
  };
}

export function buildCampaignReadiness(input: {
  campaignStatus: string;
  dateWindowState: CampaignDateWindowState;
  linkedProductCount: number;
  publishedProductCount: number;
  hasPendingImpactReview: boolean;
  latestImpactRejected: boolean;
}) {
  const hasLinkedProducts = input.linkedProductCount > 0;
  const hasPublishedLinkedProducts = hasPublishedLinkedCampaignProduct(input.publishedProductCount);
  const isPublicStorefrontLive = input.campaignStatus === 'active' && input.dateWindowState === 'available';
  const blockers: CampaignReadinessBlocker[] = [];

  if (!hasLinkedProducts) {
    blockers.push({
      code: 'NO_LINKED_PRODUCTS',
      message: 'Sem produtos vinculados na vitrine desta campanha.',
    });
  } else if (!hasPublishedLinkedProducts) {
    blockers.push({
      code: 'NO_PUBLISHED_LINKED_PRODUCTS',
      message: 'A vitrine não possui CatalogItem publicado e vinculado.',
    });
  }

  if (input.hasPendingImpactReview) {
    blockers.push({
      code: 'IMPACT_REVIEW_PENDING',
      message: 'Existe impact review pendente para esta campanha.',
    });
  }

  if (input.latestImpactRejected) {
    blockers.push({
      code: 'IMPACT_REVIEW_REJECTED',
      message: 'A última decisão de impacto foi rejeitada.',
    });
  }

  if (!isPublicStorefrontLive) {
    blockers.push({
      code: 'PUBLIC_STOREFRONT_OFFLINE',
      message: 'A vitrine pública está indisponível pelo status ou pela janela de datas.',
    });
  }

  return {
    hasLinkedProducts,
    hasPublishedLinkedProducts,
    publishedProductCount: input.publishedProductCount,
    hasPendingImpactReview: input.hasPendingImpactReview,
    latestImpactRejected: input.latestImpactRejected,
    isPublicStorefrontLive,
    canSubmit: canSubmitCampaign(input.campaignStatus, input.publishedProductCount),
    canActivate: canActivateCampaign(
      input.campaignStatus,
      input.publishedProductCount,
      input.hasPendingImpactReview,
      input.latestImpactRejected
    ),
    canPause: input.campaignStatus === 'active',
    canClose: input.campaignStatus === 'active' || input.campaignStatus === 'paused',
    blockers,
  };
}
