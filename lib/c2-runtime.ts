import { isC2Database } from './mysql-runtime';

// A process profile only. No URL, cookie or actor can opt in.
export function isC2Runtime() {
  if (process.env.USERUAH_C2 !== '1') return false;
  if (process.env.NODE_ENV !== 'development' || !isC2Database() ||
      process.env.RBAC_ACTIVE !== 'true' || process.env.ALLOW_HEADER_ACTOR_FALLBACK !== 'false' ||
      (process.env.AUTH_SESSION_SECRET?.trim().length ?? 0) < 32) {
    throw new Error('c2_invalid_runtime');
  }
  return true;
}
