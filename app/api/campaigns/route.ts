import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getActorFromRequest } from '@/lib/access-control';
import { canCreateCampaign, canReadCampaign, canReadCampaignWorkspace, projectCampaignForActor } from '@/lib/campaign-access';
import { countCampaignProducts } from '@/lib/campaign-product-store';
import { createCampaign, listCampaigns, type CampaignStatus } from '@/lib/campaign-store';
import { createImpactReview } from '@/lib/impact-review-store';
import { notifyImpactReviewEvent } from '@/lib/impact-notification-service';
import type { ImpactReviewRecord } from '@/lib/impact-review-store';
import { listImpactReviewsByEntities } from '@/lib/impact-review-store';
import { registrationActionErrorResponse } from '@/lib/registration-action-requirements';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { isCampaignDateOnly } from '@/lib/campaign-availability';

const MAX_CAMPAIGN_BODY_BYTES = 32 * 1024;

interface CreateCampaignPayload {
  organizationId: string;
  name: string;
  description: string;
  budget: number;
  progressivePriceRule: string;
  startsAt?: string;
  endsAt?: string;
}

function parseStatus(input: string | null): CampaignStatus | undefined {
  if (!input) return undefined;
  if (input === 'draft' || input === 'pending_review' || input === 'active' || input === 'paused' || input === 'closed' || input === 'rejected' || input === 'cancelled') return input;
  return undefined;
}

function isValidPayload(payload: unknown): payload is CreateCampaignPayload {
  if (!payload || typeof payload !== 'object') return false;
  const row = payload as Record<string, unknown>;
  const startsAtValid = row.startsAt === undefined || isCampaignDateOnly(row.startsAt);
  const endsAtValid = row.endsAt === undefined || isCampaignDateOnly(row.endsAt);
  return (
    typeof row.organizationId === 'string' &&
    row.organizationId.trim().length > 0 &&
    typeof row.name === 'string' &&
    row.name.trim().length > 0 &&
    typeof row.description === 'string' &&
    row.description.trim().length > 0 &&
    typeof row.budget === 'number' &&
    Number.isFinite(row.budget) &&
    row.budget >= 0 &&
    typeof row.progressivePriceRule === 'string' &&
    row.progressivePriceRule.trim().length > 0 &&
    startsAtValid &&
    endsAtValid &&
    (row.startsAt === undefined || row.endsAt === undefined ||
      (typeof row.startsAt === 'string' && typeof row.endsAt === 'string' && row.endsAt >= row.startsAt))
  );
}

export async function GET(request: Request) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canReadCampaignWorkspace(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const status = parseStatus(searchParams.get('status'));
  const organizationId = searchParams.get('organizationId') ?? undefined;
  const createdBy = actor.actorRole === 'community_manager' ? actor.actorId : undefined;
  const campaigns = (await listCampaigns({ status, organizationId, createdBy })).filter((campaign) => canReadCampaign(campaign, actor));
  const governanceByCampaignId = new Map<string, ImpactReviewRecord>();

  for (const review of await listImpactReviewsByEntities(
    'Campaign',
    campaigns.map((campaign) => campaign.campaignId)
  )) {
    const current = governanceByCampaignId.get(review.entityId);
    if (!current || review.updatedAt > current.updatedAt) {
      governanceByCampaignId.set(review.entityId, review);
    }
  }

  const campaignRows = await Promise.all(
    campaigns.map(async (campaign) => ({
      ...projectCampaignForActor(campaign, actor),
      productCount: await countCampaignProducts(campaign.campaignId),
      governance: (() => {
        const review = governanceByCampaignId.get(campaign.campaignId);
        if (!review) return null;
        return {
          reviewId: review.reviewId,
          status: review.status,
          dueAt: review.dueAt,
          updatedAt: review.updatedAt,
          decisionReason: review.decisionReason ?? null,
        };
      })(),
    }))
  );

  return NextResponse.json({
    ok: true,
    campaigns: campaignRows,
  }, { headers: PRIVATE_NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canCreateCampaign(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (actor.actorRole === 'community_manager') {
    const eligibilityError = await registrationActionErrorResponse(actor.actorId, actor.actorRole, 'create_campaign');
    if (eligibilityError) return eligibilityError;
  }

  const body = await readJsonRequest(request, MAX_CAMPAIGN_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const campaign = await createCampaign({
    organizationId: payload.organizationId,
    name: payload.name.trim(),
    description: payload.description.trim(),
    budget: payload.budget,
    progressivePriceRule: payload.progressivePriceRule.trim(),
    startsAt: payload.startsAt,
    endsAt: payload.endsAt,
    createdBy: actor.actorId,
  });

  const impactReview = await createImpactReview({
    domain: 'campaign_growth',
    entityType: 'Campaign',
    entityId: campaign.campaignId,
    sensitiveFields: ['campaignBudget', 'progressivePriceRule'],
    requestedBy: actor?.actorId ?? 'unknown',
    priority: 'high',
    slaHours: 2,
  });

  await notifyImpactReviewEvent({
    event: 'created_pending',
    reviewId: impactReview.review.reviewId,
    entityId: campaign.campaignId,
    actorId: actor?.actorId ?? 'unknown',
    actorRole: actor?.actorRole ?? 'unknown',
    dueAt: impactReview.review.dueAt,
  });

  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'campaign.created',
    entity_type: 'Campaign',
    entity_id: campaign.campaignId,
    previous_status: 'none',
    new_status: campaign.status,
    reason: `organization:${campaign.organizationId}`,
  });

  return NextResponse.json(
    {
      ok: true,
      campaign: {
        ...campaign,
        productCount: 0,
      },
      governance: { reviewId: impactReview.review.reviewId, reviewDueAt: impactReview.review.dueAt },
    },
    { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
  );
}
