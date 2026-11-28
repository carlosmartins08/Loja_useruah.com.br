import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { CampaignRecord } from '@/lib/campaign-store';
import type { ImpactReviewRecord } from '@/lib/impact-review-store';
import type { JsonRequestBody } from '@/lib/json-request';

interface RejectPayload { reason: string }
type TransitionResult =
  | { kind: 'not_found' }
  | { kind: 'invalid_transition'; campaign?: CampaignRecord }
  | { kind: 'updated'; previous: CampaignRecord; campaign: CampaignRecord };

export interface CampaignRejectHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canModerateCampaigns(role: AccessActor['actorRole'] | null | undefined): boolean;
  readJsonRequest(request: Request, maxBytes: number): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  getCampaign(campaignId: string): Promise<CampaignRecord | null>;
  getPendingImpactReviewByEntity(entityType: 'Campaign', entityId: string): Promise<ImpactReviewRecord | null>;
  updateCampaignStatus(input: { campaignId: string; from: CampaignRecord['status'][]; to: 'rejected' }): Promise<TransitionResult>;
  appendAuditLog(input: Omit<AuditLogRecord, 'id' | 'created_at'>): unknown;
  campaignStatusSuccessPayload(campaign: CampaignRecord, actor: AccessActor): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

const MAX_CAMPAIGN_BODY_BYTES = 32 * 1024;

function parsePayload(value: unknown): RejectPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  return typeof body.reason === 'string' && body.reason.trim().length > 0
    ? { reason: body.reason.trim() }
    : null;
}

export function createCampaignRejectHandler(deps: CampaignRejectHandlerDependencies) {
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
    if (!deps.canModerateCampaigns(actor.actorRole)) {
      return deps.json({ error: 'forbidden' }, { status: 403, headers: deps.privateNoStoreHeaders });
    }

    const body = await deps.readJsonRequest(request, MAX_CAMPAIGN_BODY_BYTES);
    if (!body.ok) {
      const failure = deps.jsonRequestErrorResponse(body.reason);
      return deps.json({ error: failure.error }, { status: failure.status, headers: deps.privateNoStoreHeaders });
    }
    const payload = parsePayload(body.value);
    if (!payload) return deps.json({ error: 'validation_error' }, { status: 422, headers: deps.privateNoStoreHeaders });

    try {
      const { id } = await context.params;
      const campaign = await deps.getCampaign(id);
      if (!campaign) return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (campaign.status !== 'pending_review') {
        return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const pendingReview = await deps.getPendingImpactReviewByEntity('Campaign', id);
      if (pendingReview) {
        return deps.json({ error: 'invalid_transition', detail: 'impact_review_pending', reviewId: pendingReview.reviewId }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      const result = await deps.updateCampaignStatus({ campaignId: id, from: ['pending_review'], to: 'rejected' });
      if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404, headers: deps.privateNoStoreHeaders });
      if (result.kind === 'invalid_transition') {
        return deps.json({ error: 'invalid_transition' }, { status: 409, headers: deps.privateNoStoreHeaders });
      }

      deps.appendAuditLog({
        actor_id: actor.actorId,
        actor_role: actor.actorRole,
        action: 'campaign.rejected',
        entity_type: 'Campaign',
        entity_id: result.campaign.campaignId,
        previous_status: result.previous.status,
        new_status: result.campaign.status,
        reason: payload.reason,
      });

      return deps.json(deps.campaignStatusSuccessPayload(result.campaign, actor), { headers: deps.privateNoStoreHeaders });
    } catch {
      return deps.json({ error: 'campaign_persistence_unavailable' }, { status: 503, headers: deps.privateNoStoreHeaders });
    }
  };
}
