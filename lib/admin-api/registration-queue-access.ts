import { NextResponse } from 'next/server';
import { getActorFromRequest, isRbacConfigured, type AccessActor } from '@/lib/access-control';
import { canReadRegistrationQueue } from '@/lib/role-matrix/permission-matrix';
import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export type RegistrationQueueAccessResult =
  | { ok: true; actor: AccessActor }
  | { ok: false; response: Response };

export type RegistrationQueueAccessGuard = (request: Request) => RegistrationQueueAccessResult;

export interface RegistrationQueueAccessDependencies {
  isRbacConfigured(): boolean;
  getActorFromRequest(request: Request): AccessActor | null;
}

export function createRegistrationQueueAccessGuard(
  dependencies: RegistrationQueueAccessDependencies,
): RegistrationQueueAccessGuard {
  return function authorizeRegistrationQueueRead(request: Request) {
    if (!dependencies.isRbacConfigured()) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'service_unavailable' }, { status: 503, headers: PRIVATE_NO_STORE_HEADERS }),
      };
    }

    const actor = dependencies.getActorFromRequest(request);
    if (!actor) {
      return { ok: false, response: NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: PRIVATE_NO_STORE_HEADERS }) };
    }
    if (!canReadRegistrationQueue(actor.actorRole)) {
      return { ok: false, response: NextResponse.json({ error: 'forbidden' }, { status: 403, headers: PRIVATE_NO_STORE_HEADERS }) };
    }

    return { ok: true, actor };
  };
}

export const authorizeRegistrationQueueRead = createRegistrationQueueAccessGuard({
  isRbacConfigured,
  getActorFromRequest,
});
