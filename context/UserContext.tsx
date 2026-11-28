'use client';

import React from 'react';

import type { UserRole } from '@/lib/auth-session';
import type { RegistrationStatus } from '@/lib/role-matrix/registration-matrix';

interface UserContextType {
  profilePhoto: string | null;
  setProfilePhotoFile: (file: File | null) => void;
  userName: string;
  userRole: UserRole;
  userRoles: UserRole[];
  userEmail: string;
  userId: string;
  isAuthenticated: boolean;
  isSessionReady: boolean;
  registrationStatusUnavailable: boolean;
  registrationStatus: RegistrationStatus | null;
  isSwitchingRole: boolean;
  refreshSession: (options?: { refreshRegistration?: boolean }) => Promise<UserRole | null>;
  refreshRegistration: () => Promise<void>;
  switchActiveRole: (role: UserRole) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<boolean>;
}

const UserContext = React.createContext<UserContextType | undefined>(undefined);
const SESSION_CHANGE_CHANNEL = 'ruah-session-events';
const SESSION_CHANGE_STORAGE_KEY = 'ruah-session-change';

function removeOptionalLocalStorageItem(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Optional legacy-key cleanup must not block session initialization or logout.
  }
}

function broadcastSessionChange(type: 'logout' | 'active-role-changed') {
  if (typeof window === 'undefined') return;

  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(SESSION_CHANGE_CHANNEL);
      channel.postMessage({ type });
      channel.close();
      return;
    }
  } catch {
    // Fall back to the storage event where BroadcastChannel is unavailable.
  }

  try {
    window.localStorage.setItem(SESSION_CHANGE_STORAGE_KEY, `${type}:${Date.now()}:${Math.random()}`);
  } catch {
    // Cross-tab notification is best-effort; the confirmed logout still applies here.
  }
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [profilePhoto, setProfilePhoto] = React.useState<string | null>(null);
  const profilePhotoUrlRef = React.useRef<string | null>(null);
  const pendingProfilePhotoRevocationsRef = React.useRef<string[]>([]);
  const [userRole, setUserRole] = React.useState<UserRole>('customer');
  const [userRoles, setUserRoles] = React.useState<UserRole[]>(['customer']);
  const [userName, setUserName] = React.useState('');
  const [userEmail, setUserEmail] = React.useState('');
  const [userId, setUserId] = React.useState('');
  const [isAuthenticated, setIsAuthenticated] = React.useState(false);
  const [isSessionReady, setIsSessionReady] = React.useState(false);
  const [sessionExpiresAtClientMs, setSessionExpiresAtClientMs] = React.useState<number | null>(null);
  const [registrationStatus, setRegistrationStatus] = React.useState<RegistrationStatus | null>(null);
  const [registrationStatusUnavailable, setRegistrationStatusUnavailable] = React.useState(false);
  const [isSwitchingRole, setIsSwitchingRole] = React.useState(false);
  const roleSwitchPromise = React.useRef<Promise<{ ok: boolean; error?: string }> | null>(null);
  const roleSwitchTarget = React.useRef<UserRole | null>(null);

  const resetToGuestSession = React.useCallback(() => {
    setIsAuthenticated(false);
    setSessionExpiresAtClientMs(null);
    setUserRole('customer');
    setUserRoles(['customer']);
    if (profilePhotoUrlRef.current) URL.revokeObjectURL(profilePhotoUrlRef.current);
    for (const url of pendingProfilePhotoRevocationsRef.current) URL.revokeObjectURL(url);
    pendingProfilePhotoRevocationsRef.current = [];
    profilePhotoUrlRef.current = null;
    setProfilePhoto(null);
    setUserName('');
    setUserEmail('');
    setUserId('');
    setRegistrationStatus(null);
    setRegistrationStatusUnavailable(false);
    removeOptionalLocalStorageItem('ruah_profile_photo');
    removeOptionalLocalStorageItem('ruah_user_role');
  }, []);

  React.useEffect(() => {
    const urls = pendingProfilePhotoRevocationsRef.current.splice(0);
    for (const url of urls) URL.revokeObjectURL(url);
  }, [profilePhoto]);

  React.useEffect(() => () => {
    const urls = new Set(pendingProfilePhotoRevocationsRef.current);
    if (profilePhotoUrlRef.current) urls.add(profilePhotoUrlRef.current);
    for (const url of urls) URL.revokeObjectURL(url);
  }, []);

  const refreshRegistration = React.useCallback(async () => {
    setRegistrationStatusUnavailable(false);
    try {
      const response = await fetch('/api/auth/registration/me', { cache: 'no-store' });
      if (!response.ok) {
        setRegistrationStatus(null);
        setRegistrationStatusUnavailable(true);
        return;
      }
      const payload = (await response.json()) as {
        authenticated: boolean;
        registration: null | { status: RegistrationStatus };
      };
      if (!payload.authenticated) {
        setRegistrationStatusUnavailable(true);
        setRegistrationStatus(null);
        return;
      }
      if (!payload.registration) {
        setRegistrationStatus(null);
        return;
      }
      setRegistrationStatus(payload.registration.status);
    } catch {
      setRegistrationStatus(null);
      setRegistrationStatusUnavailable(true);
    }
  }, []);

  const refreshSession = React.useCallback(async (options?: { refreshRegistration?: boolean }): Promise<UserRole | null> => {
    try {
      const response = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!response.ok) {
        resetToGuestSession();
        setIsSessionReady(true);
        return null;
      }
      const payload = (await response.json()) as {
        authenticated: boolean;
        session: null | { userId: string; userName: string; userEmail: string; userRole: UserRole; roles?: UserRole[]; activeRole?: UserRole };
        expiresInSeconds?: number;
      };

      if (!payload.authenticated || !payload.session) {
        resetToGuestSession();
        setIsSessionReady(true);
        return null;
      }

      setIsAuthenticated(true);
      const sessionRole = payload.session.activeRole ?? payload.session.userRole;
      setUserRole(sessionRole);
      setUserRoles(
        Array.isArray(payload.session.roles) && payload.session.roles.length > 0 ? payload.session.roles : [sessionRole]
      );
      setUserName(payload.session.userName);
      setUserEmail(payload.session.userEmail);
      setUserId(payload.session.userId);
      setSessionExpiresAtClientMs(
        typeof payload.expiresInSeconds === 'number' && Number.isFinite(payload.expiresInSeconds) && payload.expiresInSeconds > 0
          ? Date.now() + payload.expiresInSeconds * 1000
          : null
      );
      if (options?.refreshRegistration !== false) await refreshRegistration();
      return sessionRole;
    } catch {
      // On network/session parse failures, fallback to guest to avoid stale privileged state.
      resetToGuestSession();
      return null;
    } finally {
      setIsSessionReady(true);
    }
  }, [refreshRegistration, resetToGuestSession]);

  React.useEffect(() => {
    if (!isAuthenticated || sessionExpiresAtClientMs === null) return;

    let verificationStarted = false;
    const revalidateSession = () => {
      if (verificationStarted) return;
      verificationStarted = true;
      setIsSessionReady(false);
      void refreshSession({ refreshRegistration: false })
        .then((role) => {
          if (role === null) window.location.replace('/login');
        })
        .finally(() => {
          verificationStarted = false;
        });
    };

    const timeoutId = window.setTimeout(
      revalidateSession,
      Math.max(0, sessionExpiresAtClientMs - Date.now() + 100)
    );
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() >= sessionExpiresAtClientMs) revalidateSession();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, refreshSession, sessionExpiresAtClientMs]);

  const logout = React.useCallback(async () => {
    let confirmed = false;
    try {
      const response = await fetch('/api/auth/session', { method: 'DELETE' });
      confirmed = response.ok;
    } catch {
      confirmed = false;
    }

    if (!confirmed) {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        if (response.ok) {
          const payload = (await response.json()) as { authenticated?: boolean; session?: unknown };
          confirmed = payload.authenticated === false && payload.session === null;
        }
      } catch {
        confirmed = false;
      }
    }

    if (!confirmed) return false;
    resetToGuestSession();
    broadcastSessionChange('logout');
    setIsSessionReady(true);
    return true;
  }, [resetToGuestSession]);

  React.useEffect(() => {
    const handleRemoteSessionChange = (type: 'logout' | 'active-role-changed') => {
      if (type === 'logout') {
        resetToGuestSession();
        setIsSessionReady(true);
        window.location.replace('/login');
        return;
      }

      window.location.reload();
    };

    let channel: BroadcastChannel | null = null;
    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(SESSION_CHANGE_CHANNEL);
        channel.onmessage = (event: MessageEvent<unknown>) => {
          if (
            event.data &&
            typeof event.data === 'object' &&
            ((event.data as { type?: unknown }).type === 'logout' ||
              (event.data as { type?: unknown }).type === 'active-role-changed')
          ) {
            handleRemoteSessionChange((event.data as { type: 'logout' | 'active-role-changed' }).type);
          }
        };
      }
    } catch {
      channel = null;
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGE_STORAGE_KEY && event.newValue !== null) {
        const [type] = event.newValue.split(':');
        if (type === 'logout' || type === 'active-role-changed') handleRemoteSessionChange(type);
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      channel?.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, [resetToGuestSession]);

  const switchActiveRole = React.useCallback(
    (role: UserRole) => {
      if (roleSwitchPromise.current) {
        return roleSwitchTarget.current === role
          ? roleSwitchPromise.current
          : Promise.resolve({ ok: false as const, error: 'switch_in_progress' });
      }
      if (!isAuthenticated) return Promise.resolve({ ok: false as const, error: 'not_authenticated' });
      if (!userRoles.includes(role)) return Promise.resolve({ ok: false as const, error: 'role_not_in_scope' });

      const operation = (async () => {
        setIsSwitchingRole(true);
        try {
          const response = await fetch('/api/auth/session/active-role', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ activeRole: role }),
          }).catch(() => null);
          if (!response || !response.ok) {
            return { ok: false as const, error: 'switch_failed' };
          }
          broadcastSessionChange('active-role-changed');
          const refreshedRole = await refreshSession();
          if (refreshedRole !== role) return { ok: false as const, error: 'session_refresh_failed' };
          return { ok: true as const };
        } finally {
          setIsSwitchingRole(false);
        }
      })();
      roleSwitchPromise.current = operation;
      roleSwitchTarget.current = role;
      void operation.then(
        () => {
          if (roleSwitchPromise.current === operation) {
            roleSwitchPromise.current = null;
            roleSwitchTarget.current = null;
          }
        },
        () => {
          if (roleSwitchPromise.current === operation) {
            roleSwitchPromise.current = null;
            roleSwitchTarget.current = null;
          }
        }
      );
      return operation;
    },
    [isAuthenticated, refreshSession, userRoles]
  );

  // A foto é uma preferência visual temporária, não um atributo persistido da conta.
  React.useEffect(() => {
    removeOptionalLocalStorageItem('ruah_profile_photo');
    setTimeout(() => {
      void refreshSession();
    }, 0);
  }, [refreshSession]);

  const handleSetProfilePhotoFile = (file: File | null) => {
    const nextPhotoUrl = file ? URL.createObjectURL(file) : null;
    if (profilePhotoUrlRef.current) pendingProfilePhotoRevocationsRef.current.push(profilePhotoUrlRef.current);
    profilePhotoUrlRef.current = nextPhotoUrl;
    setProfilePhoto(nextPhotoUrl);
  };

  return (
    <UserContext.Provider
      value={{
        profilePhoto,
        setProfilePhotoFile: handleSetProfilePhotoFile,
        userName,
        userRole,
        userRoles,
        userEmail,
        userId,
        isAuthenticated,
        isSessionReady,
        registrationStatusUnavailable,
        registrationStatus,
        isSwitchingRole,
        refreshSession,
        refreshRegistration,
        switchActiveRole,
        logout,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = React.useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
