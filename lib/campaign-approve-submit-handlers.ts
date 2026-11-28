import type { AccessActor } from '@/lib/access-control';
import type { AuditLogRecord } from '@/lib/audit-log-store';
import type { CampaignRecord, updateCampaignStatus } from '@/lib/campaign-store';
import type { ImpactReviewRecord } from '@/lib/impact-review-store';

type CampaignTransitionResult = Awaited<ReturnType<typeof updateCampaignStatus>>;

type AuditLogEntry = Omit<AuditLogRecord, 'id' | 'created_at'>;
type CampaignActivationInput = { campaignId: string; action: 'activate'; campaignStatus: string };
type CampaignSubmissionInput = { campaignId: string; action: 'submit'; campaignStatus: string };

export interface CampaignApproveHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  canModerateCampaigns(role: AccessActor['actorRole'] | null | undefined): boolean;
  getCampaign(campaignId: string): Promise<CampaignRecord | null>;
  isCampaignActivationStatus(status: string): boolean;
  getPendingImpactReviewByEntity(entityType: 'Campaign', entityId: string): Promise<ImpactReviewRecord | null>;
  getLatestImpactReviewByEntity(entityType: 'Campaign', entityId: string): Promise<ImpactReviewRecord | null>;
  requirePublishedCampaignProduct(input: CampaignActivationInput): Promise<Response | null>;
  updateCampaignStatus(input: { campaignId: string; from: CampaignRecord['status'][]; to: 'active' }): Promise<CampaignTransitionResult>;
  appendAuditLog(input: AuditLogEntry): unknown;
  campaignStatusSuccessPayload(campaign: CampaignRecord, actor: AccessActor | null): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

export interface CampaignSubmitHandlerDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  getCampaign(campaignId: string): Promise<CampaignRecord | null>;
  canMutateOwnedCampaign(campaign: CampaignRecord, actor: AccessActor): boolean;
  registrationActionErrorResponse(
    actorId: string,
    actorRole: AccessActor['actorRole'],
    action: 'submit_campaign',
  ): Promise<Response | null>;
  requirePublishedCampaignProduct(input: CampaignSubmissionInput): Promise<Response | null>;
  updateCampaignStatus(input: { campaignId: string; from: CampaignRecord['status'][]; to: 'pending_review' }): Promise<CampaignTransitionResult>;
  createImpactReview(input: {
    domain: 'campaign_growth';
    entityType: 'Campaign';
    entityId: string;
    sensitiveFields: ('campaignBudget' | 'progressivePriceRule')[];
    requestedBy: string;
    priority: 'high';
    slaHours: number;
  }): Promise<
    | { created: true; review: Pick<ImpactReviewRecord, 'reviewId' | 'dueAt'> }
    | { created: false; review?: Pick<ImpactReviewRecord, 'reviewId' | 'dueAt'> }
  >;
  notifyImpactReviewEvent(input: {
    event: 'created_pending';
    reviewId: string;
    entityId: string;
    actorId: string;
    actorRole: string;
    dueAt: string;
  }): Promise<unknown>;
  appendAuditLog(input: AuditLogEntry): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

export function createCampaignApproveHandler(deps: CampaignApproveHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;
    const actor = deps.getActor(request);
    if (!actor) return deps.json({ error: 'unauthorized' }, { status: 401 });
    if (!deps.canModerateCampaigns(actor.actorRole)) {
      return deps.json({ error: 'forbidden' }, { status: 403 });
    }

    const { id } = await context.params;
    const campaign = await deps.getCampaign(id);
    if (!campaign) return deps.json({ error: 'not_found' }, { status: 404 });
    if (!deps.isCampaignActivationStatus(campaign.status)) {
      return deps.json({ error: 'invalid_transition' }, { status: 409 });
    }

    const pendingReview = await deps.getPendingImpactReviewByEntity('Campaign', id);
    if (pendingReview) {
      return deps.json({ error: 'invalid_transition', detail: 'impact_review_pending', reviewId: pendingReview.reviewId }, { status: 409 });
    }
    const latestReview = await deps.getLatestImpactReviewByEntity('Campaign', id);
    if (latestReview && latestReview.status === 'rejected') {
      return deps.json({ error: 'invalid_transition', detail: 'impact_review_rejected', reviewId: latestReview.reviewId }, { status: 409 });
    }
    if (!latestReview) {
      return deps.json({ error: 'invalid_transition', detail: 'impact_review_required' }, { status: 409 });
    }
    if (latestReview.status !== 'approved') {
      return deps.json({ error: 'invalid_transition', detail: 'impact_review_pending', reviewId: latestReview.reviewId }, { status: 409 });
    }

    const productReadinessError = await deps.requirePublishedCampaignProduct({
      campaignId: id,
      action: 'activate',
      campaignStatus: campaign.status,
    });
    if (productReadinessError) return productReadinessError;

    const result = await deps.updateCampaignStatus({ campaignId: id, from: ['pending_review', 'paused'], to: 'active' });
    if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404 });
    if (result.kind === 'invalid_transition') return deps.json({ error: 'invalid_transition' }, { status: 409 });

    deps.appendAuditLog({
      actor_id: actor?.actorId ?? 'unknown',
      actor_role: actor?.actorRole ?? 'unknown',
      action: result.previous.status === 'paused' ? 'campaign.reactivated' : 'campaign.approved',
      entity_type: 'Campaign',
      entity_id: result.campaign.campaignId,
      previous_status: result.previous.status,
      new_status: result.campaign.status,
      reason: actor?.actorRole === 'curator' ? 'curator_approval' : 'platform_admin_approval',
    });

    return deps.json(deps.campaignStatusSuccessPayload(result.campaign, actor), { headers: deps.privateNoStoreHeaders });
  };
}

export function createCampaignSubmitHandler(deps: CampaignSubmitHandlerDependencies) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;
    const actor = deps.getActor(request);
    if (!actor) return deps.json({ error: 'unauthorized' }, { status: 401 });

    const { id } = await context.params;
    const campaign = await deps.getCampaign(id);
    if (!campaign) return deps.json({ error: 'not_found' }, { status: 404 });
    if (!deps.canMutateOwnedCampaign(campaign, actor)) {
      return deps.json({ error: 'forbidden' }, { status: 403 });
    }
    if (actor.actorRole === 'community_manager') {
      const eligibilityError = await deps.registrationActionErrorResponse(actor.actorId, actor.actorRole, 'submit_campaign');
      if (eligibilityError) return eligibilityError;
    }

    const productReadinessError = await deps.requirePublishedCampaignProduct({
      campaignId: id,
      action: 'submit',
      campaignStatus: campaign.status,
    });
    if (productReadinessError) return productReadinessError;

    const result = await deps.updateCampaignStatus({ campaignId: id, from: ['draft', 'rejected'], to: 'pending_review' });
    if (result.kind === 'invalid_transition') return deps.json({ error: 'invalid_transition' }, { status: 409 });
    if (result.kind !== 'updated') return deps.json({ error: 'not_found' }, { status: 404 });

    const impactReview = await deps.createImpactReview({
      domain: 'campaign_growth',
      entityType: 'Campaign',
      entityId: result.campaign.campaignId,
      sensitiveFields: ['campaignBudget', 'progressivePriceRule'],
      requestedBy: actor?.actorId ?? 'unknown',
      priority: 'high',
      slaHours: 2,
    });

    if (impactReview.created) {
      await deps.notifyImpactReviewEvent({
        event: 'created_pending',
        reviewId: impactReview.review.reviewId,
        entityId: result.campaign.campaignId,
        actorId: actor?.actorId ?? 'unknown',
        actorRole: actor?.actorRole ?? 'unknown',
        dueAt: impactReview.review.dueAt,
      });
    }

    deps.appendAuditLog({
      actor_id: actor?.actorId ?? 'unknown',
      actor_role: actor?.actorRole ?? 'unknown',
      action: 'campaign.submitted',
      entity_type: 'Campaign',
      entity_id: result.campaign.campaignId,
      previous_status: result.previous.status,
      new_status: result.campaign.status,
    });

    return deps.json({ ok: true, campaign: result.campaign }, { headers: deps.privateNoStoreHeaders });
  };
}
