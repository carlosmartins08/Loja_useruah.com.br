import type { PublicCampaignDetail } from '@/lib/public-campaign-detail';

export interface PublicCampaignGetHandlerDependencies {
  getPublicCampaignDetail(campaignId: string): Promise<PublicCampaignDetail>;
  json(body: unknown, init?: ResponseInit): Response;
  noStoreHeaders: HeadersInit;
}

export function createPublicCampaignGetHandler(deps: PublicCampaignGetHandlerDependencies) {
  return async function GET(campaignId: string): Promise<Response> {
    const detail = await deps.getPublicCampaignDetail(campaignId);
    return deps.json(detail, {
      ...(detail.state === 'not_found' ? { status: 404 } : {}),
      headers: deps.noStoreHeaders,
    });
  };
}
