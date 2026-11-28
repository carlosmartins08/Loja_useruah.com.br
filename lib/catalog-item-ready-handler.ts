import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { CatalogItemRecord } from '@/lib/catalog-item-store';
import type { ImpactReviewRecord } from '@/lib/impact-review-store';
import type { JsonRequestBody } from '@/lib/json-request';
import { getCatalogImpactReviewBlocker } from '@/lib/catalog-impact-review-guard';
import { hasOnlyKeys } from '@/lib/object-validation';

const MAX_CATALOG_TRANSITION_BODY_BYTES = 16 * 1024;

interface ReadyPayload {
  reason?: string;
}

type ReadyResult =
  | { kind: 'not_found' }
  | { kind: 'invalid_transition'; item: CatalogItemRecord }
  | { kind: 'already_ready'; item: CatalogItemRecord }
  | { kind: 'updated'; previous: CatalogItemRecord; item: CatalogItemRecord };

export interface CatalogItemReadyHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canManageCatalog(actor: AccessActor | null): boolean;
  readJsonRequest(request: Request, maxBytes: number, options: { allowEmptyBody: true }): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  getCatalogItem(catalogItemId: string): Promise<CatalogItemRecord | null>;
  getPendingImpactReviewByEntity(entityType: 'CatalogItem', entityId: string): Promise<ImpactReviewRecord | null>;
  getLatestImpactReviewByEntity(entityType: 'CatalogItem', entityId: string): Promise<ImpactReviewRecord | null>;
  markCatalogItemReady(input: { catalogItemId: string; reason?: string }): Promise<ReadyResult>;
  appendAuditLog(input: Omit<AuditLogRecord, 'id' | 'created_at'>): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

function isValidPayload(payload: unknown): payload is ReadyPayload {
  if (payload === undefined) return true;
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const body = payload as Record<string, unknown>;
  return hasOnlyKeys(body, ['reason']) && (body.reason === undefined || typeof body.reason === 'string');
}

export function createCatalogItemReadyHandler(deps: CatalogItemReadyHandlerDependencies) {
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

      // The target state is a read-only idempotent success; stale governance records do not undo it.
      if (current.publicationStatus === 'ready') {
        return deps.json({ ok: true, item: current, reused: true }, { headers: deps.privateNoStoreHeaders });
      }
      if (current.publicationStatus !== 'draft' && current.publicationStatus !== 'pending_review') {
        return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const reviewBlocker = await getCatalogImpactReviewBlocker(id, deps);
      if (reviewBlocker) {
        return deps.json(
          { error: 'invalid_transition', ...reviewBlocker },
          { status: 409, headers: deps.privateNoStoreHeaders }
        );
      }

      const result = await deps.markCatalogItemReady({ catalogItemId: id, reason: payload.reason });
      if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'invalid_transition') return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'already_ready') {
        return deps.json({ ok: true, item: result.item, reused: true }, { headers: deps.privateNoStoreHeaders });
      }

      deps.appendAuditLog({
        actor_id: actor.actorId,
        actor_role: actor.actorRole,
        action: 'catalog_item_ready',
        entity_type: 'CatalogItem',
        entity_id: result.item.catalogItemId,
        previous_status: result.previous.publicationStatus,
        new_status: result.item.publicationStatus,
        reason: result.item.publicationReason ?? 'catalog_ready',
      });

      return deps.json({ ok: true, item: result.item }, { headers: deps.privateNoStoreHeaders });
    } catch {
      return deps.json({ error: 'catalog_persistence_unavailable' }, { status: 503, headers: deps.privateNoStoreHeaders });
    }
  };
}
