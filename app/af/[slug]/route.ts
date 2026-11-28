import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { getReferralLinkBySlug, recordReferralClick } from '@/lib/referral-store';
import { isSafeInternalPath } from '@/lib/internal-path';

function redirectToInternalPath(path: string) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: path },
  });
}

export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const link = await getReferralLinkBySlug(slug);
  if (!link || link.status !== 'active') {
    const response = redirectToInternalPath('/shop');
    response.cookies.set('ruah_referral_link_id', '', {
      path: '/',
      maxAge: 0,
      sameSite: 'lax',
    });
    return response;
  }

  if (!isSafeInternalPath(link.targetPath)) {
    const response = redirectToInternalPath('/shop');
    response.cookies.set('ruah_referral_link_id', '', {
      path: '/',
      maxAge: 0,
      sameSite: 'lax',
    });
    return response;
  }

  const click = await recordReferralClick({ referralLinkId: link.referralLinkId });
  if (click.kind === 'created') {
    appendAuditLog({
      actor_id: 'public-visitor',
      actor_role: 'public',
      action: 'referral_click_recorded',
      entity_type: 'ReferralLink',
      entity_id: link.referralLinkId,
      reason: `slug:${slug}|target:${link.targetPath}`,
    });
  }

  const response = redirectToInternalPath(link.targetPath);
  response.cookies.set('ruah_referral_link_id', link.referralLinkId, {
    path: '/',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
