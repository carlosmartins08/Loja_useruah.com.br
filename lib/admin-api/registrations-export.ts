import { NextResponse } from 'next/server';
import { appendAuditLog } from '@/lib/audit-log-store';
import { isUserRole, type UserRole } from '@/lib/auth-session';
import { listRegistrations } from '@/lib/registration-store';
import type { RegistrationStatus } from '@/lib/role-matrix/registration-matrix';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { authorizeRegistrationQueueRead, type RegistrationQueueAccessGuard } from '@/lib/admin-api/registration-queue-access';

type RegistrationListRequest = Parameters<typeof listRegistrations>[0];
type AuditLogWriter = typeof appendAuditLog;

export interface AdminRegistrationsExportGetDependencies {
  authorize: RegistrationQueueAccessGuard;
  listRegistrations(input: RegistrationListRequest): ReturnType<typeof listRegistrations>;
  appendAuditLog: AuditLogWriter;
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

const CSV_FORMULA_PREFIX = /^[\p{White_Space}\u0000-\u001F\uFEFF]*[=+\-@＝＋－＠]/u;

function toCsvCell(value: unknown) {
  const rawText = String(value ?? '');
  // The downloaded CSV is intended for spreadsheet viewing; the tab changes only the export representation.
  const text = CSV_FORMULA_PREFIX.test(rawText) ? `\t${rawText}` : rawText;
  return `"${text.replace(/"/g, '""')}"`;
}

export function createAdminRegistrationsExportGetHandler(dependencies: AdminRegistrationsExportGetDependencies) {
  return async function handleAdminRegistrationsExportGet(request: Request) {
    const authorization = dependencies.authorize(request);
    if (!authorization.ok) return authorization.response;
    const { actor } = authorization;

    const { searchParams } = new URL(request.url);
    const status = parseStatus(searchParams.get('status'));
    const role = parseRole(searchParams.get('role'));
    const quick = searchParams.get('quick');
    const limitRaw = Number(searchParams.get('limit') ?? '500');
    const limit = Number.isFinite(limitRaw) ? Math.min(2000, Math.max(1, Math.round(limitRaw))) : 500;
    let registrations = await dependencies.listRegistrations({ status, role, limit });

    if (quick === 'critical') {
      const now = Date.now();
      registrations = registrations.filter(
        (row) => row.status === 'incomplete' && now - new Date(row.updatedAt).getTime() >= 24 * 60 * 60 * 1000
      );
    }

    const header = [
      'registration_id',
      'user_id',
      'full_name',
      'email',
      'role',
      'persona',
      'status',
      'last_reminder_at',
      'last_reminder_by',
      'last_action_type',
      'last_action_reason',
      'updated_at',
      'created_at',
    ];

    const lines = [
      header.join(','),
      ...registrations.map((row) =>
        [
          row.registrationId,
          row.userId,
          row.fullName,
          row.email,
          row.role,
          row.persona,
          row.status,
          row.metadata?.lastReminderAt ?? '',
          row.metadata?.lastReminderBy ?? '',
          row.metadata?.lastActionType ?? '',
          row.metadata?.lastActionReason ?? '',
          row.updatedAt,
          row.createdAt,
        ]
          .map(toCsvCell)
          .join(',')
      ),
    ];

    const csv = lines.join('\n');
    dependencies.appendAuditLog({
      actor_id: actor.actorId,
      actor_role: actor.actorRole,
      action: 'auth.registration.queue_exported',
      entity_type: 'registration_queue',
      entity_id: 'filtered_export',
      previous_status: 'none',
      new_status: 'exported',
      reason: `status:${status ?? 'all'};role:${role ?? 'all'};quick:${quick === 'critical' ? 'critical' : 'all'};count:${registrations.length};limit:${limit}`,
    });
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="registrations_queue_${new Date().toISOString().slice(0, 10)}.csv"`,
        ...PRIVATE_NO_STORE_HEADERS,
      },
    });
  };
}

export const handleAdminRegistrationsExportGet = createAdminRegistrationsExportGetHandler({
  authorize: authorizeRegistrationQueueRead,
  listRegistrations,
  appendAuditLog,
});
