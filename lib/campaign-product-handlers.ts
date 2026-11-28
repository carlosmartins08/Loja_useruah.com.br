import type { AccessActor } from '@/lib/access-control';
import type { CampaignRecord } from '@/lib/campaign-store';
import type { CatalogItemRecord } from '@/lib/catalog-item-store';
import type { CampaignProductRecord } from '@/lib/campaign-product-store';

export const MAX_CAMPAIGN_PRODUCT_BODY_BYTES = 32 * 1024;

export interface CampaignProductPayload {
  catalogItemId: string;
}

export function isValidCampaignProductPayload(payload: unknown): payload is CampaignProductPayload {
  if (!payload || typeof payload !== 'object') return false;
  const row = payload as Record<string, unknown>;
  return typeof row.catalogItemId === 'string' && row.catalogItemId.trim().length > 0;
}

export interface CampaignProductPostDependencies {
  getActor(request: Request): AccessActor | null;
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getCampaign(campaignId: string): Promise<CampaignRecord | null>;
  canManageCampaignProducts(campaign: CampaignRecord, actor: AccessActor | null): boolean;
  registrationActionErrorResponse(actorId: string, actorRole: AccessActor['actorRole'], action: 'manage_campaign_products'): Promise<Response | null>;
  isCampaignProductMutableStatus(status: CampaignRecord['status']): boolean;
  readJsonRequest(request: Request, maxBytes: number): Promise<{ ok: true; value: unknown } | { ok: false; reason: 'invalid_json' | 'payload_too_large' }>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  getCatalogItem(catalogItemId: string): Promise<CatalogItemRecord | null>;
  linkCampaignProduct(input: { campaignId: string; catalogItemId: string; linkedBy: string }): Promise<{ reused: boolean; link: CampaignProductRecord }>;
  appendAuditLog(input: {
    actor_id: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    previous_status: string;
    new_status: string;
    reason: string;
  }): unknown;
  getCatalogDisplayPrice(item: CatalogItemRecord): number;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

export function createCampaignProductPostHandler(deps: CampaignProductPostDependencies) {
  return async function POST(request: Request, campaignId: string): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;

    const actor = deps.getActor(request);
    if (!actor) {
      return deps.json({ error: 'unauthorized' }, { status: 401 });
    }

    const campaign = await deps.getCampaign(campaignId);
    if (!campaign) return deps.json({ error: 'not_found' }, { status: 404 });
    if (!deps.canManageCampaignProducts(campaign, actor)) {
      return deps.json({ error: 'forbidden' }, { status: 403 });
    }
    if (actor.actorRole === 'community_manager') {
      const eligibilityError = await deps.registrationActionErrorResponse(actor.actorId, actor.actorRole, 'manage_campaign_products');
      if (eligibilityError) return eligibilityError;
    }
    if (!deps.isCampaignProductMutableStatus(campaign.status)) {
      return deps.json({ error: 'invalid_transition', detail: 'campaign_products_locked' }, { status: 409 });
    }

    const body = await deps.readJsonRequest(request, MAX_CAMPAIGN_PRODUCT_BODY_BYTES);
    if (!body.ok) {
      const failure = deps.jsonRequestErrorResponse(body.reason);
      return deps.json({ error: failure.error }, { status: failure.status });
    }
    if (!isValidCampaignProductPayload(body.value)) {
      return deps.json({ error: 'validation_error' }, { status: 422 });
    }

    const item = await deps.getCatalogItem(body.value.catalogItemId.trim());
    if (!item) return deps.json({ error: 'catalog_item_not_found' }, { status: 404 });
    if (item.publicationStatus !== 'published') {
      return deps.json({ error: 'invalid_transition', detail: 'catalog_item_must_be_published' }, { status: 409 });
    }

    const result = await deps.linkCampaignProduct({
      campaignId,
      catalogItemId: item.catalogItemId,
      linkedBy: actor?.actorId ?? 'unknown',
    });

    if (!result.reused) {
      deps.appendAuditLog({
        actor_id: actor?.actorId ?? 'unknown',
        actor_role: actor?.actorRole ?? 'unknown',
        action: 'campaign.product_linked',
        entity_type: 'Campaign',
        entity_id: campaign.campaignId,
        previous_status: campaign.status,
        new_status: campaign.status,
        reason: `catalogItem:${item.catalogItemId}`,
      });
    }

    return deps.json(
      {
        ok: true,
        reused: result.reused,
        link: {
          ...result.link,
          item: {
            catalogItemId: item.catalogItemId,
            name: item.name,
            price: item.price,
            displayPrice: deps.getCatalogDisplayPrice(item),
            image: item.image,
            category: item.category,
            segment: item.segment,
            publicationStatus: item.publicationStatus,
          },
        },
      },
      { status: result.reused ? 200 : 201, headers: deps.privateNoStoreHeaders }
    );
  };
}

export interface CampaignProductDeleteDependencies {
  getActor(request: Request): AccessActor | null;
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getCampaign(campaignId: string): Promise<CampaignRecord | null>;
  canManageCampaignProducts(campaign: CampaignRecord, actor: AccessActor | null): boolean;
  isCampaignProductMutableStatus(status: CampaignRecord['status']): boolean;
  readJsonRequest(request: Request, maxBytes: number): Promise<{ ok: true; value: unknown } | { ok: false; reason: 'invalid_json' | 'payload_too_large' }>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  unlinkCampaignProduct(input: { campaignId: string; catalogItemId: string }): Promise<{ removed: boolean; link: CampaignProductRecord | null }>;
  appendAuditLog(input: {
    actor_id: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    previous_status: string;
    new_status: string;
    reason: string;
  }): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

export function createCampaignProductDeleteHandler(deps: CampaignProductDeleteDependencies) {
  return async function DELETE(request: Request, campaignId: string): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;

    const actor = deps.getActor(request);
    if (!actor) {
      return deps.json({ error: 'unauthorized' }, { status: 401 });
    }

    const campaign = await deps.getCampaign(campaignId);
    if (!campaign) return deps.json({ error: 'not_found' }, { status: 404 });
    if (!deps.canManageCampaignProducts(campaign, actor)) {
      return deps.json({ error: 'forbidden' }, { status: 403 });
    }
    if (!deps.isCampaignProductMutableStatus(campaign.status)) {
      return deps.json({ error: 'invalid_transition', detail: 'campaign_products_locked' }, { status: 409 });
    }

    const body = await deps.readJsonRequest(request, MAX_CAMPAIGN_PRODUCT_BODY_BYTES);
    if (!body.ok) {
      const failure = deps.jsonRequestErrorResponse(body.reason);
      return deps.json({ error: failure.error }, { status: failure.status });
    }
    if (!isValidCampaignProductPayload(body.value)) {
      return deps.json({ error: 'validation_error' }, { status: 422 });
    }

    const result = await deps.unlinkCampaignProduct({
      campaignId,
      catalogItemId: body.value.catalogItemId.trim(),
    });
    if (!result.removed || !result.link) {
      return deps.json({ error: 'not_found' }, { status: 404 });
    }

    deps.appendAuditLog({
      actor_id: actor?.actorId ?? 'unknown',
      actor_role: actor?.actorRole ?? 'unknown',
      action: 'campaign.product_unlinked',
      entity_type: 'Campaign',
      entity_id: campaign.campaignId,
      previous_status: campaign.status,
      new_status: campaign.status,
      reason: `catalogItem:${result.link.catalogItemId}`,
    });

    return deps.json({ ok: true, link: result.link }, { headers: deps.privateNoStoreHeaders });
  };
}
