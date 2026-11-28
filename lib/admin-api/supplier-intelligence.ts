import { NextResponse } from 'next/server';
import { getActorFromRequest, isRbacConfigured, type AccessActor } from '@/lib/access-control';
import { buildSupplierIntelligence, type SupplierIntelligenceRow } from '@/lib/supplier-intelligence';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

function canReadSupplierIntelligence(role: AccessActor['actorRole'] | null | undefined) {
  return role === 'platform_admin' || role === 'finance_admin';
}

export interface AdminSupplierIntelligenceDependencies {
  isRbacConfigured(): boolean;
  getActorFromRequest(request: Request): AccessActor | null;
  buildSupplierIntelligence(supplierId?: string): Promise<SupplierIntelligenceRow[]>;
  json?(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders?: HeadersInit;
}

export function createAdminSupplierIntelligenceGetHandler(deps: AdminSupplierIntelligenceDependencies) {
  const json = deps.json ?? ((body, init) => NextResponse.json(body, init));
  const privateNoStoreHeaders = deps.privateNoStoreHeaders ?? PRIVATE_NO_STORE_HEADERS;
  const privateJson = (body: unknown, status?: number) => json(body, {
    ...(status ? { status } : {}),
    headers: privateNoStoreHeaders,
  });

  return async function handleAdminSupplierIntelligenceGet(request: Request) {
    if (!deps.isRbacConfigured()) return privateJson({ error: 'service_unavailable' }, 503);
    const actor = deps.getActorFromRequest(request);
    if (!actor) return privateJson({ error: 'unauthorized' }, 401);
    if (!canReadSupplierIntelligence(actor.actorRole)) return privateJson({ error: 'forbidden' }, 403);

    const { searchParams } = new URL(request.url);
    const supplierId = searchParams.get('supplierId')?.trim() || undefined;
    const rows = await deps.buildSupplierIntelligence(supplierId);
    const suppliers = rows.map((row) => {
      const financialMetrics = {
        supplierId: row.supplierId,
        lineItemCount: row.orders,
        grossItemValueAcrossAllOrderStates: row.totalGross,
        averageLineItemGrossAcrossAllOrderStates: row.avgTicket,
      };

      if (actor.actorRole === 'finance_admin') return financialMetrics;

      return {
        ...financialMetrics,
        avgLeadTimeDays: row.avgLeadTimeDays,
        onTimeRate: row.onTimeRate,
        competitivenessScore: row.competitivenessScore,
        alerts: row.alerts,
      };
    });
    return privateJson({ ok: true, suppliers });
  };
}

export const handleAdminSupplierIntelligenceGet = createAdminSupplierIntelligenceGetHandler({
  isRbacConfigured,
  getActorFromRequest,
  buildSupplierIntelligence,
});
