import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { CatalogItemRecord } from '@/lib/catalog-item-store';
import type { JsonRequestBody } from '@/lib/json-request';

const MAX_CATALOG_TRANSITION_BODY_BYTES = 16 * 1024;

interface ReopenPayload {
  reason: string;
}

type ReopenResult =
  | { kind: 'not_found' }
  | { kind: 'missing_reason'; item: CatalogItemRecord }
  | { kind: 'invalid_transition'; item: CatalogItemRecord }
  | { kind: 'updated'; previous: CatalogItemRecord; item: CatalogItemRecord };

export interface CatalogItemReopenHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canManageCatalog(actor: AccessActor | null): boolean;
  readJsonRequest(request: Request, maxBytes: number): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  getCatalogItem(catalogItemId: string): Promise<CatalogItemRecord | null>;
  reopenCatalogItem(input: { catalogItemId: string; reason: string }): Promise<ReopenResult>;
  appendAuditLog(input: Omit<AuditLogRecord, 'id' | 'created_at'>): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

function isValidPayload(payload: unknown): payload is ReopenPayload {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const body = payload as Record<string, unknown>;
  return typeof body.reason === 'string' && body.reason.trim().length > 0;
}

export function createCatalogItemReopenHandler(deps: CatalogItemReopenHandlerDependencies) {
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

    const body = await deps.readJsonRequest(request, MAX_CATALOG_TRANSITION_BODY_BYTES);
    if (!body.ok) {
      const failure = deps.jsonRequestErrorResponse(body.reason);
      return deps.json({ error: failure.error }, { status: failure.status, headers: deps.privateNoStoreHeaders });
    }
    if (!isValidPayload(body.value)) {
      return deps.json({ error: 'validation_error', detail: 'reason_required' }, { status: 422, headers: deps.privateNoStoreHeaders });
    }

    try {
      const { id } = await context.params;
      const current = await deps.getCatalogItem(id);
      if (!current) return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });

      // Reopen is an ensure-draft action: a retry after a successful transition is read-only success.
      if (current.publicationStatus === 'draft') {
        return deps.json({ ok: true, item: current, reused: true }, { headers: deps.privateNoStoreHeaders });
      }
      if (current.publicationStatus !== 'archived') {
        return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const result = await deps.reopenCatalogItem({ catalogItemId: id, reason: body.value.reason });
      if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'missing_reason') {
        return deps.json({ error: 'validation_error', detail: 'reason_required' }, { status: 422, headers: deps.privateNoStoreHeaders });
      }
      if (result.kind === 'invalid_transition') {
        return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      deps.appendAuditLog({
        actor_id: actor.actorId,
        actor_role: actor.actorRole,
        action: 'catalog_item_reopened',
        entity_type: 'CatalogItem',
        entity_id: result.item.catalogItemId,
        previous_status: result.previous.publicationStatus,
        new_status: result.item.publicationStatus,
        reason: result.item.publicationReason ?? body.value.reason.trim(),
      });

      return deps.json({ ok: true, item: result.item }, { headers: deps.privateNoStoreHeaders });
    } catch {
      return deps.json({ error: 'catalog_persistence_unavailable' }, { status: 503, headers: deps.privateNoStoreHeaders });
    }
  };
}
