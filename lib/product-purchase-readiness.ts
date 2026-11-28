/**
 * CatalogItem variants currently expose a free-form label and image, but no
 * structured color/size dimensions. Until those dimensions can be resolved to
 * the exact submitted SKU, all storefront purchase entry points stay closed.
 */
export const PRODUCT_PURCHASE_READINESS = {
  canPurchase: false,
  reason: 'sku_mapping_unavailable',
  message: 'A compra está temporariamente indisponível enquanto validamos as opções de cor e tamanho deste produto.',
} as const;

export function getProductPurchaseReadinessFailure(readiness: { canPurchase: boolean; reason: string } = PRODUCT_PURCHASE_READINESS) {
  return readiness.canPurchase
    ? null
    : { error: 'purchase_temporarily_unavailable', detail: readiness.reason };
}
