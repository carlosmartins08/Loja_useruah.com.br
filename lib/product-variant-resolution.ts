export interface VariantSelection {
  readonly catalogItemId: string;
  readonly colorId: string;
  readonly sizeId: string;
}

export interface VariantDefinition {
  readonly variantId: string;
  readonly colorId: string;
  readonly sizeId: string;
  readonly sku: string;
  readonly inStock: boolean;
}

export interface ProductVariantGrid {
  readonly catalogItemId: string;
  readonly variants: readonly VariantDefinition[];
}

type RejectionReason =
  | 'invalid_selection'
  | 'product_mismatch'
  | 'invalid_grid'
  | 'duplicate_variant_id'
  | 'duplicate_sku'
  | 'duplicate_combination'
  | 'combination_not_found';

export type VariantResolution =
  | (VariantSelection & {
      readonly status: 'available' | 'sold_out';
      readonly variantId: string;
      readonly sku: string;
    })
  | { readonly status: 'rejected'; readonly reason: RejectionReason };

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function reject(reason: RejectionReason): VariantResolution {
  return { status: 'rejected', reason };
}

/** Resolve identity within one product. Simulated stock never authorizes purchase. */
export function resolveProductVariant(grid: ProductVariantGrid, selection: VariantSelection): VariantResolution {
  if (!validId(selection?.catalogItemId) || !validId(selection.colorId) || !validId(selection.sizeId)) {
    return reject('invalid_selection');
  }
  if (!validId(grid?.catalogItemId)) return reject('invalid_grid');
  if (grid.catalogItemId !== selection.catalogItemId) return reject('product_mismatch');
  if (!Array.isArray(grid.variants) || grid.variants.length === 0) return reject('invalid_grid');

  const ids = new Set<string>();
  const skus = new Set<string>();
  const pairs = new Set<string>();
  let match: VariantDefinition | undefined;
  for (const row of grid.variants) {
    if (!validId(row?.variantId) || !validId(row.sku) || !validId(row.colorId) ||
        !validId(row.sizeId) || typeof row.inStock !== 'boolean') {
      return reject('invalid_grid');
    }
    ids.add(row.variantId);
    skus.add(row.sku);
    pairs.add(JSON.stringify([row.colorId, row.sizeId]));
    if (row.colorId === selection.colorId && row.sizeId === selection.sizeId) match = row;
  }

  // Check the entire grid in fixed priority, even when a match came first.
  const count = grid.variants.length;
  if (ids.size !== count) return reject('duplicate_variant_id');
  if (skus.size !== count) return reject('duplicate_sku');
  if (pairs.size !== count) return reject('duplicate_combination');
  if (!match) return reject('combination_not_found');

  return {
    status: match.inStock ? 'available' : 'sold_out',
    catalogItemId: grid.catalogItemId,
    variantId: match.variantId,
    colorId: match.colorId,
    sizeId: match.sizeId,
    sku: match.sku,
  };
}
