'use client';

import React from 'react';
import { useUser } from '@/context/UserContext';
import { ROLE_LABEL, sortRolesForUi } from '@/lib/role-scope';
import type { UserRole } from '@/lib/auth-session';

interface RoleSwitcherProps {
  variant?: 'desktop' | 'mobile';
  hideWhenSingleRole?: boolean;
}

export function RoleSwitcher({ variant = 'desktop', hideWhenSingleRole = false }: RoleSwitcherProps) {
  const { isAuthenticated, userRole, userRoles, isSwitchingRole, switchActiveRole } = useUser();
  const [error, setError] = React.useState<string | null>(null);
  const selectId = React.useId();
  const errorId = `${selectId}-error`;
  const roles = React.useMemo(() => sortRolesForUi(userRoles), [userRoles]);

  if (!isAuthenticated || (hideWhenSingleRole && roles.length <= 1)) return null;

  const isMobile = variant === 'mobile';
  const handleChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextRole = event.currentTarget.value as UserRole;
    const result = await switchActiveRole(nextRole);
    setError(result.ok ? null : 'Não foi possível alterar o papel agora. Seu acesso atual foi mantido.');
  };

  return (
    <div className={isMobile ? 'mb-8 rounded-2xl border border-ruah-100 bg-ruah-50 p-4' : 'flex items-center gap-2'}>
      <label
        htmlFor={selectId}
        className={isMobile ? 'mb-2 block text-[10px] font-bold uppercase tracking-[0.12em] text-ruah-500' : 'text-[9px] font-bold uppercase tracking-[0.14em] text-ruah-400'}
      >
        Papel ativo
      </label>
      {roles.length > 1 ? (
        <select
          id={selectId}
          value={userRole}
          onChange={handleChange}
          disabled={isSwitchingRole}
          aria-busy={isSwitchingRole}
          aria-describedby={error ? errorId : undefined}
          className={`${isMobile
            ? 'h-11 w-full rounded-xl border border-ruah-200 bg-white px-3 text-xs font-bold uppercase tracking-[0.08em] text-ruah-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold'
            : 'h-8 rounded-full border border-ruah-100 bg-white px-3 text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold'} ${isSwitchingRole ? 'cursor-wait opacity-60' : ''}`}
        >
          {roles.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABEL[role] ?? role}
            </option>
          ))}
        </select>
      ) : (
        <span className="rounded-full border border-ruah-100 bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-ruah-950">
          {ROLE_LABEL[userRole] ?? userRole}
        </span>
      )}
      {isSwitchingRole ? <p role="status" aria-live="polite" className="text-[10px] font-medium text-ruah-500">Alterando papel...</p> : null}
      {error ? <p id={errorId} role="alert" className="mt-2 text-xs font-medium text-red-700">{error}</p> : null}
    </div>
  );
}
