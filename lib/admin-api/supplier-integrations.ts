import { NextResponse } from 'next/server';
import { getActorFromRequest, isRbacConfigured, type AccessActor } from '@/lib/access-control';
import { appendIntegrationLog } from '@/lib/integration-log-store';
import { dimonaPing } from '@/lib/dimona-client';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

interface DimonaPingResult {
  ok: boolean;
  status: number;
  payload: unknown;
}

export interface AdminSupplierDimonaTestDependencies {
  isRbacConfigured(): boolean;
  getActorFromRequest(request: Request): AccessActor | null;
  dimonaPing(): Promise<DimonaPingResult>;
  appendIntegrationLog(input: {
    provider: string;
    action: string;
    requestPayload: null;
    responsePayload: unknown;
    statusCode: number;
    success: boolean;
    errorMessage?: string;
  }): Promise<unknown>;
  json?(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders?: HeadersInit;
}

export function createAdminSupplierDimonaTestHandler(deps: AdminSupplierDimonaTestDependencies) {
  const json = deps.json ?? ((body, init) => NextResponse.json(body, init));
  const privateNoStoreHeaders = deps.privateNoStoreHeaders ?? PRIVATE_NO_STORE_HEADERS;
  const privateJson = (body: unknown, status?: number) => json(body, {
    ...(status ? { status } : {}),
    headers: privateNoStoreHeaders,
  });

  return async function handleAdminSupplierDimonaTestPost(request: Request) {
    if (!deps.isRbacConfigured()) return privateJson({ error: 'service_unavailable' }, 503);
    const actor = deps.getActorFromRequest(request);
    if (!actor) return privateJson({ error: 'unauthorized' }, 401);
    if (actor.actorRole !== 'platform_admin') return privateJson({ error: 'forbidden' }, 403);

    const response = await deps.dimonaPing().catch(() => ({
      ok: false,
      status: 0,
      payload: { message: 'provider_unavailable' },
    }));

    await deps.appendIntegrationLog({
      provider: 'dimona',
      action: 'connectivity.ping',
      requestPayload: null,
      responsePayload: response.payload,
      statusCode: response.status,
      success: response.ok,
      errorMessage: response.ok ? undefined : 'dimona_ping_failed',
    });

    if (!response.ok) return privateJson({ ok: false, error: 'integration_unavailable' }, 502);

    return privateJson({ ok: true });
  };
}

export const handleAdminSupplierDimonaTestPost = createAdminSupplierDimonaTestHandler({
  isRbacConfigured,
  getActorFromRequest,
  appendIntegrationLog,
  dimonaPing,
});
