import type { UserRole } from '@/lib/auth-session';

export const ROLE_HOME_ROUTES: Record<UserRole, string> = {
  customer: '/account',
  artist: '/artist',
  community_manager: '/community',
  affiliate: '/affiliate',
  supplier: '/supplier',
  curator: '/curation',
  support_agent: '/support',
  production_operator: '/production',
  finance_admin: '/finance',
  platform_admin: '/admin',
};

const PRIVATE_ROLE_NAMESPACE_ROOTS = new Set(
  Object.values(ROLE_HOME_ROUTES).map((route) => route.split('/').filter(Boolean)[0])
);

export function isPrivateRoleNamespacePath(pathname: string) {
  let normalizedPathname = pathname;
  let normalized = false;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      const decoded = decodeURIComponent(normalizedPathname);
      if (decoded === normalizedPathname) {
        normalized = true;
        break;
      }
      normalizedPathname = decoded;
    } catch {
      return true;
    }
  }
  if (!normalized) return true;

  const firstSegment = normalizedPathname.replace(/\\/g, '/').split('/').filter(Boolean)[0];
  return firstSegment ? PRIVATE_ROLE_NAMESPACE_ROOTS.has(firstSegment) : false;
}
