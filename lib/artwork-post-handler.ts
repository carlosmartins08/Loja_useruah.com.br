import type { AccessActor } from '@/lib/access-control';
import type { ArtworkRecord } from '@/lib/artwork-store';
import { parseHttpsArtworkAssetUrl } from '@/lib/artwork-asset-url';
import { hasOnlyKeys } from '@/lib/object-validation';

export const MAX_ARTWORK_BODY_BYTES = 128 * 1024;

interface CreateArtworkPayload {
  sourceAsset: string;
  metadata: ArtworkRecord['metadata'];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidCreateArtworkPayload(payload: unknown): payload is CreateArtworkPayload {
  if (!isRecord(payload)) return false;
  const body = payload;
  if (!hasOnlyKeys(body, ['sourceAsset', 'metadata'])) return false;
  if (!isRecord(body.metadata)) return false;
  const metadata = body.metadata;
  if (!hasOnlyKeys(metadata, ['theme', 'category', 'tags', 'applicability'])) return false;
  const applicabilityValue = metadata.applicability;
  if (applicabilityValue !== undefined && !isRecord(applicabilityValue)) return false;
  if (isRecord(applicabilityValue)) {
    const applicability = applicabilityValue;
    if (!hasOnlyKeys(applicability, ['allowedProductBaseIds', 'allowedCategories', 'allowedFits', 'allowedPrintTypes', 'blockedProductBaseIds'])) return false;
    const arrayOfStrings = (value: unknown) => Array.isArray(value) && value.every((row) => typeof row === 'string' && row.trim().length > 0);
    if (applicability.allowedProductBaseIds !== undefined && !arrayOfStrings(applicability.allowedProductBaseIds)) return false;
    if (applicability.allowedCategories !== undefined && !arrayOfStrings(applicability.allowedCategories)) return false;
    if (
      applicability.allowedFits !== undefined &&
      (!Array.isArray(applicability.allowedFits) ||
        !applicability.allowedFits.every((fit) => fit === 'slim' || fit === 'regular' || fit === 'oversized'))
    ) {
      return false;
    }
    if (applicability.allowedPrintTypes !== undefined && !arrayOfStrings(applicability.allowedPrintTypes)) return false;
    if (applicability.blockedProductBaseIds !== undefined && !arrayOfStrings(applicability.blockedProductBaseIds)) return false;
  }

  return (
    typeof body.sourceAsset === 'string' &&
    parseHttpsArtworkAssetUrl(body.sourceAsset) !== null &&
    typeof metadata.theme === 'string' &&
    metadata.theme.trim().length > 0 &&
    typeof metadata.category === 'string' &&
    metadata.category.trim().length > 0 &&
    Array.isArray(metadata.tags) &&
    metadata.tags.every((tag) => typeof tag === 'string' && tag.trim().length > 0)
  );
}

export interface ArtworkPostDependencies {
  sameOriginMutationErrorResponse(request: Request): Response | null;
  getActor(request: Request): AccessActor | null;
  isArtistTermPublished(): boolean;
  canCreateArtwork(actor: AccessActor | null): boolean;
  registrationActionErrorResponse(actorId: string, actorRole: AccessActor['actorRole'], action: 'create_artwork'): Promise<Response | null>;
  readJsonRequest(request: Request, maxBytes: number): Promise<{ ok: true; value: unknown } | { ok: false; reason: 'invalid_json' | 'payload_too_large' }>;
  jsonRequestErrorResponse(reason: 'invalid_json' | 'payload_too_large'): { error: string; status: number };
  createArtwork(input: { authorId: string; sourceAsset: string; metadata: ArtworkRecord['metadata'] }): Promise<ArtworkRecord>;
  appendAuditLog(input: {
    actor_id: string;
    actor_role: string;
    action: string;
    entity_type: string;
    entity_id: string;
    previous_status: string;
    new_status: string;
    reason: string;
  }): unknown;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

export function createArtworkPostHandler(deps: ArtworkPostDependencies) {
  return async function POST(request: Request): Promise<Response> {
    const csrfError = deps.sameOriginMutationErrorResponse(request);
    if (csrfError) return csrfError;
    const actor = deps.getActor(request);
    if (!actor) {
      return deps.json({ error: 'unauthorized' }, { status: 401 });
    }
    if (actor.actorRole === 'artist' && !deps.isArtistTermPublished()) {
      return deps.json({ error: 'term_not_published' }, { status: 403, headers: deps.privateNoStoreHeaders });
    }
    if (!deps.canCreateArtwork(actor)) {
      return deps.json({ error: 'forbidden' }, { status: 403 });
    }
    if (actor.actorRole === 'artist' || actor.actorRole === 'community_manager') {
      const eligibilityError = await deps.registrationActionErrorResponse(actor.actorId, actor.actorRole, 'create_artwork');
      if (eligibilityError) return eligibilityError;
    }

    const body = await deps.readJsonRequest(request, MAX_ARTWORK_BODY_BYTES);
    if (!body.ok) {
      const failure = deps.jsonRequestErrorResponse(body.reason);
      return deps.json({ error: failure.error }, { status: failure.status });
    }
    if (!isValidCreateArtworkPayload(body.value)) {
      return deps.json({ error: 'validation_error' }, { status: 422 });
    }

    let artwork: ArtworkRecord;
    try {
      artwork = await deps.createArtwork({
        authorId: actor?.actorId ?? 'anonymous-author',
        sourceAsset: body.value.sourceAsset.trim(),
        metadata: body.value.metadata,
      });
    } catch {
      return deps.json({ error: 'artwork_persistence_unavailable' }, { status: 503 });
    }

    deps.appendAuditLog({
      actor_id: actor?.actorId ?? 'anonymous-author',
      actor_role: actor?.actorRole ?? 'anonymous',
      action: 'artwork_submitted',
      entity_type: 'Artwork',
      entity_id: artwork.artworkId,
      previous_status: 'none',
      new_status: artwork.status,
      reason: 'catalog_submission',
    });

    return deps.json({ ok: true, artwork }, { status: 201, headers: deps.privateNoStoreHeaders });
  };
}
