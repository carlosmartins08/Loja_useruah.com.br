import type { AccessActor } from '@/lib/access-control';
import type { ArtworkRecord } from '@/lib/artwork-store';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { CatalogItemBusinessRuleInput, CatalogItemRecord } from '@/lib/catalog-item-store';
import type { ImpactReviewRecord } from '@/lib/impact-review-store';
import type { JsonRequestBody } from '@/lib/json-request';
import { getCatalogImpactReviewBlocker } from '@/lib/catalog-impact-review-guard';
import { hasOnlyKeys } from '@/lib/object-validation';

const MAX_CATALOG_TRANSITION_BODY_BYTES = 16 * 1024;

interface PublishPayload {
  reason?: string;
}

type PublishResult =
  | { kind: 'not_found' }
  | { kind: 'invalid_transition'; item: CatalogItemRecord }
  | { kind: 'already_published'; item: CatalogItemRecord }
  | { kind: 'updated'; previous: CatalogItemRecord; item: CatalogItemRecord };

export interface CatalogItemPublishHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canManageCatalog(actor: AccessActor | null): boolean;
  readJsonRequest(request: Request, maxBytes: number, options: { allowEmptyBody: true }): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  getPendingImpactReviewByEntity(entityType: 'CatalogItem', entityId: string): Promise<ImpactReviewRecord | null>;
  getLatestImpactReviewByEntity(entityType: 'CatalogItem', entityId: string): Promise<ImpactReviewRecord | null>;
  getCatalogItem(catalogItemId: string): Promise<CatalogItemRecord | null>;
  getArtwork(artworkId: string): Promise<ArtworkRecord | null>;
  validateCatalogItemBusinessRules(input: CatalogItemBusinessRuleInput): unknown[];
  publishCatalogItem(input: { catalogItemId: string; reason?: string }): Promise<PublishResult>;
  appendAuditLog(input: Omit<AuditLogRecord, 'id' | 'created_at'>): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

function isValidPayload(payload: unknown): payload is PublishPayload {
  if (payload === undefined) return true;
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const body = payload as Record<string, unknown>;
  return hasOnlyKeys(body, ['reason']) && (body.reason === undefined || typeof body.reason === 'string');
}

export function createCatalogItemPublishHandler(deps: CatalogItemPublishHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;

    const actor = deps.getActor(request);
    if (!actor) {
      return deps.json({ error: 'unauthorized' }, { status: 401, headers: deps.privateNoStoreHeaders });
    }
    if (!deps.canManageCatalog(actor)) {
      return deps.json({ error: 'forbidden' }, { status: 403, headers: deps.privateNoStoreHeaders });
    }

    const body = await deps.readJsonRequest(request, MAX_CATALOG_TRANSITION_BODY_BYTES, { allowEmptyBody: true });
    if (!body.ok) {
      const failure = deps.jsonRequestErrorResponse(body.reason);
      return deps.json({ error: failure.error }, { status: failure.status, headers: deps.privateNoStoreHeaders });
    }
    const payload = body.value === undefined ? {} : body.value;
    if (!isValidPayload(payload)) {
      return deps.json({ error: 'validation_error' }, { status: 422, headers: deps.privateNoStoreHeaders });
    }

    try {
      const { id } = await context.params;
      const current = await deps.getCatalogItem(id);
      if (!current) return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });

      // Publishing an item already in the target state is a read-only idempotent success.
      // Resolve it before governance reads so stale review records cannot turn it into a failure.
      if (current.publicationStatus === 'published') {
        return deps.json({ ok: true, item: current, reused: true }, { headers: deps.privateNoStoreHeaders });
      }
      if (current.publicationStatus !== 'ready') {
        return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const reviewBlocker = await getCatalogImpactReviewBlocker(id, deps);
      if (reviewBlocker?.detail === 'impact_review_pending') {
        return deps.json(
          { error: 'invalid_transition', ...reviewBlocker },
          { status: 409, headers: deps.privateNoStoreHeaders }
        );
      }
      if (reviewBlocker?.detail === 'impact_review_rejected') {
        return deps.json(
          { error: 'invalid_transition', ...reviewBlocker },
          { status: 409, headers: deps.privateNoStoreHeaders }
        );
      }

      const artwork = await deps.getArtwork(current.artworkId);
      if (!artwork) return deps.json({ error: 'artwork_not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (artwork.status === 'rejected') {
        return deps.json({ error: 'invalid_transition', detail: 'rejected_artwork_cannot_be_published' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }
      if (artwork.status !== 'approved') {
        return deps.json({ error: 'invalid_transition', detail: 'artwork_must_be_approved' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const applicability = artwork.metadata.applicability;
      if (applicability?.allowedProductBaseIds?.length && !applicability.allowedProductBaseIds.includes(current.productBaseId)) {
        return deps.json({ error: 'invalid_transition', detail: 'artwork_not_allowed_for_product_base' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }
      if (applicability?.blockedProductBaseIds?.includes(current.productBaseId)) {
        return deps.json({ error: 'invalid_transition', detail: 'artwork_blocked_for_product_base' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const policy = current.pricingPolicy;
      if (!policy) {
        return deps.json({ error: 'invalid_transition', detail: 'pricing_policy_required' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }
      if (policy.promoPriceFloor < policy.minPrice) {
        return deps.json({ error: 'invalid_transition', detail: 'promo_floor_below_min_price' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }
      if (current.price < policy.minPrice) {
        return deps.json({ error: 'invalid_transition', detail: 'catalog_price_below_min_price' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }
      if (current.variants.some((row) => row.price < policy.minPrice)) {
        return deps.json({ error: 'invalid_transition', detail: 'variant_price_below_min_price' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const businessRuleIssues = deps.validateCatalogItemBusinessRules({
        image: current.image,
        colorImages: current.colorImages,
        installmentCount: current.installmentCount,
        price: current.price,
        variants: current.variants,
      });
      if (businessRuleIssues.length > 0) {
        return deps.json(
          { error: 'invalid_transition', detail: 'catalog_business_rules_failed', issues: businessRuleIssues },
          { status: 409, headers: deps.privateNoStoreHeaders }
        );
      }

      const result = await deps.publishCatalogItem({ catalogItemId: id, reason: payload.reason });
      if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'invalid_transition') return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'already_published') {
        return deps.json({ ok: true, item: result.item, reused: true }, { headers: deps.privateNoStoreHeaders });
      }

      deps.appendAuditLog({
        actor_id: actor.actorId,
        actor_role: actor.actorRole,
        action: 'catalog_item_published',
        entity_type: 'CatalogItem',
        entity_id: result.item.catalogItemId,
        previous_status: result.previous.publicationStatus,
        new_status: result.item.publicationStatus,
        reason: result.item.publicationReason ?? 'manual_publish',
      });

      return deps.json({ ok: true, item: result.item }, { headers: deps.privateNoStoreHeaders });
    } catch {
      return deps.json({ error: 'catalog_persistence_unavailable' }, { status: 503, headers: deps.privateNoStoreHeaders });
    }
  };
}
