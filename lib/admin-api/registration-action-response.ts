import { PRIVATE_NO_STORE_HEADERS } from '@/lib/http-cache';

export function createAdminRegistrationActionSuccessResponse() {
  return Response.json({ ok: true }, { headers: PRIVATE_NO_STORE_HEADERS });
}
