import type { AccessActor } from '@/lib/access-control';
import type { CatalogItemRecord, CatalogItemStatus } from '@/lib/catalog-item-store';
import { getCatalogDisplayPrice } from '@/lib/catalog-presentation';

export interface CatalogItemsGetHandlerDependencies {
  getActor(request: Request): AccessActor | null;
  canManageCatalog(actor: AccessActor | null): boolean;
  listCatalogItems(filters?: { publicationStatus?: CatalogItemStatus; artworkId?: string }): Promise<CatalogItemRecord[]>;
  json(body: unknown, init?: ResponseInit): Response;
  publicNoStoreHeaders: HeadersInit;
  privateNoStoreHeaders: HeadersInit;
}

function parseStatus(input: string | null): CatalogItemStatus | undefined {
  if (!input) return undefined;
  if (input === 'draft' || input === 'pending_review' || input === 'ready' || input === 'published' || input === 'archived') return input;
  return undefined;
}

function toPublicCatalogItem(item: CatalogItemRecord) {
  return {
    catalogItemId: item.catalogItemId,
    name: item.name,
    price: item.price,
    displayPrice: getCatalogDisplayPrice(item),
    image: item.image,
    colorImages: item.colorImages,
    fit: item.fit,
    fabric: item.fabric,
    printTypeDescription: item.printTypeDescription,
    washGuide: item.washGuide,
    installmentCount: item.installmentCount,
    detailImages: item.detailImages,
    modelMockups: item.modelMockups,
    variants: item.variants,
    category: item.category,
    segment: item.segment,
    tags: item.tags ?? [],
  };
}

function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function searchPublicCatalogItems(items: CatalogItemRecord[], query: string, limit = 8) {
  const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  return items
    .map((item) => {
      const name = normalizeSearchText(item.name);
      const category = normalizeSearchText(item.category ?? 'Autoral');
      const segment = normalizeSearchText(item.segment ?? 'Customizada');
      const tags = (item.tags ?? []).map(normalizeSearchText);
      const score = tokens.reduce((total, token) => {
        if (name.includes(token)) return total + 5;
        if (tags.some((tag) => tag.includes(token))) return total + 4;
        if (category.includes(token) || segment.includes(token)) return total + 3;
        return total;
      }, 0);
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.item.name.localeCompare(right.item.name, 'pt-BR'))
    .slice(0, limit)
    .map(({ item }) => ({
      catalogItemId: item.catalogItemId,
      name: item.name,
      category: item.category ?? 'Autoral',
      segment: item.segment ?? 'Customizada',
      tags: item.tags ?? [],
      image: item.image,
    }));
}

export function createCatalogItemsGetHandler(deps: CatalogItemsGetHandlerDependencies) {
  return async function GET(request: Request): Promise<Response> {
    try {
      const actor = deps.getActor(request);
      const { searchParams } = new URL(request.url);
      const rawSearchQuery = searchParams.get('q');
      const requestedStatus = parseStatus(searchParams.get('publicationStatus'));
      const artworkId = searchParams.get('artworkId') ?? undefined;

      if (rawSearchQuery !== null) {
        const query = rawSearchQuery.trim();
        if (query.length > 80) {
          return deps.json({ error: 'invalid_search_query' }, { status: 400 });
        }
        if (normalizeSearchText(query).length < 3) {
          return deps.json({ ok: true, items: [] }, { headers: deps.privateNoStoreHeaders });
        }

        const publishedItems = await deps.listCatalogItems({ publicationStatus: 'published' });
        return deps.json(
          { ok: true, items: searchPublicCatalogItems(publishedItems, query) },
          { headers: deps.privateNoStoreHeaders }
        );
      }

      if (!deps.canManageCatalog(actor)) {
        const publicItems = await deps.listCatalogItems({ publicationStatus: 'published' });
        return deps.json({ ok: true, items: publicItems.map(toPublicCatalogItem) }, { headers: deps.publicNoStoreHeaders });
      }

      const items = await deps.listCatalogItems({ publicationStatus: requestedStatus, artworkId });
      return deps.json({ ok: true, items }, { headers: deps.privateNoStoreHeaders });
    } catch {
      return deps.json({ error: 'catalog_persistence_unavailable' }, { status: 503 });
    }
  };
}
