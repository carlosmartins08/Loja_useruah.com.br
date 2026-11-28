import { NextResponse } from 'next/server';
import { getActorFromRequest } from '@/lib/access-control';
import { canReadCampaign, canReadCampaignFinancialData } from '@/lib/campaign-access';
import { getCampaign } from '@/lib/campaign-store';
import { getCampaignOperationalDetail } from '@/lib/campaign-operational-detail';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const campaign = await getCampaign(id);
  if (!campaign) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  if (!canReadCampaign(campaign, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const canReadFinancialData = canReadCampaignFinancialData(campaign, actor);
  const detail = await getCampaignOperationalDetail(id, { includeFinancialData: canReadFinancialData });
  if (!detail) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ...detail }, { headers: PRIVATE_NO_STORE_HEADERS });
}
