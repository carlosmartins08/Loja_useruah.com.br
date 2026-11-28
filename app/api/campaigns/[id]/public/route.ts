import { NextResponse } from 'next/server';
import { getPublicCampaignDetail } from '@/lib/campaign-public';
import { createPublicCampaignGetHandler } from '@/lib/public-campaign-get-handler';
import { NO_STORE_HEADERS } from '@/lib/http-cache';

const getPublicCampaign = createPublicCampaignGetHandler({
  getPublicCampaignDetail,
  json: (body, init) => NextResponse.json(body, init),
  noStoreHeaders: NO_STORE_HEADERS,
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return getPublicCampaign(id);
}
