import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import {
  canManageCampaignProducts,
  canReadCampaign,
  isCampaignProductMutableStatus,
  projectCampaignForActor,
} from '@/lib/campaign-access';
import { getCampaign } from '@/lib/campaign-store';
import { getCatalogItem } from '@/lib/catalog-item-store';
import { linkCampaignProduct, listCampaignProducts, unlinkCampaignProduct } from '@/lib/campaign-product-store';
import { registrationActionErrorResponse } from '@/lib/registration-action-requirements';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { getCatalogDisplayPrice } from '@/lib/catalog-presentation';
import {
  createCampaignProductDeleteHandler,
  createCampaignProductPostHandler,
  isValidCampaignProductPayload,
  MAX_CAMPAIGN_PRODUCT_BODY_BYTES,
} from '@/lib/campaign-product-handlers';

async function toLinkResponse(campaignId: string) {
  const links = await Promise.all(
    (await listCampaignProducts(campaignId)).map(async (link) => {
      const item = await getCatalogItem(link.catalogItemId);
      return {
        ...link,
        item: item
          ? {
              catalogItemId: item.catalogItemId,
              name: item.name,
              price: item.price,
              displayPrice: getCatalogDisplayPrice(item),
              image: item.image,
              category: item.category,
              segment: item.segment,
              publicationStatus: item.publicationStatus,
            }
          : null,
      };
    })
  );

  return links;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  const campaign = await getCampaign(id);
  if (!campaign) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (!canReadCampaign(campaign, actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const links = await toLinkResponse(id);
  return NextResponse.json(
    { ok: true, campaign: projectCampaignForActor(campaign, actor), links },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

const postCampaignProduct = createCampaignProductPostHandler({
  getActor: getActorFromRequest,
  sameOriginMutationErrorResponse,
  getCampaign,
  canManageCampaignProducts,
  registrationActionErrorResponse,
  isCampaignProductMutableStatus,
  readJsonRequest,
  jsonRequestErrorResponse,
  getCatalogItem,
  linkCampaignProduct,
  appendAuditLog,
  getCatalogDisplayPrice,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return postCampaignProduct(request, id);
}

const deleteCampaignProduct = createCampaignProductDeleteHandler({
  getActor: getActorFromRequest,
  sameOriginMutationErrorResponse,
  getCampaign,
  canManageCampaignProducts,
  isCampaignProductMutableStatus,
  readJsonRequest,
  jsonRequestErrorResponse,
  unlinkCampaignProduct,
  appendAuditLog,
  json: (body, init) => NextResponse.json(body, init),
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return deleteCampaignProduct(request, id);
}
