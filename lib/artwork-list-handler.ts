import type { AccessActor } from '@/lib/access-control';
import type { ArtworkStatus } from '@/lib/artwork-store';

interface ArtworkListInput {
  status?: ArtworkStatus;
  authorId?: string;
  submittedFrom?: string;
  submittedTo?: string;
}

export interface ArtworkListHandlerDependencies {
  getActor(request: Request): AccessActor | null;
  canReviewArtwork(actor: AccessActor | null): boolean;
  listArtworks(input: ArtworkListInput): Promise<unknown[]>;
  json(body: unknown, init?: ResponseInit): Response;
  privateNoStoreHeaders: HeadersInit;
}

function parseStatus(input: string | null): ArtworkStatus | undefined {
  if (!input) return undefined;
  if (input === 'submitted' || input === 'under_review' || input === 'approved' || input === 'rejected') return input;
  return undefined;
}

export function createArtworkListHandler(dependencies: ArtworkListHandlerDependencies) {
  return async function GET(request: Request): Promise<Response> {
    const actor = dependencies.getActor(request);
    if (!actor) return dependencies.json({ error: 'unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const requestedAuthor = searchParams.get('authorId');
    const canReadFullQueue = dependencies.canReviewArtwork(actor);
    if (!canReadFullQueue && requestedAuthor && requestedAuthor !== actor.actorId) {
      return dependencies.json({ error: 'forbidden' }, { status: 403 });
    }

    const input: ArtworkListInput = {
      status: parseStatus(searchParams.get('status')),
      authorId: canReadFullQueue ? requestedAuthor ?? undefined : actor.actorId,
      submittedFrom: searchParams.get('submittedFrom') ?? undefined,
      submittedTo: searchParams.get('submittedTo') ?? undefined,
    };

    try {
      const artworks = await dependencies.listArtworks(input);
      return dependencies.json({ ok: true, artworks }, { headers: dependencies.privateNoStoreHeaders });
    } catch {
      return dependencies.json({ error: 'artwork_persistence_unavailable' }, { status: 503 });
    }
  };
}
