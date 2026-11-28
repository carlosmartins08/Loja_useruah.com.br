import { NextResponse } from 'next/server';
import { isUserRole, type UserRole } from '@/lib/auth-session';
import { listRegistrationsPage } from '@/lib/registration-store';
import type { RegistrationStatus } from '@/lib/role-matrix/registration-matrix';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { authorizeRegistrationQueueRead, type RegistrationQueueAccessGuard } from '@/lib/admin-api/registration-queue-access';

type RegistrationPageRequest = Parameters<typeof listRegistrationsPage>[0];
type RegistrationPage = Awaited<ReturnType<typeof listRegistrationsPage>>;

export interface AdminRegistrationsGetDependencies {
  authorize: RegistrationQueueAccessGuard;
  listRegistrationsPage(input: RegistrationPageRequest): Promise<RegistrationPage>;
}

function parseStatus(raw: string | null): RegistrationStatus | undefined {
  if (!raw) return undefined;
  if (
    raw === 'empty' ||
    raw === 'draft' ||
    raw === 'incomplete' ||
    raw === 'pending_review' ||
    raw === 'approved' ||
    raw === 'active' ||
    raw === 'paused' ||
    raw === 'blocked'
  ) {
    return raw;
  }
  return undefined;
}

function parseRole(raw: string | null): UserRole | undefined {
  if (!raw) return undefined;
  return isUserRole(raw) ? raw : undefined;
}

export function createAdminRegistrationsGetHandler(dependencies: AdminRegistrationsGetDependencies) {
  return async function handleAdminRegistrationsGet(request: Request) {
    const authorization = dependencies.authorize(request);
    if (!authorization.ok) return authorization.response;

    const { searchParams } = new URL(request.url);
    const status = parseStatus(searchParams.get('status'));
    const role = parseRole(searchParams.get('role'));
    const limitRaw = Number(searchParams.get('limit') ?? '80');
    const offsetRaw = Number(searchParams.get('offset') ?? '0');
    const limit = Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, Math.round(limitRaw))) : 80;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.round(offsetRaw)) : 0;
    const page = await dependencies.listRegistrationsPage({ status, role, limit, offset });
    const registrations = page.rows.map((registration) => {
      const metadata = registration.metadata ?? {};
      const visibleMetadata: Record<string, string> = {};
      for (const key of ['lastReminderAt', 'lastReminderBy', 'lastActionAt', 'lastActionBy', 'lastActionType', 'lastActionReason']) {
        if (typeof metadata[key] === 'string') visibleMetadata[key] = metadata[key] as string;
      }
      return { ...registration, metadata: visibleMetadata };
    });

    return NextResponse.json({
      ok: true,
      registrations,
      pagination: {
        total: page.total,
        limit: page.limit,
        offset: page.offset,
        hasNext: page.offset + page.limit < page.total,
        hasPrev: page.offset > 0,
      },
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  };
}

export const handleAdminRegistrationsGet = createAdminRegistrationsGetHandler({
  authorize: authorizeRegistrationQueueRead,
  listRegistrationsPage,
});
