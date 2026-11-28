import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageCatalog, getActorFromRequest, isRbacActive } from '@/lib/access-control';
import { createCatalogItem, getCatalogItem, markCatalogItemReady, publishCatalogItem } from '@/lib/catalog-item-store';
import { upsertApprovedArtwork } from '@/lib/artwork-store';
import { approveImpactReview, createImpactReview, getPendingImpactReviewByEntity } from '@/lib/impact-review-store';
import { BRAND_BOOTSTRAP_SEEDS } from '@/lib/brand-assets';
import { isProductionLikeEnvironment, isVercelPreviewEnvironment } from '@/lib/runtime-environment';

function isIsolatedCatalogQaRuntime() {
  if (process.env.QA_REQUIRE_ISOLATED_DATABASE !== 'true') return false;
  if (!/^\.tmp-store[\\/]qa-next-[a-z0-9-]+$/i.test(process.env.QA_NEXT_DIST_DIR ?? '')) return false;

  try {
    const databaseUrl = new URL(process.env.DATABASE_URL ?? '');
    const databaseName = decodeURIComponent(databaseUrl.pathname.replace(/^\//, ''));
    return ['mysql:', 'mysql2:'].includes(databaseUrl.protocol) && /(qa|test|disposable|ephemeral)/i.test(databaseName);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  if ((isProductionLikeEnvironment() || isVercelPreviewEnvironment()) && !isIsolatedCatalogQaRuntime()) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const actor = getActorFromRequest(request);
  // Keep the documented anonymous seed path isolated to local non-RBAC development.
  // Catalog management APIs themselves always require curator/admin authorization.
  const canRunLocalBootstrap = !actor && !isRbacActive();
  if (!canRunLocalBootstrap && !canManageCatalog(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const results: Array<{ catalogItemId: string; created: boolean; published: boolean }> = [];

  for (const seed of BRAND_BOOTSTRAP_SEEDS) {
    const existing = await getCatalogItem(seed.id);
    if (existing) {
      results.push({
        catalogItemId: existing.catalogItemId,
        created: false,
        published: existing.publicationStatus === 'published',
      });
      continue;
    }

    const artworkId = `ART-SEED-${seed.id}`;
    await upsertApprovedArtwork({
      artworkId,
      authorId: 'seed-author',
      sourceAsset: seed.image,
      metadata: {
        theme: 'seed',
        category: seed.catalogCategory,
        tags: [...seed.tags, seed.segment, 'seed'],
      },
    });

    const { item, created } = await createCatalogItem({
      catalogItemId: seed.id,
      artworkId,
      productBaseId: seed.productBaseId,
      name: seed.name,
      price: seed.price,
      image: seed.image,
      colorImages: seed.colorImages,
      fit: seed.fit,
      fabric: seed.fabric,
      printTypeDescription: seed.printTypeDescription,
      washGuide: seed.washGuide,
      installmentCount: seed.installmentCount,
      detailImages: seed.detailImages,
      modelMockups: seed.modelMockups,
      variants: Object.entries(seed.colorImages).map(([label, image]) => ({
        variantId: `VAR-${seed.id}-${label.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`,
        label,
        price: seed.price,
        image,
        inStock: true,
      })),
      category: seed.catalogCategory,
      segment: seed.segment === 'base' ? 'Base' : 'Customizada',
      tags: [...seed.tags, 'Seed', seed.segment === 'base' ? 'Volume' : seed.catalogCategory],
      pricingPolicy: {
        minPrice: Number((seed.price * 0.9).toFixed(2)),
        suggestedPrice: Number(seed.price.toFixed(2)),
        promoPriceFloor: Number((seed.price * 0.95).toFixed(2)),
      },
    });
    const pendingReview = await getPendingImpactReviewByEntity('CatalogItem', item.catalogItemId);
    if (pendingReview) {
      await approveImpactReview({
        reviewId: pendingReview.reviewId,
        approvedBy: actor?.actorId ?? 'bootstrap-system',
        reason: 'bootstrap_auto_approve_for_seed',
      });
    }
    const freshReview = await createImpactReview({
      domain: 'supplier_catalog',
      entityType: 'CatalogItem',
      entityId: item.catalogItemId,
      sensitiveFields: ['priceTable'],
      requestedBy: actor?.actorId ?? 'bootstrap-system',
      priority: 'normal',
      slaHours: 2,
    });
    await approveImpactReview({
      reviewId: freshReview.review.reviewId,
      approvedBy: actor?.actorId ?? 'bootstrap-system',
      reason: 'bootstrap_latest_approved_review',
    });

    await markCatalogItemReady({ catalogItemId: item.catalogItemId, reason: 'bootstrap_seed_ready' });
    const published = await publishCatalogItem({ catalogItemId: item.catalogItemId, reason: 'bootstrap_seed' });
    results.push({ catalogItemId: item.catalogItemId, created, published: published.kind === 'updated' || published.kind === 'already_published' });
  }

  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'catalog_bootstrap_seeded',
    entity_type: 'CatalogItem',
    entity_id: 'seed-batch',
    previous_status: 'none',
    new_status: results.every((result) => result.published) ? 'published' : 'partial',
    reason: 'bootstrap_seed',
  });

  return NextResponse.json({ ok: true, results });
}
