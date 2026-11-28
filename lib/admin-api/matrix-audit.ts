import { NextResponse } from 'next/server';
import { getActorFromRequest, isRbacConfigured } from '@/lib/access-control';
import { listRegistrations } from '@/lib/registration-store';
import { evaluateRequiredFieldsCompletion } from '@/lib/role-matrix/registration-matrix';
import { listCatalogItems } from '@/lib/catalog-item-store';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export async function handleAdminMatrixAuditGet(request: Request) {
  if (!isRbacConfigured()) {
    return NextResponse.json({ error: 'service_unavailable' }, { status: 503, headers: PRIVATE_NO_STORE_HEADERS });
  }

  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: PRIVATE_NO_STORE_HEADERS });
  }
  const isPlatformAdmin = actor?.actorRole === 'platform_admin';
  const canReadCatalogAudit = isPlatformAdmin || actor?.actorRole === 'curator';
  if (!canReadCatalogAudit) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403, headers: PRIVATE_NO_STORE_HEADERS });
  }

  let registrationDrift:
    | Array<{
        userId: string;
        role: string;
        status: string;
        complete: boolean;
        missingFields: string[];
      }>
    | undefined;
  if (isPlatformAdmin) {
    const registrations = await listRegistrations({ limit: 500 });
    registrationDrift = registrations
      .map((row) => {
        const source = {
          ...row.metadata,
          name: row.fullName,
          email: row.email,
        };
        const completion = evaluateRequiredFieldsCompletion(row.role, source);
        return {
          userId: row.userId,
          role: row.role,
          status: row.status,
          complete: completion.complete,
          missingFields: completion.missing,
        };
      })
      .filter((row) => !row.complete);
  }

  const catalogItems = await listCatalogItems();
  const catalogDrift = catalogItems
    .map((row) => {
      const missing: string[] = [];
      if (!row.pricingPolicy) missing.push('pricingPolicy');
      if (row.pricingPolicy && row.pricingPolicy.promoPriceFloor < row.pricingPolicy.minPrice) missing.push('promoFloorBelowMin');
      if (row.price < (row.pricingPolicy?.minPrice ?? 0)) missing.push('priceBelowMin');
      return { catalogItemId: row.catalogItemId, publicationStatus: row.publicationStatus, missing };
    })
    .filter((row) => row.missing.length > 0);

  const summary = { catalogInconsistencies: catalogDrift.length };
  if (isPlatformAdmin) {
    return NextResponse.json({
      ok: true,
      summary: { ...summary, registrationInconsistencies: registrationDrift?.length ?? 0 },
      registrationDrift,
      catalogDrift,
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, summary, catalogDrift }, { headers: PRIVATE_NO_STORE_HEADERS });
}
