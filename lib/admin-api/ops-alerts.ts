import { NextResponse } from 'next/server';
import { getActorFromRequest, isRbacConfigured, type AccessActor } from '@/lib/access-control';
import { appendIntegrationLog, listIntegrationLogs } from '@/lib/integration-log-store';
import { emitOpsOverdueAlert } from '@/lib/ops-alert-overdue-alerts';
import { isOpsAlertOverdue, readOpsAlertSla } from '@/lib/ops-alert-sla';
import { getOpsAlertState, listOpsAlertStates, upsertOpsAlertState, type OpsAlertWorkflowStatus } from '@/lib/ops-alert-state-store';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { canAccessOpsAlertAction, canReadOpsAlertsRole, getOpsAlertActionPrefixes } from '@/lib/ops-alert-scope';

interface UpdateOpsAlertPayload {
  workflowStatus: OpsAlertWorkflowStatus;
  owner: string;
  note?: string;
}

type OpsAlertActor = AccessActor;

interface OpsAlertLog {
  id: string;
  action: string;
  createdAt: string;
  provider: string;
  success: boolean;
  requestPayload?: unknown;
  responsePayload?: unknown;
  statusCode?: number;
  errorMessage?: string;
}

interface OpsAlertState {
  alertId: string;
  workflowStatus: OpsAlertWorkflowStatus;
  owner: string;
  updatedAt: string;
  updatedBy: string;
  note?: string;
}

interface OpsAlertSlaConfig {
  newHours: number;
  inProgressHours: number;
}

export interface AdminOpsAlertsDependencies {
  isRbacConfigured: () => boolean;
  getActorFromRequest: (request: Request) => OpsAlertActor | null;
  listIntegrationLogs: (filter: { provider: string; actionPrefix: string; limit: number }) => OpsAlertLog[];
  appendIntegrationLog: (input: {
    provider: string;
    action: string;
    requestPayload?: unknown;
    responsePayload?: unknown;
    statusCode?: number;
    success: boolean;
    errorMessage?: string;
  }) => Promise<unknown>;
  emitOpsOverdueAlert: (summary: { overdue: number; total: number; critical: number; impactAlerts: number; payoutRiskAlerts: number }) => Promise<unknown>;
  isOpsAlertOverdue: (input: { createdAt: string; workflowStatus: OpsAlertWorkflowStatus; sla: OpsAlertSlaConfig }) => boolean;
  readOpsAlertSla: () => OpsAlertSlaConfig;
  getOpsAlertState: (id: string) => OpsAlertState | null;
  listOpsAlertStates: () => Record<string, OpsAlertState>;
  upsertOpsAlertState: (input: { alertId: string; workflowStatus: OpsAlertWorkflowStatus; owner: string; note?: string; updatedBy: string }) => OpsAlertState;
  json?: (body: unknown, init?: ResponseInit) => Response;
  privateNoStoreHeaders?: HeadersInit;
}

function parsePayload(payload: unknown): UpdateOpsAlertPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const row = payload as Record<string, unknown>;
  const status = row.workflowStatus;
  const owner = row.owner;
  if (status !== 'new' && status !== 'in_progress' && status !== 'resolved') return null;
  if (typeof owner !== 'string') return null;
  if (!owner.trim()) return null;
  if (row.note !== undefined && typeof row.note !== 'string') return null;
  return { workflowStatus: status, owner: owner.trim(), note: typeof row.note === 'string' ? row.note : undefined };
}

export function createAdminOpsAlertsHandlers(deps: AdminOpsAlertsDependencies) {
  const json = deps.json ?? ((body, init) => NextResponse.json(body, init));
  const privateNoStoreHeaders = deps.privateNoStoreHeaders ?? PRIVATE_NO_STORE_HEADERS;
  const privateJson = (body: unknown, status?: number) => json(body, {
    ...(status ? { status } : {}),
    headers: privateNoStoreHeaders,
  });

  function ensureAdminOpsAccess(request: Request):
    | { ok: true; actor: AccessActor }
    | { ok: false; error: Response } {
    if (!deps.isRbacConfigured()) return { ok: false, error: privateJson({ error: 'service_unavailable' }, 503) };
    const actor = deps.getActorFromRequest(request);
    if (!actor) return { ok: false, error: privateJson({ error: 'unauthorized' }, 401) };
    if (!canReadOpsAlertsRole(actor.actorRole)) return { ok: false, error: privateJson({ error: 'forbidden' }, 403) };

    return { ok: true, actor };
  }

  async function handleAdminOpsAlertsGet(request: Request) {
  const access = ensureAdminOpsAccess(request);
  if (!access.ok) return access.error;
  const { actor } = access;

  const { searchParams } = new URL(request.url);
  const limitRaw = Number(searchParams.get('limit') ?? '40');
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 200) : 40;

  const scopedLogs = getOpsAlertActionPrefixes(actor.actorRole).flatMap((actionPrefix) =>
    deps.listIntegrationLogs({ provider: 'internal_ops', actionPrefix, limit: 200 })
  );

  const merged = scopedLogs
    .filter((row) => canAccessOpsAlertAction(actor.actorRole, row.action))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
  const states = deps.listOpsAlertStates();
  const sla = deps.readOpsAlertSla();
  const alerts = merged
    .map((row) => ({
      ...row,
      state: states[row.id] ?? {
        alertId: row.id,
        workflowStatus: 'new',
        owner: '',
        updatedAt: row.createdAt,
        updatedBy: 'system',
      },
    }))
    .map((row) => ({
      ...row,
      isOverdue: deps.isOpsAlertOverdue({
        createdAt: row.createdAt,
        workflowStatus: row.state.workflowStatus,
        sla,
      }),
    }));

  const summary = {
    total: alerts.length,
    impactAlerts: alerts.filter((row) => row.action.startsWith('impact_review_notify.')).length,
    payoutRiskAlerts: alerts.filter((row) => row.action === 'payout_batch_settlement.alert.at_risk').length,
    overdueOpsAlerts: alerts.filter((row) => row.action === 'ops_alerts.alert.overdue').length,
    critical: alerts.filter((row) => row.action === 'payout_batch_settlement.alert.at_risk' || row.action === 'ops_alerts.alert.overdue' || row.action.endsWith('created_overdue')).length,
    open: alerts.filter((row) => row.state.workflowStatus !== 'resolved').length,
    inProgress: alerts.filter((row) => row.state.workflowStatus === 'in_progress').length,
    resolved: alerts.filter((row) => row.state.workflowStatus === 'resolved').length,
    overdue: alerts.filter((row) => row.isOverdue).length,
    sla,
  };

  if (actor.actorRole === 'platform_admin') {
    await deps.emitOpsOverdueAlert({
      overdue: summary.overdue,
      total: summary.total,
      critical: summary.critical,
      impactAlerts: summary.impactAlerts,
      payoutRiskAlerts: summary.payoutRiskAlerts,
    });
  }

    return privateJson({ ok: true, summary, alerts });
  }

  async function handleAdminOpsAlertPatch(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = ensureAdminOpsAccess(request);
  if (!access.ok) return access.error;
  const { actor } = access;

  const { id } = await context.params;
  if (actor.actorRole !== 'platform_admin') {
    const visibleAlert = getOpsAlertActionPrefixes(actor.actorRole).some((actionPrefix) =>
      deps.listIntegrationLogs({ provider: 'internal_ops', actionPrefix, limit: 200 }).some(
        (row) => row.id === id && canAccessOpsAlertAction(actor.actorRole, row.action)
      )
    );
    if (!visibleAlert) return privateJson({ error: 'not_found' }, 404);
  }

  const payload = parsePayload(await request.json().catch(() => null));
  if (!payload) return privateJson({ error: 'validation_error' }, 422);

  const previous = deps.getOpsAlertState(id);
  const state = deps.upsertOpsAlertState({
    alertId: id,
    workflowStatus: payload.workflowStatus,
    owner: payload.owner,
    note: payload.note,
    updatedBy: actor?.actorId ?? 'unknown',
  });

  await deps.appendIntegrationLog({
    provider: 'internal_ops',
    action: 'ops_alerts.workflow.updated',
    requestPayload: {
      alertId: id,
      actorId: actor?.actorId ?? 'unknown',
      actorRole: actor?.actorRole ?? 'unknown',
      previous: previous ?? null,
      next: state,
    },
    responsePayload: {
      ok: true,
      workflowStatus: state.workflowStatus,
      owner: state.owner,
      updatedAt: state.updatedAt,
    },
    statusCode: 200,
    success: true,
  });
  return privateJson({ ok: true, state });
  }

  return { handleAdminOpsAlertsGet, handleAdminOpsAlertPatch };
}

const productionHandlers = createAdminOpsAlertsHandlers({
  isRbacConfigured,
  getActorFromRequest,
  listIntegrationLogs,
  appendIntegrationLog,
  emitOpsOverdueAlert,
  isOpsAlertOverdue,
  readOpsAlertSla,
  getOpsAlertState,
  listOpsAlertStates,
  upsertOpsAlertState,
});

export const handleAdminOpsAlertsGet = productionHandlers.handleAdminOpsAlertsGet;
export const handleAdminOpsAlertPatch = productionHandlers.handleAdminOpsAlertPatch;
