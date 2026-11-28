import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getCampaign } from '@/lib/campaign-store';
import { isCampaignPubliclyAvailable, getCampaignDateWindowState } from '@/lib/campaign-availability';
import { NO_STORE_HEADERS } from '@/lib/http-cache';

function redirectToInternalPath(path: string) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: path, ...NO_STORE_HEADERS },
  });
}

export async function GET(_request: Request, context: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await context.params;
  const campaign = await getCampaign(campaignId);
  const storefrontPath = `/shop?campaignId=${encodeURIComponent(campaignId)}`;

  if (!campaign || !isCampaignPubliclyAvailable(campaign)) {
    appendAuditLog({
      actor_id: 'public-visitor',
      actor_role: 'public',
      action: 'campaign.storefront_unavailable',
      entity_type: 'Campaign',
      entity_id: campaignId,
      reason: `status:${campaign?.status ?? 'not_found'}|window:${campaign ? getCampaignDateWindowState(campaign) : 'not_found'}|target:/shop`,
    });

    const response = redirectToInternalPath('/shop');
    response.cookies.set('ruah_campaign_id', '', {
      path: '/',
      maxAge: 0,
      sameSite: 'lax',
    });
    return response;
  }

  appendAuditLog({
    actor_id: 'public-visitor',
    actor_role: 'public',
    action: 'campaign.storefront_opened',
    entity_type: 'Campaign',
    entity_id: campaign.campaignId,
    reason: `target:${storefrontPath}`,
  });

  appendAuditLog({
    actor_id: 'public-visitor',
    actor_role: 'public',
    action: 'campaign.context_redirected',
    entity_type: 'Campaign',
    entity_id: campaign.campaignId,
    reason: `source:/c/${campaign.campaignId}/shop|target:${storefrontPath}`,
  });

  const response = redirectToInternalPath(storefrontPath);
  response.cookies.set('ruah_campaign_id', campaign.campaignId, {
    path: '/',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
