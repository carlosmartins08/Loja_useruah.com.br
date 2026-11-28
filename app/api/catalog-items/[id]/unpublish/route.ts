import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageCatalog, getActorFromRequest } from '@/lib/access-control';
import { unpublishCatalogItem } from '@/lib/catalog-item-store';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

const MAX_CATALOG_TRANSITION_BODY_BYTES = 16 * 1024;

interface UnpublishPayload {
  reason: string;
}

function isValidPayload(payload: unknown): payload is UnpublishPayload {
  if (!payload || typeof payload !== 'object') return false;
  const body = payload as Record<string, unknown>;
  return typeof body.reason === 'string' && body.reason.trim().length > 0;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canManageCatalog(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await readJsonRequest(request, MAX_CATALOG_TRANSITION_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error', detail: 'reason_required' }, { status: 422 });
  }

  const { id } = await context.params;
  const result = await unpublishCatalogItem({ catalogItemId: id, reason: payload.reason });
  if (result.kind === 'not_found') return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (result.kind === 'missing_reason') return NextResponse.json({ error: 'validation_error', detail: 'reason_required' }, { status: 422 });
  if (result.kind !== 'updated') return NextResponse.json({ error: 'invalid_transition' }, { status: 409 });

  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'catalog_item_archived',
    entity_type: 'CatalogItem',
    entity_id: result.item.catalogItemId,
    previous_status: result.previous.publicationStatus,
    new_status: result.item.publicationStatus,
    reason: result.item.publicationReason ?? 'manual_unpublish',
  });

  return NextResponse.json({ ok: true, item: result.item }, { headers: PRIVATE_NO_STORE_HEADERS });
}
