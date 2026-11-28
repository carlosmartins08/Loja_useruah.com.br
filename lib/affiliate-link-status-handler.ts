import type { appendAuditLog } from '@/lib/audit-log-store';
import type { canManageAffiliateLinksActor, getActorFromRequest, isActorRole } from '@/lib/access-control';
import type { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import type { getReferralLinkById, updateReferralLinkStatus } from '@/lib/referral-store';

interface AffiliateLinkStatusHandlerDependencies {
  sameOriginMutationErrorResponse: typeof sameOriginMutationErrorResponse;
  getActorFromRequest: typeof getActorFromRequest;
  canManageAffiliateLinksActor: typeof canManageAffiliateLinksActor;
  isActorRole: typeof isActorRole;
  getReferralLinkById: typeof getReferralLinkById;
  updateReferralLinkStatus: typeof updateReferralLinkStatus;
  appendAuditLog: typeof appendAuditLog;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

type Transition =
  | { from: 'paused'; to: 'active'; action: 'referral_link_activated' }
  | { from: 'active'; to: 'paused'; action: 'referral_link_paused' };

export function createAffiliateLinkStatusHandler(deps: AffiliateLinkStatusHandlerDependencies, transition: Transition) {
  return async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;

    const actor = deps.getActorFromRequest(request);
    if (!actor) return deps.json({ error: 'unauthorized' }, { status: 401 });
    if (!deps.canManageAffiliateLinksActor(actor)) return deps.json({ error: 'forbidden' }, { status: 403 });

    const { id } = await context.params;
    const link = await deps.getReferralLinkById(id);
    if (!link) return deps.json({ error: 'not_found' }, { status: 404 });
    if (!deps.isActorRole(actor, 'platform_admin') && actor.actorId !== link.ownerId) {
      return deps.json({ error: 'forbidden' }, { status: 403 });
    }

    const result = await deps.updateReferralLinkStatus({ referralLinkId: id, from: [transition.from], to: transition.to });
    if (result.kind === 'not_found') return deps.json({ error: 'not_found' }, { status: 404 });
    if (result.kind === 'invalid_transition') {
      return deps.json({ error: 'invalid_transition', status: result.link.status }, { status: 409 });
    }
    if (result.kind === 'unchanged') {
      return deps.json({ ok: true, link: result.link, reused: true }, { headers: deps.privateNoStoreHeaders });
    }

    deps.appendAuditLog({
      actor_id: actor.actorId,
      actor_role: actor.actorRole,
      action: transition.action,
      entity_type: 'ReferralLink',
      entity_id: result.link.referralLinkId,
      previous_status: result.previous.status,
      new_status: result.link.status,
      reason: `slug:${result.link.slug}`,
    });

    return deps.json({ ok: true, link: result.link }, { headers: deps.privateNoStoreHeaders });
  };
}
