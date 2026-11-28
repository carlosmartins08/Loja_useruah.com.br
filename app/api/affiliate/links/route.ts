import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageAffiliateLinksActor, canReadAffiliateWorkspaceActor, getActorFromRequest } from '@/lib/access-control';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { createReferralLink, listReferralLinksByOwner } from '@/lib/referral-store';
import { isSafeInternalPath } from '@/lib/internal-path';

const MAX_AFFILIATE_LINK_BODY_BYTES = 16 * 1024;
const MAX_AFFILIATE_LINK_LABEL_LENGTH = 120;
const MAX_AFFILIATE_LINK_CHANNEL_LENGTH = 80;
const MAX_AFFILIATE_LINK_TARGET_LENGTH = 2048;
const MAX_AFFILIATE_LINK_SLUG_LENGTH = 80;

interface CreateReferralLinkPayload {
  label: string;
  channel: string;
  targetPath: string;
  slug?: string;
  ownerId?: string;
}

function isValidCreatePayload(payload: unknown): payload is CreateReferralLinkPayload {
  if (!payload || typeof payload !== 'object') return false;
  const body = payload as Record<string, unknown>;
  return (
    typeof body.label === 'string' &&
    body.label.trim().length > 0 &&
    body.label.trim().length <= MAX_AFFILIATE_LINK_LABEL_LENGTH &&
    typeof body.channel === 'string' &&
    body.channel.trim().length > 0 &&
    body.channel.trim().length <= MAX_AFFILIATE_LINK_CHANNEL_LENGTH &&
    typeof body.targetPath === 'string' &&
    body.targetPath.length <= MAX_AFFILIATE_LINK_TARGET_LENGTH &&
    isSafeInternalPath(body.targetPath) &&
    (body.slug === undefined ||
      (typeof body.slug === 'string' && body.slug.trim().length > 0 && body.slug.length <= MAX_AFFILIATE_LINK_SLUG_LENGTH)) &&
    (body.ownerId === undefined || typeof body.ownerId === 'string')
  );
}

function summarize(links: Awaited<ReturnType<typeof listReferralLinksByOwner>>) {
  const clicks = links.reduce((acc, row) => acc + row.clickCount, 0);
  const conversions = links.reduce((acc, row) => acc + row.conversionCount, 0);
  const revenueAmount = Number(links.reduce((acc, row) => acc + row.revenueAmount, 0).toFixed(2));
  const conversionRate = clicks > 0 ? Number(((conversions / clicks) * 100).toFixed(1)) : 0;
  return {
    totalLinks: links.length,
    clicks,
    conversions,
    conversionRate,
    revenueAmount,
  };
}

type AffiliateLinkViewInput = Pick<
  Awaited<ReturnType<typeof listReferralLinksByOwner>>[number],
  'referralLinkId' | 'slug' | 'label' | 'channel' | 'targetPath' | 'status'
> & Partial<Pick<Awaited<ReturnType<typeof listReferralLinksByOwner>>[number], 'clickCount' | 'conversionCount' | 'conversionRate' | 'revenueAmount'>>;

function toAffiliateLinkView(link: AffiliateLinkViewInput) {
  return {
    referralLinkId: link.referralLinkId,
    slug: link.slug,
    label: link.label,
    channel: link.channel,
    targetPath: link.targetPath,
    status: link.status,
    ...(link.clickCount !== undefined ? { clickCount: link.clickCount } : {}),
    ...(link.conversionCount !== undefined ? { conversionCount: link.conversionCount } : {}),
    ...(link.conversionRate !== undefined ? { conversionRate: link.conversionRate } : {}),
    ...(link.revenueAmount !== undefined ? { revenueAmount: link.revenueAmount } : {}),
  };
}

export async function GET(request: Request) {
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canReadAffiliateWorkspaceActor(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const requestedOwnerId = searchParams.get('ownerId') ?? undefined;
  const ownerId = actor?.actorRole === 'platform_admin' && requestedOwnerId ? requestedOwnerId : actor?.actorId;
  if (!ownerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const links = await listReferralLinksByOwner(ownerId);
  return NextResponse.json(
    { ok: true, ownerId, summary: summarize(links), links: links.map(toAffiliateLinkView) },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;

  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canManageAffiliateLinksActor(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = await readJsonRequest(request, MAX_AFFILIATE_LINK_BODY_BYTES);
  if (!body.ok) {
    const error = jsonRequestErrorResponse(body.reason);
    return NextResponse.json(error, { status: error.status });
  }

  const payload = body.value;
  if (!isValidCreatePayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const ownerId = actor?.actorRole === 'platform_admin' && payload.ownerId?.trim() ? payload.ownerId.trim() : actor?.actorId;
  if (!ownerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const link = await createReferralLink({
    ownerId,
    label: payload.label.trim(),
    channel: payload.channel.trim(),
    targetPath: payload.targetPath,
    slug: payload.slug,
  });

  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'referral_link_created',
    entity_type: 'ReferralLink',
    entity_id: link.referralLinkId,
    new_status: link.status,
    reason: `slug:${link.slug}|target:${link.targetPath}`,
  });

  return NextResponse.json({ ok: true, link: toAffiliateLinkView(link) }, {
    status: 201,
    headers: PRIVATE_NO_STORE_HEADERS,
  });
}
