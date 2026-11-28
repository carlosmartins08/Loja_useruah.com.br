import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { CampaignRecord, updateCampaignStatus } from '@/lib/campaign-store';
import type { JsonRequestBody } from '@/lib/json-request';

type CampaignTransitionInput = Parameters<typeof updateCampaignStatus>[0];
type CampaignTransitionResult = Awaited<ReturnType<typeof updateCampaignStatus>>;
type CampaignStatus = CampaignRecord['status'];
type AuditLogWriter = (input: Omit<AuditLogRecord, 'id' | 'created_at'>) => unknown;
type JsonResponder = (body: unknown, init?: ResponseInit) => Response;

interface CampaignStatusHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  updateCampaignStatus(input: CampaignTransitionInput): Promise<CampaignTransitionResult>;
  appendAuditLog: AuditLogWriter;
  json: JsonResponder;
  privateNoStoreHeaders: HeadersInit;
}

export interface CampaignCancelHandlerDependencies extends CampaignStatusHandlerDependencies {
  readJsonRequest(request: Request, maxBytes: number): Promise<JsonRequestBody>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
}

export interface CampaignPauseHandlerDependencies extends CampaignStatusHandlerDependencies {
  canModerateCampaigns(role: AccessActor['actorRole'] | null | undefined): boolean;
  campaignStatusSuccessPayload(campaign: CampaignRecord, actor: AccessActor | null): unknown;
}

const MAX_CAMPAIGN_BODY_BYTES = 32 * 1024;

interface CancelPayload {
  reason: string;
}

function parseCancelPayload(payload: unknown): CancelPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const row = payload as Record<string, unknown>;
  if (typeof row.reason !== 'string' || !row.reason.trim()) return null;
  return { reason: row.reason.trim() };
}

export function createCampaignCancelHandler(dependencies: CampaignCancelHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = dependencies.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;

    const actor = dependencies.getActor(request);
    if (!actor) return dependencies.json({ error: 'unauthorized' }, { status: 401 });
    if (actor.actorRole !== 'platform_admin') {
      return dependencies.json({ error: 'forbidden' }, { status: 403 });
    }

    const body = await dependencies.readJsonRequest(request, MAX_CAMPAIGN_BODY_BYTES);
    if (!body.ok) {
      const failure = dependencies.jsonRequestErrorResponse(body.reason);
      return dependencies.json({ error: failure.error }, { status: failure.status });
    }
    const payload = parseCancelPayload(body.value);
    if (!payload) return dependencies.json({ error: 'validation_error' }, { status: 422 });

    const { id } = await context.params;
    const result = await dependencies.updateCampaignStatus({
      campaignId: id,
      from: ['active', 'paused'] as CampaignStatus[],
      to: 'cancelled',
    });
    if (result.kind === 'not_found') return dependencies.json({ error: 'not_found' }, { status: 404 });
    if (result.kind === 'invalid_transition') {
      return dependencies.json({ error: 'invalid_transition' }, { status: 409 });
    }

    dependencies.appendAuditLog({
      actor_id: actor.actorId,
      actor_role: actor.actorRole,
      action: 'campaign.cancelled',
      entity_type: 'Campaign',
      entity_id: result.campaign.campaignId,
      previous_status: result.previous.status,
      new_status: result.campaign.status,
      reason: payload.reason,
    });

    return dependencies.json({ ok: true, campaign: result.campaign }, { headers: dependencies.privateNoStoreHeaders });
  };
}

export function createCampaignPauseHandler(dependencies: CampaignPauseHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = dependencies.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;

    const actor = dependencies.getActor(request);
    if (!actor) return dependencies.json({ error: 'unauthorized' }, { status: 401 });
    if (!dependencies.canModerateCampaigns(actor.actorRole)) {
      return dependencies.json({ error: 'forbidden' }, { status: 403 });
    }

    const { id } = await context.params;
    const result = await dependencies.updateCampaignStatus({ campaignId: id, from: ['active'], to: 'paused' });
    if (result.kind === 'not_found') return dependencies.json({ error: 'not_found' }, { status: 404 });
    if (result.kind === 'invalid_transition') {
      return dependencies.json({ error: 'invalid_transition' }, { status: 409 });
    }

    dependencies.appendAuditLog({
      actor_id: actor.actorId,
      actor_role: actor.actorRole,
      action: 'campaign.paused',
      entity_type: 'Campaign',
      entity_id: result.campaign.campaignId,
      previous_status: result.previous.status,
      new_status: result.campaign.status,
    });

    return dependencies.json(dependencies.campaignStatusSuccessPayload(result.campaign, actor), {
      headers: dependencies.privateNoStoreHeaders,
    });
  };
}
