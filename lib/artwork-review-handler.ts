import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { ArtworkRecord } from '@/lib/artwork-store';
import type { JsonRequestBody } from '@/lib/json-request';

type ReviewAction = 'start-review' | 'approve' | 'reject';
type TransitionResult =
  | { kind: 'not_found' }
  | { kind: 'missing_reason' }
  | { kind: 'invalid_transition'; current?: ArtworkRecord }
  | { kind: 'updated'; previous: ArtworkRecord; artwork: ArtworkRecord };

interface ReviewPayload { reason: string }

interface ArtworkReviewHandlerBaseDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canReviewArtwork(actor: AccessActor | null): boolean;
  readJsonRequest(request: Request, maxBytes: number): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  appendAuditLog(input: Omit<AuditLogRecord, 'id' | 'created_at'>): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

export type ArtworkReviewHandlerDependencies = ArtworkReviewHandlerBaseDependencies & (
  | { action: 'start-review'; startArtworkReview(input: { artworkId: string }): Promise<TransitionResult> }
  | { action: 'approve' | 'reject'; updateArtworkReview(input: { artworkId: string; action: 'approve' | 'reject'; reason?: string }): Promise<TransitionResult> }
);

const MAX_REJECT_BODY_BYTES = 16 * 1024;

function hasReason(value: unknown): value is ReviewPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  return typeof body.reason === 'string' && body.reason.trim().length > 0;
}

function statusForAction(action: ReviewAction) {
  if (action === 'start-review') return { from: 'submitted', to: 'under_review', auditAction: 'artwork_review_started', auditReason: 'curation_review_started' } as const;
  if (action === 'approve') return { from: 'under_review', to: 'approved', auditAction: 'artwork_approved', auditReason: 'curation_approved' } as const;
  return { from: 'under_review', to: 'rejected', auditAction: 'artwork_rejected', auditReason: 'curation_rejected' } as const;
}

export function createArtworkReviewHandler(deps: ArtworkReviewHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) {
      const headers = new Headers(csrfError.headers);
      new Headers(deps.privateNoStoreHeaders).forEach((value, key) => headers.set(key, value));
      return new Response(csrfError.body, { status: csrfError.status, statusText: csrfError.statusText, headers });
    }

    const actor = deps.getActor(request);
    if (!actor) {
      return deps.json({ error: 'unauthorized' }, { status: 401, headers: deps.privateNoStoreHeaders });
    }
    if (!deps.canReviewArtwork(actor)) {
      return deps.json({ error: 'forbidden' }, { status: 403, headers: deps.privateNoStoreHeaders });
    }

    let reason: string | undefined;
    if (deps.action === 'reject') {
      const body = await deps.readJsonRequest(request, MAX_REJECT_BODY_BYTES);
      if (!body.ok) {
        const failure = deps.jsonRequestErrorResponse(body.reason);
        return deps.json({ error: failure.error }, { status: failure.status, headers: deps.privateNoStoreHeaders });
      }
      if (!hasReason(body.value)) {
        return deps.json({ error: 'validation_error', detail: 'reason_required' }, { status: 422, headers: deps.privateNoStoreHeaders });
      }
      reason = body.value.reason.trim();
    }

    try {
      const { id } = await context.params;
      const result = deps.action === 'start-review'
        ? await deps.startArtworkReview({ artworkId: id })
        : await deps.updateArtworkReview({ artworkId: id, action: deps.action, reason });

      if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'missing_reason') {
        return deps.json({ error: 'validation_error', detail: 'reason_required' }, { status: 422, headers: deps.privateNoStoreHeaders });
      }
      if (result.kind === 'invalid_transition') {
        const expected = statusForAction(deps.action);
        if (result.current?.status === expected.to) {
          return deps.json({ ok: true, artwork: result.current, reused: true }, { headers: deps.privateNoStoreHeaders });
        }
        return deps.json({ error: 'invalid_transition', currentStatus: result.current?.status }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const event = statusForAction(deps.action);
      deps.appendAuditLog({
        actor_id: actor?.actorId ?? 'unknown',
        actor_role: actor?.actorRole ?? 'unknown',
        action: event.auditAction,
        entity_type: 'Artwork',
        entity_id: result.artwork.artworkId,
        previous_status: result.previous.status,
        new_status: result.artwork.status,
        reason: deps.action === 'reject' ? result.artwork.reviewReason ?? reason ?? event.auditReason : event.auditReason,
      });
      return deps.json({ ok: true, artwork: result.artwork }, { headers: deps.privateNoStoreHeaders });
    } catch {
      // A store or audit failure can happen after a status write; the response does not imply rollback.
      return deps.json({ error: 'artwork_persistence_unavailable' }, { status: 503, headers: deps.privateNoStoreHeaders });
    }
  };
}
