import { randomUUID } from 'crypto';
import type { Pool } from 'mysql2/promise';
import { readStoreFile, writeStoreFile } from '@/lib/dev-store';
import { getMysqlPool, shouldUseMysql, type MysqlResult, type MysqlRow } from '@/lib/mysql-runtime';
import { normalizeEditorialCatalogAssetPath } from '@/lib/product-artwork';
import type { CatalogCategory, CatalogSegment } from '@/lib/catalog-taxonomy';

export type CatalogItemStatus = 'draft' | 'pending_review' | 'ready' | 'published' | 'archived';

export interface CatalogItemVariant {
  variantId: string;
  label: string;
  price: number;
  image: string;
  inStock: boolean;
}

export interface CatalogItemRecord {
  catalogItemId: string;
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
  variants: CatalogItemVariant[];
  category?: CatalogCategory;
  segment?: CatalogSegment;
  tags?: string[];
  pricingPolicy?: {
    minPrice: number;
    suggestedPrice: number;
    promoPriceFloor: number;
  };
  publicationStatus: CatalogItemStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  unpublishedAt?: string;
  publicationReason?: string;
}

export interface CatalogItemBusinessRuleInput {
  image: string;
  colorImages: Record<string, string>;
  installmentCount: number;
  price: number;
  variants: CatalogItemVariant[];
}

type CatalogState = Record<string, CatalogItemRecord>;

function normalizeMediaItems(items: Array<{ label: string; src: string }>) {
  return items.map((item) => ({
    ...item,
    src: normalizeEditorialCatalogAssetPath(item.src),
  }));
}

function normalizeColorImages(colorImages: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(colorImages).map(([label, src]) => [label, normalizeEditorialCatalogAssetPath(src)])
  );
}

function normalizeVariants(variants: CatalogItemVariant[]) {
  return variants.map((variant) => ({
    ...variant,
    image: normalizeEditorialCatalogAssetPath(variant.image),
  }));
}

function normalizeCatalogItemRecord(record: CatalogItemRecord): CatalogItemRecord {
  return {
    ...record,
    image: normalizeEditorialCatalogAssetPath(record.image),
    colorImages: normalizeColorImages(record.colorImages),
    detailImages: normalizeMediaItems(record.detailImages),
    modelMockups: normalizeMediaItems(record.modelMockups),
    variants: normalizeVariants(record.variants),
  };
}

function readCatalog(): CatalogState {
  const state = readStoreFile<CatalogState>('catalog-items', {});
  return Object.fromEntries(
    Object.entries(state).map(([catalogItemId, record]) => [catalogItemId, normalizeCatalogItemRecord(record)])
  );
}

function writeCatalog(value: CatalogState) {
  const normalized = Object.fromEntries(
    Object.entries(value).map(([catalogItemId, record]) => [catalogItemId, normalizeCatalogItemRecord(record)])
  );
  writeStoreFile('catalog-items', normalized);
}

function toMysqlDatetime(iso: string) {
  return iso.replace('T', ' ').replace('Z', '');
}

function mysqlDatetimeToIso(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const withT = value.includes('T') ? value : value.replace(' ', 'T');
  return withT.endsWith('Z') ? withT : `${withT}Z`;
}

function parseMysqlJson<T>(value: unknown, fallback: T): T {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  if (value !== null && typeof value === 'object') return value as T;
  return fallback;
}

function decodeCatalogItem(row: MysqlRow): CatalogItemRecord {
  return {
    catalogItemId: String(row.catalog_item_id),
    artworkId: String(row.artwork_id),
    productBaseId: String(row.product_base_id),
    name: String(row.name),
    price: Number(row.price),
    image: String(row.image),
    colorImages: parseMysqlJson(row.color_images_json, {}),
    fit: row.fit as CatalogItemRecord['fit'],
    fabric: String(row.fabric),
    printTypeDescription: String(row.print_type_description),
    washGuide: String(row.wash_guide),
    installmentCount: Number(row.installment_count),
    detailImages: parseMysqlJson(row.detail_images_json, []),
    modelMockups: parseMysqlJson(row.model_mockups_json, []),
    variants: parseMysqlJson(row.variants_json, []),
    category: row.category ? (String(row.category) as CatalogItemRecord['category']) : undefined,
    segment: row.segment ? (String(row.segment) as CatalogItemRecord['segment']) : undefined,
    tags: parseMysqlJson(row.tags_json, undefined),
    pricingPolicy: parseMysqlJson(row.pricing_policy_json, undefined),
    publicationStatus: row.publication_status as CatalogItemStatus,
    createdAt: mysqlDatetimeToIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: mysqlDatetimeToIso(row.updated_at) ?? new Date().toISOString(),
    publishedAt: mysqlDatetimeToIso(row.published_at),
    unpublishedAt: mysqlDatetimeToIso(row.unpublished_at),
    publicationReason: row.publication_reason ? String(row.publication_reason) : undefined,
  };
}

function rowToCatalogItem(row: MysqlRow): CatalogItemRecord {
  return normalizeCatalogItemRecord(decodeCatalogItem(row));
}

type CatalogMysqlExecutor = Pick<Pool, 'execute'>;

async function selectCatalogItemRow(mysql: CatalogMysqlExecutor, catalogItemId: string) {
  const [rows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [catalogItemId]);
  return rows[0];
}

// Require dateStrings on the verification connection. Validate before the
// compatibility mapper can replace an invalid value with a plausible default.
function assertCatalogRowEncoding(row: MysqlRow) {
  for (const key of ['created_at', 'updated_at', 'published_at', 'unpublished_at']) {
    const value = row[key];
    if (value === null && (key === 'published_at' || key === 'unpublished_at')) continue;
    const iso = mysqlDatetimeToIso(value);
    // mysql2's binary protocol omits the fractional part when it is zero.
    const canonical = iso?.replace(/(T\d{2}:\d{2}:\d{2})Z$/, '$1.000Z');
    if (
      !canonical ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(canonical) ||
      !Number.isFinite(Date.parse(canonical)) ||
      new Date(canonical).toISOString() !== canonical
    ) {
      throw new Error(`invalid_catalog_mysql_${key}`);
    }
  }

  for (const key of ['color_images_json', 'detail_images_json', 'model_mockups_json', 'variants_json', 'tags_json', 'pricing_policy_json']) {
    if (row[key] === null && (key === 'tags_json' || key === 'pricing_policy_json')) continue;
    const value = parseMysqlJson<unknown>(row[key], null);
    const expectsArray = key !== 'color_images_json' && key !== 'pricing_policy_json';
    if (!value || typeof value !== 'object' || Array.isArray(value) !== expectsArray) {
      throw new Error(`invalid_catalog_mysql_${key}`);
    }
  }
}

export async function readCatalogItemMysqlStrict(mysql: CatalogMysqlExecutor, catalogItemId: string) {
  const row = await selectCatalogItemRow(mysql, catalogItemId);
  if (!row) return null;
  assertCatalogRowEncoding(row);
  const raw = decodeCatalogItem(row);
  // Preserve empty strings that the compatibility mapper treats as absent.
  raw.category = row.category ?? undefined;
  raw.segment = row.segment ?? undefined;
  raw.publicationReason = row.publication_reason ?? undefined;
  return { raw, item: rowToCatalogItem(row) };
}

export async function insertCatalogItemMysql(mysql: CatalogMysqlExecutor, input: CatalogItemRecord) {
  const [result] = await mysql.execute<MysqlResult>(
    `INSERT INTO catalog_items (
      catalog_item_id, artwork_id, product_base_id, name, price, image, color_images_json, fit,
      fabric, print_type_description, wash_guide, installment_count, detail_images_json, model_mockups_json,
      variants_json, category, segment, tags_json, publication_status, created_at, updated_at,
      pricing_policy_json, published_at, unpublished_at, publication_reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.catalogItemId,
      input.artworkId,
      input.productBaseId,
      input.name,
      input.price,
      input.image,
      JSON.stringify(input.colorImages),
      input.fit,
      input.fabric,
      input.printTypeDescription,
      input.washGuide,
      input.installmentCount,
      JSON.stringify(input.detailImages),
      JSON.stringify(input.modelMockups),
      JSON.stringify(input.variants),
      input.category ?? null,
      input.segment ?? null,
      input.tags ? JSON.stringify(input.tags) : null,
      input.publicationStatus,
      toMysqlDatetime(input.createdAt),
      toMysqlDatetime(input.updatedAt),
      input.pricingPolicy ? JSON.stringify(input.pricingPolicy) : null,
      input.publishedAt ? toMysqlDatetime(input.publishedAt) : null,
      input.unpublishedAt ? toMysqlDatetime(input.unpublishedAt) : null,
      input.publicationReason ?? null,
    ]
  );
  return result;
}

export async function listCatalogItemsMysql(
  mysql: CatalogMysqlExecutor,
  filters?: { publicationStatus?: CatalogItemStatus; artworkId?: string }
) {
  const conditions: string[] = [];
  const params: string[] = [];
  if (filters?.publicationStatus) {
    conditions.push('publication_status = ?');
    params.push(filters.publicationStatus);
  }

  if (filters?.artworkId) {
    conditions.push('artwork_id = ?');
    params.push(filters.artworkId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const [rows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items ${whereClause} ORDER BY created_at DESC`, params);
  return rows.map(rowToCatalogItem);
}

function listCatalogItemsFromStore(filters?: { publicationStatus?: CatalogItemStatus; artworkId?: string }) {
  return Object.values(readCatalog()).filter((item) => {
    if (filters?.publicationStatus && item.publicationStatus !== filters.publicationStatus) return false;
    if (filters?.artworkId && item.artworkId !== filters.artworkId) return false;
    return true;
  });
}

export function validateCatalogItemBusinessRules(input: CatalogItemBusinessRuleInput) {
  const issues: string[] = [];

  if (!Number.isFinite(input.price) || input.price <= 0) {
    issues.push('catalog_price_invalid');
  }

  if (!Number.isInteger(input.installmentCount) || input.installmentCount <= 0) {
    issues.push('installment_count_invalid');
  }

  const colorImageValues = new Set(Object.values(input.colorImages).map((value) => value.trim()).filter(Boolean));
  if (!colorImageValues.has(input.image.trim())) {
    issues.push('primary_image_not_present_in_color_images');
  }

  const variantIds = new Set<string>();
  let inStockCount = 0;

  for (const variant of input.variants) {
    const variantId = variant.variantId.trim();
    const label = variant.label.trim();
    const image = variant.image.trim();

    if (!variantId) issues.push('variant_id_required');
    if (!label) issues.push('variant_label_required');
    if (!image) issues.push('variant_image_required');
    if (!Number.isFinite(variant.price) || variant.price <= 0) issues.push('variant_price_invalid');
    if (variantId) {
      if (variantIds.has(variantId)) issues.push('duplicate_variant_id');
      variantIds.add(variantId);
    }
    if (image && !colorImageValues.has(image) && image !== input.image.trim()) {
      issues.push('variant_image_not_mapped');
    }
    if (variant.inStock) inStockCount += 1;
  }

  if (inStockCount === 0) {
    issues.push('no_sellable_variant');
  }

  return Array.from(new Set(issues));
}

export async function createCatalogItem(
  input: Omit<CatalogItemRecord, 'catalogItemId' | 'publicationStatus' | 'createdAt' | 'updatedAt'> & {
    catalogItemId?: string;
    initialStatus?: CatalogItemStatus;
    overwriteExisting?: boolean;
  }
) {
  const now = new Date().toISOString();
  const catalogItemId = input.catalogItemId?.trim() || `CAT-${randomUUID()}`;
  const initialStatus = input.initialStatus ?? 'draft';

  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    const [existingRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [catalogItemId]);
    if (existingRows[0]) {
      const existing = rowToCatalogItem(existingRows[0]);
      if (input.overwriteExisting) {
        await mysql.execute<MysqlResult>(
          `UPDATE catalog_items SET
            artwork_id = ?, product_base_id = ?, name = ?, price = ?, image = ?, color_images_json = ?, fit = ?,
            fabric = ?, print_type_description = ?, wash_guide = ?, installment_count = ?, detail_images_json = ?,
            model_mockups_json = ?, variants_json = ?, category = ?, segment = ?, tags_json = ?, pricing_policy_json = ?,
            updated_at = ?
          WHERE catalog_item_id = ?`,
          [
            input.artworkId,
            input.productBaseId,
            input.name,
            input.price,
            input.image,
            JSON.stringify(input.colorImages),
            input.fit,
            input.fabric,
            input.printTypeDescription,
            input.washGuide,
            input.installmentCount,
            JSON.stringify(input.detailImages),
            JSON.stringify(input.modelMockups),
            JSON.stringify(input.variants),
            input.category ?? null,
            input.segment ?? null,
            input.tags ? JSON.stringify(input.tags) : null,
            input.pricingPolicy ? JSON.stringify(input.pricingPolicy) : existing.pricingPolicy ? JSON.stringify(existing.pricingPolicy) : null,
            toMysqlDatetime(now),
            catalogItemId,
          ]
        );
        const [patchedRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [catalogItemId]);
        return { item: rowToCatalogItem(patchedRows[0]), created: false as const };
      }
      if (!existing.pricingPolicy && input.pricingPolicy) {
        await mysql.execute<MysqlResult>(
          `UPDATE catalog_items SET pricing_policy_json = ?, updated_at = ? WHERE catalog_item_id = ?`,
          [JSON.stringify(input.pricingPolicy), toMysqlDatetime(now), catalogItemId]
        );
        const [patchedRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [catalogItemId]);
        return { item: rowToCatalogItem(patchedRows[0]), created: false as const };
      }
      return { item: existing, created: false as const };
    }

    await insertCatalogItemMysql(mysql, {
      ...input,
      catalogItemId,
      publicationStatus: initialStatus,
      createdAt: now,
      updatedAt: now,
      publishedAt: undefined,
      unpublishedAt: undefined,
      publicationReason: undefined,
    });

    const row = await selectCatalogItemRow(mysql, catalogItemId);
    return { item: rowToCatalogItem(row), created: true as const };
  }

  const state = readCatalog();
  if (state[catalogItemId]) {
    const existing = state[catalogItemId];
    if (input.overwriteExisting) {
      const overwritten: CatalogItemRecord = {
        ...existing,
        ...input,
        catalogItemId,
        publicationStatus: existing.publicationStatus,
        createdAt: existing.createdAt,
        updatedAt: now,
      };
      state[catalogItemId] = overwritten;
      writeCatalog(state);
      return { item: normalizeCatalogItemRecord(overwritten), created: false as const };
    }
    if (!existing.pricingPolicy && input.pricingPolicy) {
      const patched: CatalogItemRecord = {
        ...existing,
        pricingPolicy: input.pricingPolicy,
        updatedAt: now,
      };
      state[catalogItemId] = patched;
      writeCatalog(state);
      return { item: normalizeCatalogItemRecord(patched), created: false as const };
    }
    return { item: existing, created: false as const };
  }

  const record: CatalogItemRecord = {
    ...input,
    catalogItemId,
    publicationStatus: initialStatus,
    createdAt: now,
    updatedAt: now,
  };

  state[catalogItemId] = record;
  writeCatalog(state);
  return { item: normalizeCatalogItemRecord(record), created: true as const };
}

export async function listCatalogItems(filters?: { publicationStatus?: CatalogItemStatus; artworkId?: string }) {
  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    return listCatalogItemsMysql(mysql, filters);
  }

  return listCatalogItemsFromStore(filters);
}

export async function getCatalogItem(catalogItemId: string) {
  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    const row = await selectCatalogItemRow(mysql, catalogItemId);
    return row ? rowToCatalogItem(row) : null;
  }

  const state = readCatalog();
  return state[catalogItemId] ?? null;
}

export async function publishCatalogItem(input: { catalogItemId: string; reason?: string }) {
  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    const [rows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const current = rows[0];
    if (!current) return { kind: 'not_found' as const };
    const currentItem = rowToCatalogItem(current);
    if (process.env.USERUAH_C2 === '1') {
      const { isC2Runtime } = await import('./c2-runtime');
      const { matchesC2Draft } = await import('./c2-catalog');
      if (!isC2Runtime() || !matchesC2Draft(currentItem) || currentItem.variants[0].d2.offer.expiresAtMs <= Date.now()) {
        return { kind: 'invalid_transition' as const, item: currentItem };
      }
    }
    if (currentItem.publicationStatus === 'published') return { kind: 'already_published' as const, item: currentItem };
    if (currentItem.publicationStatus !== 'ready') return { kind: 'invalid_transition' as const, item: currentItem };

    const now = new Date().toISOString();
    await mysql.execute<MysqlResult>(
      `UPDATE catalog_items SET publication_status = ?, published_at = ?, publication_reason = ?, updated_at = ? WHERE catalog_item_id = ?`,
      ['published', toMysqlDatetime(now), input.reason?.trim() ?? null, toMysqlDatetime(now), input.catalogItemId]
    );
    const [updatedRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const updated = rowToCatalogItem(updatedRows[0]);
    return { kind: 'updated' as const, previous: currentItem, item: updated };
  }

  const state = readCatalog();
  const current = state[input.catalogItemId];
  if (!current) return { kind: 'not_found' as const };
  if (current.publicationStatus === 'published') return { kind: 'already_published' as const, item: current };
  if (current.publicationStatus !== 'ready') return { kind: 'invalid_transition' as const, item: current };

  const updated: CatalogItemRecord = {
    ...current,
    publicationStatus: 'published',
    publishedAt: new Date().toISOString(),
    publicationReason: input.reason?.trim(),
    updatedAt: new Date().toISOString(),
  };
  state[input.catalogItemId] = updated;
  writeCatalog(state);
  return { kind: 'updated' as const, previous: current, item: updated };
}

export async function markCatalogItemReady(input: { catalogItemId: string; reason?: string }) {
  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    const [rows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const current = rows[0];
    if (!current) return { kind: 'not_found' as const };
    const currentItem = rowToCatalogItem(current);
    if (currentItem.publicationStatus === 'ready') return { kind: 'already_ready' as const, item: currentItem };
    if (currentItem.publicationStatus !== 'draft' && currentItem.publicationStatus !== 'pending_review') {
      return { kind: 'invalid_transition' as const, item: currentItem };
    }

    const now = new Date().toISOString();
    await mysql.execute<MysqlResult>(
      `UPDATE catalog_items SET publication_status = ?, publication_reason = ?, updated_at = ? WHERE catalog_item_id = ?`,
      ['ready', input.reason?.trim() ?? null, toMysqlDatetime(now), input.catalogItemId]
    );
    const [updatedRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const updated = rowToCatalogItem(updatedRows[0]);
    return { kind: 'updated' as const, previous: currentItem, item: updated };
  }

  const state = readCatalog();
  const current = state[input.catalogItemId];
  if (!current) return { kind: 'not_found' as const };
  if (current.publicationStatus === 'ready') return { kind: 'already_ready' as const, item: current };
  if (current.publicationStatus !== 'draft' && current.publicationStatus !== 'pending_review') {
    return { kind: 'invalid_transition' as const, item: current };
  }

  const updated: CatalogItemRecord = {
    ...current,
    publicationStatus: 'ready',
    publicationReason: input.reason?.trim(),
    updatedAt: new Date().toISOString(),
  };
  state[input.catalogItemId] = updated;
  writeCatalog(state);
  return { kind: 'updated' as const, previous: current, item: updated };
}

export async function unpublishCatalogItem(input: { catalogItemId: string; reason: string }) {
  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    const [rows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const current = rows[0];
    if (!current) return { kind: 'not_found' as const };
    const currentItem = rowToCatalogItem(current);
    if (currentItem.publicationStatus !== 'published') return { kind: 'invalid_transition' as const, item: currentItem };
    if (!input.reason.trim()) return { kind: 'missing_reason' as const, item: currentItem };

    const now = new Date().toISOString();
    await mysql.execute<MysqlResult>(
      `UPDATE catalog_items SET publication_status = ?, unpublished_at = ?, publication_reason = ?, updated_at = ? WHERE catalog_item_id = ?`,
      ['archived', toMysqlDatetime(now), input.reason.trim(), toMysqlDatetime(now), input.catalogItemId]
    );
    const [updatedRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const updated = rowToCatalogItem(updatedRows[0]);
    return { kind: 'updated' as const, previous: currentItem, item: updated };
  }

  const state = readCatalog();
  const current = state[input.catalogItemId];
  if (!current) return { kind: 'not_found' as const };
  if (current.publicationStatus !== 'published') return { kind: 'invalid_transition' as const, item: current };
  if (!input.reason.trim()) return { kind: 'missing_reason' as const, item: current };

  const updated: CatalogItemRecord = {
    ...current,
    publicationStatus: 'archived',
    unpublishedAt: new Date().toISOString(),
    publicationReason: input.reason.trim(),
    updatedAt: new Date().toISOString(),
  };
  state[input.catalogItemId] = updated;
  writeCatalog(state);
  return { kind: 'updated' as const, previous: current, item: updated };
}

export async function reopenCatalogItem(input: { catalogItemId: string; reason: string }) {
  const mysql = await getMysqlPool();
  if (mysql && shouldUseMysql()) {
    const [rows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const current = rows[0];
    if (!current) return { kind: 'not_found' as const };
    const currentItem = rowToCatalogItem(current);
    if (currentItem.publicationStatus !== 'archived') return { kind: 'invalid_transition' as const, item: currentItem };
    if (!input.reason.trim()) return { kind: 'missing_reason' as const, item: currentItem };

    const now = new Date().toISOString();
    await mysql.execute<MysqlResult>(
      `UPDATE catalog_items SET publication_status = ?, publication_reason = ?, updated_at = ? WHERE catalog_item_id = ?`,
      ['draft', input.reason.trim(), toMysqlDatetime(now), input.catalogItemId]
    );
    const [updatedRows] = await mysql.execute<MysqlRow[]>(`SELECT * FROM catalog_items WHERE catalog_item_id = ?`, [input.catalogItemId]);
    const updated = rowToCatalogItem(updatedRows[0]);
    return { kind: 'updated' as const, previous: currentItem, item: updated };
  }

  const state = readCatalog();
  const current = state[input.catalogItemId];
  if (!current) return { kind: 'not_found' as const };
  if (current.publicationStatus !== 'archived') return { kind: 'invalid_transition' as const, item: current };
  if (!input.reason.trim()) return { kind: 'missing_reason' as const, item: current };

  const updated: CatalogItemRecord = {
    ...current,
    publicationStatus: 'draft',
    publicationReason: input.reason.trim(),
    updatedAt: new Date().toISOString(),
  };
  state[input.catalogItemId] = updated;
  writeCatalog(state);
  return { kind: 'updated' as const, previous: current, item: updated };
}
