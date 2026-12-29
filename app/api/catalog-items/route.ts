import { NextResponse } from 'next/server';
import { sameOriginMutationErrorResponse } from '@/lib/csrf-protection';
import { appendAuditLog } from '@/lib/audit-log-store';
import { canManageCatalog, getActorFromRequest } from '@/lib/access-control';
import { createCatalogItem, listCatalogItems, type CatalogItemStatus, validateCatalogItemBusinessRules } from '@/lib/catalog-item-store';
import { getArtwork } from '@/lib/artwork-store';
import { detectImpactSensitiveFields, evaluateRequiredFieldsCompletion } from '@/lib/role-matrix/registration-matrix';
import { createImpactReview } from '@/lib/impact-review-store';
import { notifyImpactReviewEvent } from '@/lib/impact-notification-service';
import { isCatalogCategory, isCatalogSegment, type CatalogCategory, type CatalogSegment } from '@/lib/catalog-taxonomy';
import { jsonRequestErrorResponse, readJsonRequest } from '@/lib/json-request';
import { NO_STORE_HEADERS, PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';
import { hasOnlyKeys } from '@/lib/object-validation';
import { createCatalogItemsGetHandler } from '@/lib/catalog-items-get-handler';

const MAX_CATALOG_ITEM_BODY_BYTES = 128 * 1024;
const CREATE_CATALOG_ITEM_FIELDS = [
  'artworkId', 'productBaseId', 'name', 'price', 'image', 'colorImages', 'fit', 'fabric',
  'printTypeDescription', 'washGuide', 'installmentCount', 'detailImages', 'modelMockups',
  'variants', 'category', 'segment', 'tags', 'pricingPolicy',
] as const;

interface CreateCatalogItemPayload {
  artworkId: string;
  productBaseId: string;
  name: string;
  price: number;
  image: string;
  colorImages: Record<string, string>;
  fit: 'slim' | 'regular' | 'oversized';
  fabric: string;
  printTypeDescription: string;
  washGuide: string;
  installmentCount: number;
  detailImages: Array<{ label: string; src: string }>;
  modelMockups: Array<{ label: string; src: string }>;
  variants: Array<{ variantId: string; label: string; price: number; image: string; inStock: boolean }>;
  category?: CatalogCategory;
  segment?: CatalogSegment;
  tags?: string[];
  pricingPolicy?: {
    minPrice: number;
    suggestedPrice: number;
    promoPriceFloor: number;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidPayload(payload: unknown): payload is CreateCatalogItemPayload {
  if (!isRecord(payload)) return false;
  const body = payload;
  if (!hasOnlyKeys(body, CREATE_CATALOG_ITEM_FIELDS)) return false;
  if (
    typeof body.artworkId !== 'string' ||
    typeof body.productBaseId !== 'string' ||
    typeof body.name !== 'string' ||
    typeof body.price !== 'number' ||
    typeof body.image !== 'string' ||
    typeof body.fabric !== 'string' ||
    typeof body.printTypeDescription !== 'string' ||
    typeof body.washGuide !== 'string' ||
    typeof body.installmentCount !== 'number'
  ) {
    return false;
  }
  if (body.fit !== 'slim' && body.fit !== 'regular' && body.fit !== 'oversized') return false;

  const colorImages = body.colorImages;
  if (!isRecord(colorImages) || Object.keys(colorImages).length === 0) return false;
  if (!Object.values(colorImages).every((value) => typeof value === 'string' && value.length > 0)) return false;

  const detailImages = body.detailImages;
  if (!Array.isArray(detailImages)) return false;
  if (!detailImages.every((row) => isRecord(row) && hasOnlyKeys(row, ['label', 'src']) && typeof row.label === 'string' && typeof row.src === 'string')) return false;

  const modelMockups = body.modelMockups;
  if (!Array.isArray(modelMockups)) return false;
  if (!modelMockups.every((row) => isRecord(row) && hasOnlyKeys(row, ['label', 'src']) && typeof row.label === 'string' && typeof row.src === 'string')) return false;

  const variants = body.variants;
  if (!Array.isArray(variants) || variants.length === 0) return false;
  const variantsOk = variants.every(
    (row) =>
      isRecord(row) &&
      hasOnlyKeys(row, ['variantId', 'label', 'price', 'image', 'inStock']) &&
      typeof row.variantId === 'string' &&
      typeof row.label === 'string' &&
      typeof row.price === 'number' &&
      typeof row.image === 'string' &&
      typeof row.inStock === 'boolean'
  );
  if (!variantsOk) return false;

  if (body.category !== undefined && !isCatalogCategory(body.category)) return false;
  if (body.segment !== undefined && !isCatalogSegment(body.segment)) return false;
  if (body.tags !== undefined && (!Array.isArray(body.tags) || !body.tags.every((tag) => typeof tag === 'string'))) return false;

  if (body.pricingPolicy !== undefined) {
    if (!isRecord(body.pricingPolicy)) return false;
    const pricing = body.pricingPolicy;
    if (!hasOnlyKeys(pricing, ['minPrice', 'suggestedPrice', 'promoPriceFloor'])) return false;
    if (typeof pricing.minPrice !== 'number' || !Number.isFinite(pricing.minPrice) || pricing.minPrice <= 0) return false;
    if (typeof pricing.suggestedPrice !== 'number' || !Number.isFinite(pricing.suggestedPrice) || pricing.suggestedPrice <= 0) return false;
    if (typeof pricing.promoPriceFloor !== 'number' || !Number.isFinite(pricing.promoPriceFloor) || pricing.promoPriceFloor <= 0) return false;
  }

  return true;
}

function buildPricingPolicy(payload: CreateCatalogItemPayload) {
  const minVariantPrice = payload.variants.reduce((minimum, row) => Math.min(minimum, row.price), Number.POSITIVE_INFINITY);
  const policy = payload.pricingPolicy ?? {
    minPrice: Number((minVariantPrice * 0.9).toFixed(2)),
    suggestedPrice: Number(payload.price.toFixed(2)),
    promoPriceFloor: Number((minVariantPrice * 0.95).toFixed(2)),
  };

  return {
    minPrice: Number(policy.minPrice.toFixed(2)),
    suggestedPrice: Number(policy.suggestedPrice.toFixed(2)),
    promoPriceFloor: Number(policy.promoPriceFloor.toFixed(2)),
  };
}

export const GET = createCatalogItemsGetHandler({
  getActor: getActorFromRequest,
  canManageCatalog,
  async listCatalogItems(filters) {
    if (process.env.USERUAH_C2 !== '1') return listCatalogItems(filters);
    const { isC2Runtime } = await import('@/lib/c2-runtime');
    const { projectC2Product } = await import('@/lib/c2-catalog');
    if (!isC2Runtime()) return [];
    const items = await listCatalogItems({ publicationStatus: 'published' });
    return items.flatMap(item => {
      const view = projectC2Product(item);
      return view ? [{ ...item, variants: view.variants }] : [];
    });
  },
  json: (body, init) => NextResponse.json(body, init),
  publicNoStoreHeaders: NO_STORE_HEADERS,
  privateNoStoreHeaders: PRIVATE_NO_STORE_HEADERS,
});

export async function POST(request: Request) {
  const csrfError = sameOriginMutationErrorResponse(request);
  if (csrfError) return csrfError;
  const actor = getActorFromRequest(request);
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!canManageCatalog(actor)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await readJsonRequest(request, MAX_CATALOG_ITEM_BODY_BYTES);
  if (!body.ok) {
    const failure = jsonRequestErrorResponse(body.reason);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
  const payload = body.value;
  if (!isValidPayload(payload)) {
    return NextResponse.json({ error: 'validation_error' }, { status: 422 });
  }

  const businessRuleIssues = validateCatalogItemBusinessRules({
    image: payload.image,
    colorImages: payload.colorImages,
    installmentCount: payload.installmentCount,
    price: payload.price,
    variants: payload.variants,
  });
  if (businessRuleIssues.length > 0) {
    return NextResponse.json({ error: 'validation_error', detail: 'catalog_business_rules_failed', issues: businessRuleIssues }, { status: 422 });
  }

  const artwork = await getArtwork(payload.artworkId);
  if (!artwork) return NextResponse.json({ error: 'artwork_not_found' }, { status: 404 });
  if (artwork.status !== 'approved') {
    return NextResponse.json({ error: 'invalid_transition', detail: 'artwork_must_be_approved' }, { status: 409 });
  }

  const applicability = artwork.metadata.applicability;
  if (applicability?.allowedProductBaseIds?.length && !applicability.allowedProductBaseIds.includes(payload.productBaseId)) {
    return NextResponse.json({ error: 'validation_error', detail: 'artwork_not_allowed_for_product_base' }, { status: 422 });
  }
  if (applicability?.blockedProductBaseIds?.includes(payload.productBaseId)) {
    return NextResponse.json({ error: 'validation_error', detail: 'artwork_blocked_for_product_base' }, { status: 422 });
  }
  if (applicability?.allowedCategories?.length && payload.category && !applicability.allowedCategories.includes(payload.category)) {
    return NextResponse.json({ error: 'validation_error', detail: 'artwork_not_allowed_for_category' }, { status: 422 });
  }
  if (applicability?.allowedFits?.length && !applicability.allowedFits.includes(payload.fit)) {
    return NextResponse.json({ error: 'validation_error', detail: 'artwork_not_allowed_for_fit' }, { status: 422 });
  }
  if (
    applicability?.allowedPrintTypes?.length &&
    !applicability.allowedPrintTypes.some((row) => row.toLowerCase() === payload.printTypeDescription.toLowerCase())
  ) {
    return NextResponse.json({ error: 'validation_error', detail: 'artwork_not_allowed_for_print_type' }, { status: 422 });
  }

  const pricingPolicy = buildPricingPolicy(payload);
  if (pricingPolicy.promoPriceFloor < pricingPolicy.minPrice) {
    return NextResponse.json({ error: 'validation_error', detail: 'promo_floor_below_min_price' }, { status: 422 });
  }
  if (payload.price < pricingPolicy.minPrice) {
    return NextResponse.json({ error: 'validation_error', detail: 'catalog_price_below_min_price' }, { status: 422 });
  }

  const supplierFieldProbe = {
    priceTable: payload.price,
    productionLeadTime: payload.variants.length,
    materialSpec: payload.fabric,
  };
  const completion = evaluateRequiredFieldsCompletion('supplier', supplierFieldProbe);
  const impactSensitive = detectImpactSensitiveFields('supplier', ['priceTable', 'materialSpec', 'productionLeadTime']);

  const initialStatus: CatalogItemStatus = impactSensitive.length > 0 ? 'pending_review' : 'draft';
  let item: Awaited<ReturnType<typeof createCatalogItem>>['item'];
  let created: boolean;
  try {
    const result = await createCatalogItem({ ...payload, pricingPolicy, initialStatus });
    item = result.item;
    created = result.created;
  } catch {
    return NextResponse.json({ error: 'catalog_persistence_unavailable' }, { status: 503 });
  }
  const impactReview =
    impactSensitive.length > 0
      ? await createImpactReview({
          domain: 'supplier_catalog',
          entityType: 'CatalogItem',
          entityId: item.catalogItemId,
          sensitiveFields: impactSensitive,
          requestedBy: actor?.actorId ?? 'unknown',
          priority: impactSensitive.includes('priceTable') ? 'high' : 'normal',
          slaHours: 2,
        })
      : null;
  if (impactReview?.review) {
    const overdueAtCreation = new Date(impactReview.review.dueAt).getTime() < Date.now();
    await notifyImpactReviewEvent({
      event: overdueAtCreation ? 'created_overdue' : 'created_pending',
      reviewId: impactReview.review.reviewId,
      entityId: item.catalogItemId,
      actorId: actor?.actorId ?? 'unknown',
      actorRole: actor?.actorRole ?? 'unknown',
      dueAt: impactReview.review.dueAt,
    });
  }
  appendAuditLog({
    actor_id: actor?.actorId ?? 'unknown',
    actor_role: actor?.actorRole ?? 'unknown',
    action: 'catalog_item_created',
    entity_type: 'CatalogItem',
    entity_id: item.catalogItemId,
    previous_status: created ? 'none' : item.publicationStatus,
    new_status: item.publicationStatus,
    reason: `artwork:${item.artworkId}`,
  });

  return NextResponse.json(
    {
      ok: true,
      item,
      created,
      governance: {
        supplierRegistrationComplete: completion.complete,
        missingSupplierFields: completion.missing,
        requiresImpactReview: impactSensitive.length > 0,
        impactSensitiveFields: impactSensitive,
        initialStatus,
        reviewId: impactReview?.review.reviewId ?? null,
        reviewDueAt: impactReview?.review.dueAt ?? null,
      },
    },
    { status: created ? 201 : 200, headers: PRIVATE_NO_STORE_HEADERS }
  );
}
