import type { UserRole } from '@/lib/auth-session';
import { NextResponse } from 'next/server';
import { getRegistrationByUserId } from '@/lib/registration-store';
import { validateTermsAcceptance } from '@/lib/terms-enforcement';
import { isTermPublished } from '@/lib/term-publication';

export type RegistrationAction = 'create_artwork' | 'create_campaign' | 'manage_campaign_products' | 'submit_campaign';

const fieldsByRoleAndAction: Partial<Record<UserRole, Partial<Record<RegistrationAction, string[]>>>> = {
  artist: { create_artwork: ['displayName', 'bio'] },
  community_manager: {
    create_artwork: ['organizationName', 'responsibleName'],
    create_campaign: ['organizationName', 'responsibleName'],
    manage_campaign_products: ['organizationName', 'responsibleName'],
    submit_campaign: ['organizationName', 'responsibleName'],
  },
};

export function getMissingRegistrationActionFields(
  role: UserRole,
  action: RegistrationAction,
  metadata: Record<string, unknown>
) {
  const fields = fieldsByRoleAndAction[role]?.[action] ?? [];
  const values: Record<string, unknown> = {
    ...metadata,
    displayName: metadata.displayName ?? metadata.artisticName,
    bio: metadata.bio ?? metadata.artistBio ?? metadata.manifesto,
    organizationName: metadata.organizationName ?? metadata.institutionName,
    responsibleName: metadata.responsibleName ?? metadata.leaderName,
  };
  return fields.filter((field) => {
    const value = values[field];
    return typeof value !== 'string' || value.trim().length === 0;
  });
}

export async function validateRegistrationAction(userId: string, role: UserRole, action: RegistrationAction) {
  const registration = await getRegistrationByUserId(userId);
  if (!registration || registration.role !== role) {
    return { ok: false as const, status: 422, error: 'registration_required' };
  }

  const missingFields = getMissingRegistrationActionFields(role, action, registration.metadata);
  if (missingFields.length > 0) {
    return { ok: false as const, status: 422, error: 'registration_action_requirements_incomplete', missingFields };
  }

  if (role === 'artist' || role === 'community_manager') {
    const termType = role === 'artist' ? 'artist_base' : 'industry_base';
    if (!isTermPublished(termType)) return { ok: false as const, status: 403, error: 'term_not_published' };
    const accepted = await validateTermsAcceptance({ userId, termType });
    if (!accepted) return { ok: false as const, status: 403, error: 'terms_not_accepted' };
  }

  return { ok: true as const };
}

export async function registrationActionErrorResponse(userId: string, role: UserRole, action: RegistrationAction) {
  try {
    const eligibility = await validateRegistrationAction(userId, role, action);
    if (eligibility.ok) return null;
    return NextResponse.json(
      { error: eligibility.error, ...('missingFields' in eligibility ? { missingFields: eligibility.missingFields } : {}) },
      { status: eligibility.status }
    );
  } catch {
    return NextResponse.json({ error: 'registration_validation_unavailable' }, { status: 503 });
  }
}
